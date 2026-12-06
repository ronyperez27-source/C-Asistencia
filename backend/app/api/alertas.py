import logging
import threading
import time as time_module
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_admin
from app.core.time_utils import obtener_timestamp_servidor
from app.models.alerta_ausencia import AlertaAusenciaModel
from app.models.empleado import EmpleadoModel
from app.models.turno import Turno
from app.services.alerta_service import verificar_posibles_ausencias

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/alertas", tags=["Alertas"])

# Ligeramente menor que el polling de 5 s para no saltarse ciclos por jitter.
_INTERVALO_VERIFICACION_SEGUNDOS = 4.0
_verificacion_lock = threading.Lock()
_ultima_verificacion = 0.0


def _verificar_ausencias_con_throttle(db: Session) -> None:
    """Dispara la verificación CAH-12 como máximo una vez cada 4 segundos."""
    global _ultima_verificacion

    ahora = time_module.monotonic()
    with _verificacion_lock:
        if ahora - _ultima_verificacion < _INTERVALO_VERIFICACION_SEGUNDOS:
            return

        _ultima_verificacion = ahora
        try:
            verificar_posibles_ausencias(db)
        except Exception:
            db.rollback()
            logger.exception("No se pudieron verificar las posibles ausencias")


def _hora_texto(valor) -> str | None:
    return valor.strftime("%H:%M") if valor else None


def _serializar_alerta(
    alerta: AlertaAusenciaModel,
    empleado: EmpleadoModel,
    turno: Turno,
) -> dict[str, Any]:
    return {
        "id": alerta.id,
        "empleado_id": alerta.empleado_id,
        "empleado_nombre": empleado.nombres,
        "empleado_dni": empleado.dni,
        "turno_id": alerta.turno_id,
        "turno_nombre": turno.nombre,
        "hora_inicio": _hora_texto(turno.hora_inicio),
        "hora_fin": _hora_texto(turno.hora_fin),
        "fecha": alerta.fecha.isoformat(),
        "mensaje": alerta.mensaje,
        "estado": alerta.estado,
        "leida": bool(alerta.leida),
        "creado_en": alerta.creado_en.strftime("%H:%M:%S") if alerta.creado_en else None,
        "actualizado_en": (
            alerta.actualizado_en.strftime("%H:%M:%S")
            if alerta.actualizado_en
            else None
        ),
    }


@router.get("/")
def listar_alertas(
    response: Response,
    solo_hoy: bool = Query(default=True),
    verificar: bool = Query(
        default=False,
        description="Ejecuta la verificación CAH-12 antes de listar (throttle de 4 s).",
    ),
    db: Session = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    response.headers["Cache-Control"] = "no-store"

    if verificar and solo_hoy:
        _verificar_ausencias_con_throttle(db)

    consulta = (
        db.query(AlertaAusenciaModel, EmpleadoModel, Turno)
        .join(EmpleadoModel, EmpleadoModel.id == AlertaAusenciaModel.empleado_id)
        .join(Turno, Turno.id == AlertaAusenciaModel.turno_id)
    )

    if solo_hoy:
        consulta = consulta.filter(
            AlertaAusenciaModel.fecha == obtener_timestamp_servidor().date()
        )

    filas = consulta.order_by(
        AlertaAusenciaModel.estado.desc(),  # "Pendiente" aparece primero
        AlertaAusenciaModel.leida.asc(),  # las no leídas aparecen primero
        AlertaAusenciaModel.creado_en.desc(),
    ).all()

    items = [_serializar_alerta(alerta, empleado, turno) for alerta, empleado, turno in filas]

    return {
        "total": len(items),
        "pendientes": sum(1 for item in items if item["estado"] == "Pendiente"),
        "no_leidas": sum(1 for item in items if not item["leida"]),
        "items": items,
    }


@router.patch("/leer-todas")
def marcar_todas_leidas(
    solo_hoy: bool = Query(default=True),
    db: Session = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    consulta = db.query(AlertaAusenciaModel).filter(
        AlertaAusenciaModel.leida == False  # noqa: E712 - SQL Server BIT
    )

    if solo_hoy:
        consulta = consulta.filter(
            AlertaAusenciaModel.fecha == obtener_timestamp_servidor().date()
        )

    actualizadas = consulta.update(
        {AlertaAusenciaModel.leida: True},
        synchronize_session=False,
    )
    db.commit()

    return {"actualizadas": actualizadas}


@router.patch("/{alerta_id}/leer")
def marcar_alerta_leida(
    alerta_id: int,
    db: Session = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    alerta = (
        db.query(AlertaAusenciaModel)
        .filter(AlertaAusenciaModel.id == alerta_id)
        .first()
    )

    if alerta is None:
        raise HTTPException(status_code=404, detail="Alerta no encontrada")

    alerta.leida = True
    db.commit()

    return {"id": alerta.id, "leida": True}
