from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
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
def marcar_asistencia(payload: MarcacionRequest, db: Session = Depends(get_db)):
    timestamp_servidor = obtener_timestamp_servidor()
    return registrar_marca(
        db=db,
        codigo_qr=payload.codigo_qr,
        timestamp_servidor=timestamp_servidor,
        tipo_evento=payload.tipo_evento,
    )
