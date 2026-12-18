# app/services/ingest.py
import logging
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.models.device import Device
from app.models.farm import Farm
from app.models.reading import Reading
from app.decoders.smartone_c import decode_soil_payload
from app.services.notification_service import NotificationService

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

DEFAULT_UNASSIGNED_FARM_ID = 18

def _get_default_farm_id(db: Session) -> Optional[int]:
    farm = db.query(Farm.id).filter(Farm.id == DEFAULT_UNASSIGNED_FARM_ID).first()
    return farm[0] if farm else None

def _ensure_device(db: Session, esn: str) -> Device:
    device = db.query(Device).filter(Device.esn == esn).first()
    if not device:
        logger.info(f"Novo dispositivo detectado: {esn}")
        default_farm_id = _get_default_farm_id(db)
        device = Device(esn=esn, name=f"Sonda {esn}", farm_id=default_farm_id)
        db.add(device)
        db.flush()
    elif device.farm_id is None:
        default_farm_id = _get_default_farm_id(db)
        if default_farm_id is not None:
            device.farm_id = default_farm_id
            db.flush()
    return device

def _extract_messages_from_dict(payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    Extrai mensagens de um dicionário (já parseado de XML ou JSON).
    """
    messages = []
    
    # --- CORREÇÃO PARA GLOBALSTAR (Empty Heartbeat) ---
    
    # 1. Verifica se existe a chave "stuMessages"
    if "stuMessages" in payload:
        root = payload["stuMessages"]
        
        # IMPORTANTE: Trata Empty Heartbeat da Globalstar
        # <stuMessages ... /> vem como None ou dict apenas com atributos
        if root is None:
            return [] 
            
        items = root.get("stuMessage", [])
    else:
        # Fallback
        items = payload.get("stuMessage", payload)

    # --------------------------------------------------
    
    # Se for um único item (dict), transforma em lista para iterar
    if isinstance(items, dict):
        items = [items]
    elif not isinstance(items, list):
        items = []

    for item in items:
        # Helper para buscar chave ignorando case
        def get_val(obj, keys):
            for k in keys:
                if k in obj: return obj[k]
                # xmltodict usa @ para atributos (ex: <payload encoding="hex">)
                if f"@{k}" in obj: return obj[f"@{k}"] 
            return None

        esn = get_val(item, ["esn", "ESN", "id", "deviceId"])
        unix_time = get_val(item, ["unixTime", "unix_time", "time"])
        raw_payload = get_val(item, ["payload", "data", "hexPayload"])

        # XML payload text handling: <payload ...>HEX</payload> -> {'#text': 'HEX'}
        if isinstance(raw_payload, dict) and "#text" in raw_payload:
            raw_payload = raw_payload["#text"]

        if esn:
            messages.append({
                "esn": esn,
                "unixTime": unix_time,
                "payload": raw_payload
            })
            
    return messages

def ingest_envelope(payload: Dict[str, Any], db: Session) -> dict:
    """
    Processa o payload (dict) recebido do Router.
    """
    # Extrai as mensagens (agora seguro contra None)
    msgs = _extract_messages_from_dict(payload)
    
    saved_count = 0
    readings_count = 0
    
    # Se a lista estiver vazia (heartbeat), o loop não roda e retorna OK.
    for msg in msgs:
        esn = msg.get("esn")
        raw_payload = msg.get("payload")
        
        if not esn:
            continue
            
        try:
            # 1. Device
            device = _ensure_device(db, esn)
            device.updated_at = datetime.now(timezone.utc)
            
            ts = datetime.now(timezone.utc)
            if msg.get("unixTime"):
                try:
                    ts = datetime.fromtimestamp(int(msg["unixTime"]), tz=timezone.utc)
                except:
                    pass
            
            # 2. Decodificação
            new_device_readings: List[Reading] = []
            if raw_payload and isinstance(raw_payload, str):
                decoded = decode_soil_payload(raw_payload, timestamp=ts)
                if decoded:                    
                    for r in decoded:
                        current_type = r.get("reading_type")
                        if not current_type:
                            # Determina o tipo: se tem umidade é 'H', senão assumimos que é temperatura 'T'
                            # (Lembrando que o decoder coloca None no campo que não existe no pacote)
                            current_type = 'H' if r["moisture_pct"] is not None else 'T'

                        if current_type == "L":
                            device.latitude = r.get("latitude")
                            device.longitude = r.get("longitude")

                        reading = Reading(
                            device_id=device.id,
                            reading_type=current_type,  # <--- Nova coluna preenchida aqui
                            depth_cm=r.get("depth_cm"),
                            moisture_pct=r.get("moisture_pct"),
                            temperature_c=r.get("temperature_c"),
                            rain_cm=r.get("rain_cm"),                          
                            battery_status=r.get("battery_status"),
                            solar_status=r.get("solar_status"),
                            latitude=r.get("latitude"),
                            longitude=r.get("longitude"),
                            timestamp=ts
                        )
                        db.add(reading)
                        new_device_readings.append(reading)
                        readings_count += 1

            if new_device_readings:
                try:
                    NotificationService.check_moisture_alerts(db, device, new_device_readings)
                    NotificationService.check_rain_alerts(db, device, new_device_readings)
                except Exception as notif_err:
                    logger.error(f"Erro ao avaliar alertas de notificação para {esn}: {notif_err}")

            saved_count += 1
            
        except Exception as e:
            logger.error(f"Erro processando mensagem {esn}: {e}")
            continue
            
    try:
        db.commit()
        # Retorna estrutura que será convertida em XML/JSON na resposta
        return {
            "status": "ok", 
            "messages_processed": saved_count,
            "readings_saved": readings_count
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Erro DB Commit: {e}")
        return {"status": "error", "detail": str(e)}
