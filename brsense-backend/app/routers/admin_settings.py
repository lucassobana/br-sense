import math
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, exists, and_
from sqlalchemy.orm import Session

from app.core.security import get_current_user_token, get_user_and_roles
from app.db.session import get_db
from app.models.device import Device
from app.models.farm import Farm
from app.models.manual_probe import ManualProbe
from app.models.reading import Reading
from app.models.user import User
from app.services.reading_filters import (
    get_filtered_latest_moisture_for_depth,
    has_moisture_spike_rules,
)
from app.settings import settings

router = APIRouter()


def _require_admin(db: Session, token_payload: dict) -> User:
    user, is_admin = get_user_and_roles(db, token_payload)
    client_id = settings.KEYCLOAK_CLIENT_ID
    client_roles = (
        token_payload.get("resource_access", {})
        .get(client_id, {})
        .get("roles", [])
    )
    realm_roles = token_payload.get("realm_access", {}).get("roles", [])
    if (
        not is_admin
        and "admin" not in (client_roles + realm_roles)
        and (user.role or "").upper() != "ADMIN"
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso restrito a administradores.",
        )
    return user


def _compute_probe_status(
    moisture_pct: Optional[float],
    v1: Optional[float],
    v2: Optional[float],
    v3: Optional[float],
) -> str:
    if moisture_pct is None:
        return "status_offline"
    limit_v1 = v1 if v1 is not None else 30.0
    limit_v2 = v2 if v2 is not None else 45.0
    limit_v3 = v3 if v3 is not None else 60.0

    if moisture_pct < limit_v1:
        return "status_critical"
    if moisture_pct < limit_v2:
        return "status_alert"
    if moisture_pct <= limit_v3:
        return "status_ok"
    return "status_saturated"


@router.get("/summary")
def get_admin_settings_summary(
    token_payload: dict = Depends(get_current_user_token),
    db: Session = Depends(get_db),
):
    """Retorna contagens leves e opções de fazendas para os filtros da Central de Configurações."""
    _require_admin(db, token_payload)

    total_farms = db.query(func.count(Farm.id)).scalar() or 0
    empty_farms = (
        db.query(func.count(Farm.id))
        .filter(
            ~exists().where(Device.farm_id == Farm.id),
            ~exists().where(ManualProbe.farm_id == Farm.id),
        )
        .scalar()
        or 0
    )

    total_probes = db.query(func.count(Device.id)).scalar() or 0
    total_manual_probes = db.query(func.count(ManualProbe.id)).scalar() or 0
    total_manual_mm = float(
        db.query(
            func.coalesce(func.sum(ManualProbe.irrigation_value_mm), 0.0)
        ).scalar()
        or 0.0
    )

    farm_rows = (
        db.query(Farm.id, Farm.name)
        .order_by(func.lower(Farm.name).asc())
        .all()
    )

    return {
        "total_farms": int(total_farms),
        "empty_farms": int(empty_farms),
        "total_probes": int(total_probes),
        "total_manual_probes": int(total_manual_probes),
        "total_manual_mm": round(total_manual_mm, 1),
        "farm_options": [{"id": row.id, "name": row.name} for row in farm_rows],
    }


