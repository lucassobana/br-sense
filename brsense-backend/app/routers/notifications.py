import json
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.security import get_current_user_token, get_user_and_roles
from app.db.session import get_db
from app.models.notification_log import NotificationLog
from app.models.push_subscription import PushSubscription
from app.services.notification_service import NotificationService
from app.settings import settings

router = APIRouter()


class PushKeys(BaseModel):
    p256dh: str
    auth: str


class SubscribePayload(BaseModel):
    endpoint: str
    keys: PushKeys
    userAgent: Optional[str] = None


class UnsubscribePayload(BaseModel):
    endpoint: str


class TestNotificationPayload(BaseModel):
    title: Optional[str] = "🔔 Teste de Notificação - BR Sense"
    body: Optional[str] = "As notificações push estão ativas e funcionando no seu dispositivo!"


class NotificationPreferencesPayload(BaseModel):
    notifyMoisture: Optional[bool] = None
    notifyRain: Optional[bool] = None
    notifyNdvi: Optional[bool] = None


@router.get("/vapid-public-key")
def get_vapid_public_key():
    """Retorna a chave pública VAPID para o frontend subscrever no PushManager."""
    return {
        "vapidPublicKey": settings.VAPID_PUBLIC_KEY,
    }


@router.get("/status")
def get_notification_status(
    db: Session = Depends(get_db),
    token_payload: dict = Depends(get_current_user_token),
):
    """Retorna o status de inscrições push do usuário atual."""
    current_user, _ = get_user_and_roles(db, token_payload)

    count = (
        db.query(PushSubscription)
        .filter(PushSubscription.user_id == current_user.id)
        .count()
    )

    return {
        "vapidPublicKey": settings.VAPID_PUBLIC_KEY,
        "isSubscribed": count > 0,
        "activeDevices": count,
    }


@router.get("/preferences")
def get_preferences(
    db: Session = Depends(get_db),
    token_payload: dict = Depends(get_current_user_token),
):
    """Retorna as preferências de notificação do usuário autenticado."""
    current_user, _ = get_user_and_roles(db, token_payload)
    return NotificationService.get_user_preferences(db, current_user.id)


@router.put("/preferences")
def update_preferences(
    payload: NotificationPreferencesPayload,
    db: Session = Depends(get_db),
    token_payload: dict = Depends(get_current_user_token),
):
    """Atualiza as preferências de notificação do usuário autenticado."""
    current_user, _ = get_user_and_roles(db, token_payload)
    return NotificationService.update_user_preferences(
        db=db,
        user_id=current_user.id,
        notify_moisture=payload.notifyMoisture,
        notify_rain=payload.notifyRain,
        notify_ndvi=payload.notifyNdvi,
    )


@router.post("/subscribe")
def subscribe_push(
    payload: SubscribePayload,
    request: Request,
    db: Session = Depends(get_db),
    token_payload: dict = Depends(get_current_user_token),
):
    """Cadastra ou atualiza uma inscrição Web Push para o usuário logado."""
    current_user, _ = get_user_and_roles(db, token_payload)

    user_agent = payload.userAgent or request.headers.get("user-agent", "")

    existing = (
        db.query(PushSubscription)
        .filter(PushSubscription.endpoint == payload.endpoint)
        .first()
    )

    if existing:
        existing.user_id = current_user.id
        existing.p256dh = payload.keys.p256dh
        existing.auth = payload.keys.auth
        existing.user_agent = user_agent
        db.commit()
        db.refresh(existing)
        return {"status": "updated", "id": existing.id}

    new_sub = PushSubscription(
        user_id=current_user.id,
        endpoint=payload.endpoint,
        p256dh=payload.keys.p256dh,
        auth=payload.keys.auth,
        user_agent=user_agent,
    )
    db.add(new_sub)
    db.commit()
    db.refresh(new_sub)

    return {"status": "created", "id": new_sub.id}


@router.post("/unsubscribe")
def unsubscribe_push(
    payload: UnsubscribePayload,
    db: Session = Depends(get_db),
    token_payload: dict = Depends(get_current_user_token),
):
    """Remove uma inscrição Web Push."""
    current_user, _ = get_user_and_roles(db, token_payload)

    sub = (
        db.query(PushSubscription)
        .filter(
            PushSubscription.endpoint == payload.endpoint,
            PushSubscription.user_id == current_user.id,
        )
        .first()
    )

    if sub:
        db.delete(sub)
        db.commit()

    return {"status": "unsubscribed"}


@router.post("/test")
def send_test_notification(
    payload: Optional[TestNotificationPayload] = None,
    db: Session = Depends(get_db),
    token_payload: dict = Depends(get_current_user_token),
):
    """Dispara uma notificação push de teste para o usuário autenticado."""
    current_user, _ = get_user_and_roles(db, token_payload)

    title = (payload.title if payload and payload.title else "🔔 Teste de Notificação - BR Sense")
    body = (payload.body if payload and payload.body else "As notificações push estão ativas e funcionando no seu dispositivo!")

    sent_count = NotificationService.send_push_to_user(
        db=db,
        user_id=current_user.id,
        title=title,
        body=body,
        data={"url": "/dashboard", "type": "test"},
        notification_type="test",
        target_id=f"user_{current_user.id}_test",
    )

    if sent_count == 0:
        # Verifica se o usuário tem inscrições cadastradas
        has_sub = (
            db.query(PushSubscription)
            .filter(PushSubscription.user_id == current_user.id)
            .count()
        )
        if has_sub == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Nenhum dispositivo registrado para notificações push neste usuário. Ative as notificações no navegador primeiro.",
            )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Falha ao entregar a notificação push ao serviço do navegador.",
        )

    return {
        "status": "success",
        "sentDevices": sent_count,
        "message": f"Notificação de teste enviada com sucesso para {sent_count} dispositivo(s).",
    }


@router.get("/logs")
def list_notification_logs(
    limit: int = 30,
    db: Session = Depends(get_db),
    token_payload: dict = Depends(get_current_user_token),
):
    """Lista o histórico recente de notificações disparadas."""
    current_user, is_admin = get_user_and_roles(db, token_payload)

    query = db.query(NotificationLog)
    if not is_admin:
        query = query.filter(NotificationLog.user_id == current_user.id)

    logs = (
        query.order_by(NotificationLog.created_at.desc())
        .limit(limit)
        .all()
    )

    return [
        {
            "id": log.id,
            "type": log.notification_type,
            "title": log.title,
            "body": log.body,
            "targetId": log.target_id,
            "createdAt": log.created_at.isoformat() if log.created_at else None,
            "data": json.loads(log.extra_data) if log.extra_data else None,
        }
        for log in logs
    ]
