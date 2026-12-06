from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.alerta_ausencia import AlertaAusenciaModel

router = APIRouter(prefix="/api/v1/alertas", tags=["Alertas"])


@router.get("/")
def listar_alertas(
    solo_hoy: bool = Query(default=True),
    db: Session = Depends(get_db),
):
    consulta = db.query(AlertaAusenciaModel)
    if solo_hoy:
        consulta = consulta.filter(AlertaAusenciaModel.fecha == date.today())

    alertas = consulta.order_by(
        AlertaAusenciaModel.estado.desc(),  # "Pendiente" aparece primero
        AlertaAusenciaModel.creado_en.desc(),
    ).all()

    pendientes = sum(1 for a in alertas if a.estado == "Pendiente")

    return {
        "total": len(alertas),
        "pendientes": pendientes,
        "items": [
            {
                "id": a.id,
                "empleado_id": a.empleado_id,
                "turno_id": a.turno_id,
                "fecha": a.fecha.isoformat(),
                "mensaje": a.mensaje,
                "estado": a.estado,
                "creado_en": a.creado_en.strftime("%H:%M:%S") if a.creado_en else None,
                "actualizado_en": a.actualizado_en.strftime("%H:%M:%S") if a.actualizado_en else None,
            }
            for a in alertas
        ],
    }