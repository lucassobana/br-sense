import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
try:
    from pywebpush import webpush, WebPushException
except ImportError:
    webpush = None

    class WebPushException(Exception):
        pass

from sqlalchemy.orm import Session

from app.models.device import Device
from app.models.farm import Farm
from app.models.ndvi_area import NdviArea
from app.models.notification_log import NotificationLog
from app.models.notification_preference import NotificationPreference
from app.models.push_subscription import PushSubscription
from app.models.reading import Reading
from app.models.user import User
from app.settings import settings

logger = logging.getLogger(__name__)

# Cooldowns para evitar notificações repetitivas em sequência
COOLDOWN_MOISTURE_HOURS = 4
COOLDOWN_RAIN_HOURS = 2


class NotificationService:
    @staticmethod
    def get_vapid_public_key() -> str:
        return settings.VAPID_PUBLIC_KEY

    @staticmethod
    def get_user_preferences(db: Session, user_id: int) -> Dict[str, bool]:
        """Retorna as preferências de notificação do usuário."""
        pref = (
            db.query(NotificationPreference)
            .filter(NotificationPreference.user_id == user_id)
            .first()
        )
        if not pref:
            return {
                "notifyMoisture": True,
                "notifyRain": True,
                "notifyNdvi": True,
            }
        return {
            "notifyMoisture": pref.notify_moisture,
            "notifyRain": pref.notify_rain,
            "notifyNdvi": pref.notify_ndvi,
        }

    @staticmethod
    def update_user_preferences(
        db: Session,
        user_id: int,
        notify_moisture: Optional[bool] = None,
        notify_rain: Optional[bool] = None,
        notify_ndvi: Optional[bool] = None,
    ) -> Dict[str, bool]:
        """Atualiza as preferências de notificação do usuário."""
        pref = (
            db.query(NotificationPreference)
            .filter(NotificationPreference.user_id == user_id)
            .first()
        )
        if not pref:
            pref = NotificationPreference(
                user_id=user_id,
                notify_moisture=notify_moisture if notify_moisture is not None else True,
                notify_rain=notify_rain if notify_rain is not None else True,
                notify_ndvi=notify_ndvi if notify_ndvi is not None else True,
            )
            db.add(pref)
        else:
            if notify_moisture is not None:
                pref.notify_moisture = notify_moisture
            if notify_rain is not None:
                pref.notify_rain = notify_rain
            if notify_ndvi is not None:
                pref.notify_ndvi = notify_ndvi
            pref.updated_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(pref)
        return {
            "notifyMoisture": pref.notify_moisture,
            "notifyRain": pref.notify_rain,
            "notifyNdvi": pref.notify_ndvi,
        }

    @staticmethod
    def _is_on_cooldown(
        db: Session,
        notification_type: str,
        target_id: str,
        cooldown_delta: timedelta,
    ) -> bool:
        """Verifica se uma notificação para este alvo foi enviada recentemente."""
        cutoff = datetime.now(timezone.utc) - cooldown_delta
        recent = (
            db.query(NotificationLog)
            .filter(
                NotificationLog.notification_type == notification_type,
                NotificationLog.target_id == target_id,
                NotificationLog.created_at >= cutoff,
            )
            .first()
        )
        return recent is not None

    @staticmethod
    def send_push_to_user(
        db: Session,
        user_id: int,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
        notification_type: str = "generic",
        target_id: Optional[str] = None,
    ) -> int:
        """
        Envia uma notificação Push Web para todos os dispositivos registrados do usuário.
        Remove inscrições inválidas ou expiradas (404/410 Gone).
        """
        if not settings.VAPID_PRIVATE_KEY or not settings.VAPID_PUBLIC_KEY:
            logger.warning("Chaves VAPID não configuradas. Notificação push não enviada.")
            return 0

        if webpush is None:
            logger.warning("Biblioteca pywebpush não está instalada neste container. Instale com 'docker compose exec backend pip install pywebpush' ou rebuild do container.")
            return 0

        # Verifica preferências personalizadas do usuário
        if notification_type in ("moisture", "rain", "ndvi"):
            try:
                pref = (
                    db.query(NotificationPreference)
                    .filter(NotificationPreference.user_id == user_id)
                    .first()
                )
                if pref:
                    if notification_type == "moisture" and not pref.notify_moisture:
                        logger.info(f"Notificação de umidade ignorada para usuário {user_id} por preferência.")
                        return 0
                    if notification_type == "rain" and not pref.notify_rain:
                        logger.info(f"Notificação de chuva ignorada para usuário {user_id} por preferência.")
                        return 0
                    if notification_type == "ndvi" and not pref.notify_ndvi:
                        logger.info(f"Notificação de NDVI ignorada para usuário {user_id} por preferência.")
                        return 0
            except Exception as pref_err:
                logger.warning(f"Erro ao verificar preferência de notificação: {pref_err}")

        subscriptions = (
            db.query(PushSubscription)
            .filter(PushSubscription.user_id == user_id)
            .all()
        )

        if not subscriptions:
            logger.info(f"Nenhum dispositivo registrado para push do usuário {user_id}")
            return 0

        payload = json.dumps({
            "title": title,
            "body": body,
            "icon": "/BRSense_logo.png",
            "badge": "/BRSense_logo.png",
            "vibrate": [200, 100, 200],
            "data": data or {"url": "/dashboard"},
        })

        success_count = 0
        dead_subscriptions = []

        vapid_claims = {"sub": settings.VAPID_CLAIMS_SUB}

        for sub in subscriptions:
            subscription_info = {
                "endpoint": sub.endpoint,
                "keys": {
                    "p256dh": sub.p256dh,
                    "auth": sub.auth,
                },
            }
            try:
                webpush(
                    subscription_info=subscription_info,
                    data=payload,
                    vapid_private_key=settings.VAPID_PRIVATE_KEY,
                    vapid_claims=vapid_claims,
                )
                success_count += 1
            except WebPushException as exc:
                status_code = getattr(exc.response, "status_code", None) if hasattr(exc, "response") else None
                logger.warning(f"Erro ao enviar WebPush para {sub.endpoint[:40]}... (Status: {status_code}): {exc}")
                # 404 (Not Found) ou 410 (Gone) indicam que a inscrição não existe mais
                if status_code in (404, 410):
                    dead_subscriptions.append(sub)
            except Exception as exc:
                logger.error(f"Erro inesperado no envio de WebPush: {exc}")

        # Limpa inscrições inativas
        if dead_subscriptions:
            for dead in dead_subscriptions:
                db.delete(dead)
            try:
                db.commit()
            except Exception as e:
                db.rollback()
                logger.error(f"Erro ao remover inscrições inativas: {e}")

        # Registra log da notificação enviada
        if success_count > 0:
            log_entry = NotificationLog(
                notification_type=notification_type,
                target_id=target_id,
                title=title,
                body=body,
                user_id=user_id,
                extra_data=json.dumps(data) if data else None,
                created_at=datetime.now(timezone.utc),
            )
            db.add(log_entry)
            try:
                db.commit()
            except Exception as e:
                db.rollback()
                logger.error(f"Erro ao salvar log de notificação: {e}")

        return success_count

    @classmethod
    def send_push_to_farm_owners(
        cls,
        db: Session,
        farm_id: Optional[int],
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
        notification_type: str = "generic",
        target_id: Optional[str] = None,
    ) -> int:
        """Envia push para o proprietário da fazenda ou administradores."""
        user_ids = set()

        if farm_id:
            farm = db.query(Farm).filter(Farm.id == farm_id).first()
            if farm and farm.user_id:
                user_ids.add(farm.user_id)

        # Se não encontrou dono específico da fazenda, envia para usuários cadastrados
        if not user_ids:
            admins = db.query(User.id).all()
            for (uid,) in admins:
                user_ids.add(uid)

        total_sent = 0
        for uid in user_ids:
            sent = cls.send_push_to_user(
                db=db,
                user_id=uid,
                title=title,
                body=body,
                data=data,
                notification_type=notification_type,
                target_id=target_id,
            )
            total_sent += sent

        return total_sent

    # -------------------------------------------------------------
    # 1. Regra de Umidade: Umidade cai abaixo de config_moisture_v1
    # -------------------------------------------------------------
    @classmethod
    def check_moisture_alerts(
        cls,
        db: Session,
        device: Device,
        new_readings: List[Reading],
    ) -> Optional[int]:
        """
        Verifica se a umidade do solo em qualquer profundidade caiu abaixo de config_moisture_v1.
        Aplica cooldown de 4 horas por sonda para evitar saturação de notificações.
        """
        threshold = device.config_moisture_v1
        if threshold is None:
            # Padrão de 30% caso o dispositivo não tenha configurado
            threshold = 30.0

        target_id = f"device_moisture_{device.id}"

        # Verifica cooldown
        if cls._is_on_cooldown(db, "moisture", target_id, timedelta(hours=COOLDOWN_MOISTURE_HOURS)):
            return None

        # Identifica se alguma leitura nova caiu abaixo do limite
        critical_readings = [
            r for r in new_readings
            if r.moisture_pct is not None and r.moisture_pct < threshold
        ]

        if not critical_readings:
            return None

        # Encontra a leitura mais crítica (menor umidade)
        worst_reading = min(critical_readings, key=lambda r: r.moisture_pct or 999.0)
        moisture_val = worst_reading.moisture_pct
        depth_val = worst_reading.depth_cm or 20.0

        device_label = device.name or f"Sonda {device.esn}"
        title = "⚠️ Alerta de Umidade - BR Sense"
        body = (
            f"{device_label}: Umidade em {moisture_val:.1f}% ({depth_val:.0f}cm), "
            f"abaixo do limite mínimo de {threshold:.1f}%."
        )

        data = {
            "url": f"/dashboard?probeId={device.esn}",
            "type": "moisture",
            "deviceId": device.id,
            "esn": device.esn,
            "moisture": moisture_val,
            "threshold": threshold,
            "depth": depth_val,
        }

        logger.info(f"Disparando alerta de umidade para {device_label}: {body}")
        return cls.send_push_to_farm_owners(
            db=db,
            farm_id=device.farm_id,
            title=title,
            body=body,
            data=data,
            notification_type="moisture",
            target_id=target_id,
        )

    # -------------------------------------------------------------
    # 2. Regra de Chuva em Tempo Real: medição do pluviômetro > 0
    # -------------------------------------------------------------
    @classmethod
    def check_rain_alerts(
        cls,
        db: Session,
        device: Device,
        new_readings: List[Reading],
    ) -> Optional[int]:
        """
        Verifica se houve registro de chuva a partir do pluviômetro da sonda.
        Aplica cooldown de 2 horas por sonda.
        """
        target_id = f"device_rain_{device.id}"

        if cls._is_on_cooldown(db, "rain", target_id, timedelta(hours=COOLDOWN_RAIN_HOURS)):
            return None

        rain_readings = [
            r for r in new_readings
            if r.rain_cm is not None and r.rain_cm > 0.0
        ]

        if not rain_readings:
            return None

        # Pega a maior precipitação do pacote
        max_rain_cm = max(r.rain_cm for r in rain_readings if r.rain_cm is not None)
        rain_mm = round(max_rain_cm * 10.0, 1)

        device_label = device.name or f"Sonda {device.esn}"
        title = "🌧️ Chuva Detectada - BR Sense"
        body = f"Precipitação de {rain_mm} mm registrada na {device_label}."

        data = {
            "url": f"/dashboard?probeId={device.esn}",
            "type": "rain",
            "deviceId": device.id,
            "esn": device.esn,
            "rainMm": rain_mm,
        }

        logger.info(f"Disparando alerta de chuva para {device_label}: {body}")
        return cls.send_push_to_farm_owners(
            db=db,
            farm_id=device.farm_id,
            title=title,
            body=body,
            data=data,
            notification_type="rain",
            target_id=target_id,
        )

    # -------------------------------------------------------------
    # 3. Regra de NDVI: Satélite com vigor e mapa ≥ 90% preenchido
    # -------------------------------------------------------------
    @classmethod
    def check_ndvi_scene_alert(
        cls,
        db: Session,
        area_id: str,
        scene_id: str,
        analysis: Dict[str, Any],
    ) -> Optional[int]:
        """
        Verifica se a nova cena do satélite possui ao menos 90% de área útil preenchida (validPct >= 90%).
        Cada passagem de satélite (scene_id) para uma área é notificada apenas 1 vez.
        """
        valid_pct = float(analysis.get("validPct", 0.0) or 0.0)

        # Requisito do usuário: pelo menos 90% preenchido
        if valid_pct < 90.0:
            logger.info(f"Cena NDVI {scene_id} para área {area_id} ignorada para notificação: validPct={valid_pct}% (<90%)")
            return None

        target_id = f"ndvi_{area_id}_{scene_id}"

        # Evita reenviar para a mesma cena
        already_notified = (
            db.query(NotificationLog)
            .filter(
                NotificationLog.notification_type == "ndvi",
                NotificationLog.target_id == target_id,
            )
            .first()
        )
        if already_notified:
            logger.info(f"Cena NDVI {scene_id} para área {area_id} já foi notificada anteriormente.")
            return None

        # Tenta buscar a área no banco para obter nome e fazenda vinculada
        area_name = f"Área {area_id}"
        farm_id = None
        raw_id = area_id.replace("ndvi-", "")
        if raw_id.isdigit():
            ndvi_area = db.query(NdviArea).filter(NdviArea.id == int(raw_id)).first()
            if ndvi_area:
                area_name = ndvi_area.name
                farm_id = ndvi_area.farm_id

        mean_vigor = analysis.get("mean")
        vigor_str = f" (Vigor médio: {mean_vigor:.2f})" if mean_vigor is not None else ""

        title = "🛰️ Novo Mapa NDVI Disponível"
        body = (
            f"Nova imagem de satélite processada para '{area_name}' com {valid_pct:.0f}% "
            f"de cobertura livre de nuvens{vigor_str}."
        )

        data = {
            "url": f"/ndvi?areaId={area_id}",
            "type": "ndvi",
            "areaId": area_id,
            "sceneId": scene_id,
            "validPct": valid_pct,
            "mean": mean_vigor,
        }

        logger.info(f"Disparando alerta de NDVI para área {area_name}: {body}")
        return cls.send_push_to_farm_owners(
            db=db,
            farm_id=farm_id,
            title=title,
            body=body,
            data=data,
            notification_type="ndvi",
            target_id=target_id,
        )