@router.get("/farms")
def list_paginated_farms(
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
    search: Optional[str] = Query(None),
    occupancy: str = Query("all"),
    token_payload: dict = Depends(get_current_user_token),
    db: Session = Depends(get_db),
):
    """Lista fazendas de forma paginada com contagem de dispositivos e nome do proprietário."""
    _require_admin(db, token_payload)

    probe_count_sq = (
        db.query(
            Device.farm_id.label("farm_id"),
            func.count(Device.id).label("probe_count"),
        )
        .group_by(Device.farm_id)
        .subquery()
    )

    pin_count_sq = (
        db.query(
            ManualProbe.farm_id.label("farm_id"),
            func.count(ManualProbe.id).label("pin_count"),
        )
        .group_by(ManualProbe.farm_id)
        .subquery()
    )

    probe_count_col = func.coalesce(probe_count_sq.c.probe_count, 0)
    pin_count_col = func.coalesce(pin_count_sq.c.pin_count, 0)

    base_query = (
        db.query(
            Farm,
            User.name.label("owner_name"),
            User.login.label("owner_login"),
            probe_count_col.label("probe_count"),
            pin_count_col.label("manual_probe_count"),
        )
        .outerjoin(User, Farm.user_id == User.id)
        .outerjoin(probe_count_sq, Farm.id == probe_count_sq.c.farm_id)
        .outerjoin(pin_count_sq, Farm.id == pin_count_sq.c.farm_id)
    )

    if occupancy == "with_devices":
        base_query = base_query.filter((probe_count_col + pin_count_col) > 0)
    elif occupancy == "empty":
        base_query = base_query.filter((probe_count_col + pin_count_col) == 0)

    if search and search.strip():
        q = f"%{search.strip()}%"
        conditions = [
            Farm.name.ilike(q),
            Farm.location.ilike(q),
            User.name.ilike(q),
            User.login.ilike(q),
        ]
        if search.strip().isdigit():
            conditions.append(Farm.id == int(search.strip()))
        base_query = base_query.filter(or_(*conditions))

    total = base_query.count()
    total_pages = max(1, math.ceil(total / page_size))
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * page_size

    rows = (
        base_query.order_by(func.lower(Farm.name).asc(), Farm.id.asc())
        .offset(offset)
        .limit(page_size)
        .all()
    )

    items = [
        {
            "id": farm.id,
            "name": farm.name,
            "location": farm.location or "",
            "user_id": farm.user_id,
            "owner_name": owner_name or owner_login or f"ID: {farm.user_id}",
            "probe_count": int(probe_cnt or 0),
            "manual_probe_count": int(pin_cnt or 0),
        }
        for farm, owner_name, owner_login, probe_cnt, pin_cnt in rows
    ]

    return {
        "items": items,
        "total": total,
        "page": safe_page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


@router.get("/probes")
def list_paginated_probes(
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
    search: Optional[str] = Query(None),
    farm_id: Optional[str] = Query(None),
    token_payload: dict = Depends(get_current_user_token),
    db: Session = Depends(get_db),
):
    """Lista sondas satelitais paginadas, buscando a última leitura apenas dos itens da página atual."""
    _require_admin(db, token_payload)

    base_query = db.query(Device, Farm.name.label("farm_name")).outerjoin(
        Farm, Device.farm_id == Farm.id
    )

    if farm_id and farm_id != "all":
        if farm_id == "unassigned":
            base_query = base_query.filter(Device.farm_id.is_(None))
        elif farm_id.isdigit():
            base_query = base_query.filter(Device.farm_id == int(farm_id))

    if search and search.strip():
        q = f"%{search.strip()}%"
        base_query = base_query.filter(
            or_(
                Device.name.ilike(q),
                Device.esn.ilike(q),
                Device.cultura.ilike(q),
                Farm.name.ilike(q),
            )
        )

    total = base_query.count()
    total_pages = max(1, math.ceil(total / page_size))
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * page_size

    rows = (
        base_query.order_by(
            func.lower(func.coalesce(Device.name, Device.esn)).asc(),
            Device.id.asc(),
        )
        .offset(offset)
        .limit(page_size)
        .all()
    )

    device_ids = [dev.id for dev, _ in rows]
    latest_reading_map = {}

    if device_ids:
        ranked_readings = (
            db.query(
                Reading.device_id,
                Reading.moisture_pct,
                Reading.depth_cm,
                Reading.timestamp,
                func.row_number()
                .over(
                    partition_by=Reading.device_id,
                    order_by=Reading.timestamp.desc(),
                )
                .label("rn"),
            )
            .filter(
                and_(
                    Reading.device_id.in_(device_ids),
                    Reading.moisture_pct.isnot(None),
                )
            )
            .subquery()
        )

        latest_rows = (
            db.query(
                ranked_readings.c.device_id,
                ranked_readings.c.moisture_pct,
                ranked_readings.c.depth_cm,
                ranked_readings.c.timestamp,
            )
            .filter(ranked_readings.c.rn == 1)
            .all()
        )

        for r in latest_rows:
            latest_reading_map[r.device_id] = {
                "moisture_pct": float(r.moisture_pct)
                if r.moisture_pct is not None
                else None,
                "depth_cm": float(r.depth_cm)
                if r.depth_cm is not None
                else None,
                "timestamp": r.timestamp.isoformat() if r.timestamp else None,
            }

    items = []
    for dev, farm_name in rows:
        latest = latest_reading_map.get(dev.id)
        moisture_pct = latest["moisture_pct"] if latest else None
        if latest and moisture_pct is not None and has_moisture_spike_rules(dev.esn):
            filtered_val = get_filtered_latest_moisture_for_depth(
                db=db,
                device_id=dev.id,
                esn=dev.esn,
                depth_cm=latest["depth_cm"],
            )
            if filtered_val is not None:
                moisture_pct = filtered_val
        computed_status = _compute_probe_status(
            moisture_pct,
            dev.config_moisture_v1,
            dev.config_moisture_v2,
            dev.config_moisture_v3,
        )

        items.append(
            {
                "id": dev.id,
                "esn": dev.esn,
                "name": dev.name or f"Sonda {dev.esn}",
                "location": dev.location or "",
                "farm_id": dev.farm_id,
                "farm_name": farm_name or "Sem Fazenda",
                "latitude": dev.latitude,
                "longitude": dev.longitude,
                "cultura": dev.cultura,
                "data_plantio": dev.data_plantio.isoformat()
                if dev.data_plantio
                else None,
                "potencia_cv": dev.potencia_cv,
                "config_moisture_v1": dev.config_moisture_v1
                if dev.config_moisture_v1 is not None
                else 30.0,
                "config_moisture_v2": dev.config_moisture_v2
                if dev.config_moisture_v2 is not None
                else 45.0,
                "config_moisture_v3": dev.config_moisture_v3
                if dev.config_moisture_v3 is not None
                else 60.0,
                "config_gradient_intensity": dev.config_gradient_intensity
                if dev.config_gradient_intensity is not None
                else 50,
                "latest_moisture_pct": moisture_pct,
                "latest_depth_cm": latest["depth_cm"] if latest else None,
                "latest_timestamp": (
                    latest["timestamp"]
                    if latest and latest["timestamp"]
                    else (
                        dev.updated_at.isoformat() if dev.updated_at else None
                    )
                ),
                "computed_status": computed_status,
            }
        )

    return {
        "items": items,
        "total": total,
        "page": safe_page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


@router.get("/manual-probes")
def list_paginated_manual_probes(
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
    search: Optional[str] = Query(None),
    farm_id: Optional[str] = Query(None),
    token_payload: dict = Depends(get_current_user_token),
    db: Session = Depends(get_db),
):
    """Lista pins manuais de todas as fazendas em uma única query paginada."""
    _require_admin(db, token_payload)

    base_query = db.query(
        ManualProbe, Farm.name.label("farm_name")
    ).outerjoin(Farm, ManualProbe.farm_id == Farm.id)

    if farm_id and farm_id != "all":
        if farm_id == "unassigned":
            base_query = base_query.filter(ManualProbe.farm_id.is_(None))
        elif farm_id.isdigit():
            base_query = base_query.filter(ManualProbe.farm_id == int(farm_id))

    if search and search.strip():
        q = f"%{search.strip()}%"
        base_query = base_query.filter(
            or_(
                ManualProbe.name.ilike(q),
                ManualProbe.cultura.ilike(q),
                Farm.name.ilike(q),
            )
        )

    total = base_query.count()
    total_pages = max(1, math.ceil(total / page_size))
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * page_size

    rows = (
        base_query.order_by(
            func.lower(ManualProbe.name).asc(), ManualProbe.id.asc()
        )
        .offset(offset)
        .limit(page_size)
        .all()
    )

    items = [
        {
            "id": mp.id,
            "farm_id": mp.farm_id,
            "farm_name": farm_name or "Sem Fazenda",
            "name": mp.name,
            "latitude": mp.latitude,
            "longitude": mp.longitude,
            "irrigation_value_mm": float(mp.irrigation_value_mm or 0.0),
            "cultura": mp.cultura,
            "data_plantio": mp.data_plantio.isoformat()
            if mp.data_plantio
            else None,
            "potencia_cv": mp.potencia_cv,
            "created_at": mp.created_at.isoformat() if mp.created_at else "",
            "updated_at": mp.updated_at.isoformat() if mp.updated_at else "",
        }
        for mp, farm_name in rows
    ]

    return {
        "items": items,
        "total": total,
        "page": safe_page,
        "page_size": page_size,
        "total_pages": total_pages,
    }
