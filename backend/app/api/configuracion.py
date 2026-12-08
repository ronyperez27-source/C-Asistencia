from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_admin
from app.models.configuracion_descuento import ConfiguracionDescuento
from app.schemas.configuracion_descuento import (
    ConfiguracionDescuentoResponse,
    ConfiguracionDescuentoUpdate,
)

router = APIRouter(prefix="/api/v1/configuracion", tags=["Configuración"])


def obtener_o_crear_configuracion_descuento(db: Session) -> ConfiguracionDescuento:
    """Devuelve la configuración activa de descuentos o crea la configuración base."""
    config = db.query(ConfiguracionDescuento).order_by(ConfiguracionDescuento.id).first()
    if config is None:
        config = ConfiguracionDescuento(
            tipo_descuento="proporcional_tarifa",
            monto_por_minuto=0.50,
            monto_falta=0.00,
        )
        db.add(config)
        db.commit()
        db.refresh(config)
    return config


@router.get("/descuentos", response_model=ConfiguracionDescuentoResponse)
def obtener_reglas_descuento(
    db: Session = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    return obtener_o_crear_configuracion_descuento(db)


@router.put("/descuentos", response_model=ConfiguracionDescuentoResponse)
def actualizar_reglas_descuento(
    datos: ConfiguracionDescuentoUpdate,
    db: Session = Depends(get_db),
    _admin: dict = Depends(get_current_admin),
):
    config = obtener_o_crear_configuracion_descuento(db)
    config.tipo_descuento = datos.tipo_descuento
    config.monto_por_minuto = round(float(datos.monto_por_minuto), 2)
    config.monto_falta = round(float(datos.monto_falta), 2)
    db.commit()
    db.refresh(config)
    return config
