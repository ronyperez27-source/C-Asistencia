from collections import deque
from datetime import date
import threading
import time

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_admin
from app.core.time_utils import obtener_timestamp_servidor
from app.schemas.asistencia import (
    AsistenciaAdminResponse,
    JustificarAsistenciaRequest,
    MarcacionRequest,
    MarcacionResponse,
)
from app.services.asistencia_service import (
    justificar_asistencia,
    listar_asistencias,
    registrar_marca,
)

router = APIRouter(prefix="/asistencia", tags=["Asistencia"])

_MARCAJE_IP_MAX_INTENTOS = 15
_MARCAJE_IP_VENTANA_SEGUNDOS = 60.0
_MARCAJE_DNI_COOLDOWN_SEGUNDOS = 5.0

_rate_limit_lock = threading.Lock()
_intentos_por_ip: dict[str, deque[float]] = {}
_ultimo_intento_por_codigo: dict[str, float] = {}


def reset_marcaje_rate_limiter() -> None:
    """Limpia los contadores en memoria del limitador de marcaje (útil en pruebas)."""
    with _rate_limit_lock:
        _intentos_por_ip.clear()
        _ultimo_intento_por_codigo.clear()


def _extraer_ip_cliente(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        primera_ip = forwarded_for.split(",")[0].strip()
        if primera_ip:
            return primera_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def _verificar_anti_spam_marcaje(ip_cliente: str, codigo_qr: str) -> None:
    ahora = time.monotonic()
    codigo_normalizado = codigo_qr.strip()

    with _rate_limit_lock:
        intentos = _intentos_por_ip.setdefault(ip_cliente, deque())
        while intentos and (ahora - intentos[0]) >= _MARCAJE_IP_VENTANA_SEGUNDOS:
            intentos.popleft()

        if len(intentos) >= _MARCAJE_IP_MAX_INTENTOS:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Demasiados intentos de marcaje desde esta IP. Intenta nuevamente en un minuto.",
            )

        intentos.append(ahora)

        if codigo_normalizado:
            ultimo = _ultimo_intento_por_codigo.get(codigo_normalizado)
            if ultimo is not None and (ahora - ultimo) < _MARCAJE_DNI_COOLDOWN_SEGUNDOS:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Por favor espera 5 segundos antes de volver a marcar con este DNI o código.",
                )
            _ultimo_intento_por_codigo[codigo_normalizado] = ahora


@router.get("/", response_model=list[AsistenciaAdminResponse])
def listar_asistencias_admin(
    fecha: date | None = Query(None, description="Fecha exacta (YYYY-MM-DD)"),
    fecha_desde: date | None = Query(None, description="Inicio del rango de fechas"),
    fecha_hasta: date | None = Query(None, description="Fin del rango de fechas"),
    empleado_id: int | None = Query(None, gt=0),
    justificado: bool | None = Query(None),
    db: Session = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    if fecha_desde and fecha_hasta and fecha_desde > fecha_hasta:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La fecha inicial no puede ser mayor que la fecha final",
        )

    return listar_asistencias(
        db=db,
        fecha=fecha,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        empleado_id=empleado_id,
        justificado=justificado,
    )


@router.patch(
    "/{asistencia_id}/justificar",
    response_model=AsistenciaAdminResponse,
)
def justificar_asistencia_admin(
    asistencia_id: int,
    payload: JustificarAsistenciaRequest,
    db: Session = Depends(get_db),
    admin: dict = Depends(get_current_admin),
):
    return justificar_asistencia(
        db=db,
        asistencia_id=asistencia_id,
        motivo=payload.motivo_justificacion,
        username_admin=admin["sub"],
    )


@router.post("/marcar", response_model=MarcacionResponse)
def marcar_asistencia(
    payload: MarcacionRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    ip_cliente = _extraer_ip_cliente(request)
    _verificar_anti_spam_marcaje(ip_cliente, payload.codigo_qr)
    timestamp_servidor = obtener_timestamp_servidor()
    return registrar_marca(
        db=db,
        codigo_qr=payload.codigo_qr,
        timestamp_servidor=timestamp_servidor,
        tipo_evento=payload.tipo_evento,
    )
