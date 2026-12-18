# app/services/reading_filters.py
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence, Tuple
from sqlalchemy.orm import Session

from app.models.reading import Reading


@dataclass(frozen=True)
class MoistureSpikeRule:
    """
    Regra de filtragem de picos de umidade aplicada somente em leitura/consulta,
    preservando os valores brutos armazenados no banco de dados.
    """
    depth_cm: float
    max_absolute_increase: float  # aumento máximo permitido em pontos percentuais


# Configuração isolada por ESN da sonda.
# Para desativar a regra quando o sensor físico for reparado, basta remover a entrada.
MOISTURE_SPIKE_RULES_BY_ESN: Dict[str, Tuple[MoistureSpikeRule, ...]] = {
    "0-5055480": (
        MoistureSpikeRule(depth_cm=10.0, max_absolute_increase=30.0),
    ),
}

DEFAULT_LOOKBACK_LIMIT = 200
_DEPTH_EPSILON = 1e-6


def get_moisture_spike_rules(esn: Optional[str]) -> Tuple[MoistureSpikeRule, ...]:
    if not esn:
        return ()
    return MOISTURE_SPIKE_RULES_BY_ESN.get(esn.strip(), ())


def has_moisture_spike_rules(esn: Optional[str]) -> bool:
    return bool(get_moisture_spike_rules(esn))


def _find_matching_rule(
    rules: Sequence[MoistureSpikeRule], depth_cm: Optional[float]
) -> Optional[MoistureSpikeRule]:
    if depth_cm is None:
        return None
    depth_val = float(depth_cm)
    for rule in rules:
        if abs(depth_val - rule.depth_cm) < _DEPTH_EPSILON:
            return rule
    return None


def filter_moisture_sequence(
    values: Sequence[float],
    max_absolute_increase: float,
    initial_valid: Optional[float] = None,
) -> List[float]:
    """
    Percorre uma sequência cronológica de valores de umidade.
    Se o novo valor subir mais que `max_absolute_increase` pontos percentuais
    em relação à última medição válida, ignora o pico e repete a medição anterior.
    """
    filtered: List[float] = []
    last_valid = initial_valid

    for raw_val in values:
        val = float(raw_val)
        if last_valid is not None and (val - last_valid) > max_absolute_increase:
            filtered.append(last_valid)
        else:
            filtered.append(val)
            last_valid = val

    return filtered


def get_initial_valid_moisture_by_depth(
    db: Session,
    device_id: int,
    esn: Optional[str],
    before_timestamp: Optional[datetime],
    lookback_limit: int = DEFAULT_LOOKBACK_LIMIT,
) -> Dict[float, float]:
    """
    Busca a última umidade válida imediatamente anterior à janela consultada
    para cada profundidade configurada com regra de filtro de pico.
    """
    rules = get_moisture_spike_rules(esn)
    if not rules or before_timestamp is None:
        return {}

    seeds: Dict[float, float] = {}
    for rule in rules:
        prev_rows = (
            db.query(Reading.moisture_pct)
            .filter(
                Reading.device_id == device_id,
                Reading.depth_cm == rule.depth_cm,
                Reading.moisture_pct.isnot(None),
                Reading.timestamp < before_timestamp,
            )
            .order_by(Reading.timestamp.desc(), Reading.id.desc())
            .limit(lookback_limit)
            .all()
        )
        if not prev_rows:
            continue

        chronological = [float(r[0]) for r in reversed(prev_rows)]
        filtered = filter_moisture_sequence(chronological, rule.max_absolute_increase)
        if filtered:
            seeds[rule.depth_cm] = filtered[-1]

    return seeds


def apply_moisture_spike_filter_to_dicts(
    readings: List[Dict[str, Any]],
    esn: Optional[str],
    initial_valid_by_depth: Optional[Dict[float, float]] = None,
) -> List[Dict[str, Any]]:
    """
    Aplica o filtro de picos de umidade em uma lista cronológica de dicts de leitura.
    Não altera leituras de temperatura, localização ou outras profundidades.
    """
    rules = get_moisture_spike_rules(esn)
    if not rules or not readings:
        return readings

    last_valid_by_depth: Dict[float, float] = dict(initial_valid_by_depth or {})
    result: List[Dict[str, Any]] = []

    for item in readings:
        moisture = item.get("moisture_pct")
        rule = _find_matching_rule(rules, item.get("depth_cm"))

        if rule is None or moisture is None:
            result.append(item)
            continue

        val = float(moisture)
        last_valid = last_valid_by_depth.get(rule.depth_cm)

        if last_valid is not None and (val - last_valid) > rule.max_absolute_increase:
            sanitized = dict(item)
            sanitized["moisture_pct"] = last_valid
            result.append(sanitized)
        else:
            last_valid_by_depth[rule.depth_cm] = val
            result.append(item)

    return result


def get_filtered_latest_moisture_for_depth(
    db: Session,
    device_id: int,
    esn: Optional[str],
    depth_cm: Optional[float],
    lookback_limit: int = DEFAULT_LOOKBACK_LIMIT,
) -> Optional[float]:
    """
    Retorna a umidade mais recente já filtrada para uma profundidade específica
    de uma sonda configurada. Retorna None se a sonda/profundidade não tiver regra
    ou se não houver leituras.
    """
    rules = get_moisture_spike_rules(esn)
    rule = _find_matching_rule(rules, depth_cm)
    if rule is None:
        return None

    recent_rows = (
        db.query(Reading.moisture_pct)
        .filter(
            Reading.device_id == device_id,
            Reading.depth_cm == rule.depth_cm,
            Reading.moisture_pct.isnot(None),
        )
        .order_by(Reading.timestamp.desc(), Reading.id.desc())
        .limit(lookback_limit)
        .all()
    )
    if not recent_rows:
        return None

    chronological = [float(r[0]) for r in reversed(recent_rows)]
    filtered = filter_moisture_sequence(chronological, rule.max_absolute_increase)
    return filtered[-1] if filtered else None
