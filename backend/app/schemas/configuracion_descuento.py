from typing import Literal
from pydantic import BaseModel, Field


class ConfiguracionDescuentoUpdate(BaseModel):
    tipo_descuento: Literal["monto_fijo", "proporcional_tarifa"]
    monto_por_minuto: float = Field(..., ge=0, description="Monto fijo por minuto de tardanza (S/)")
    monto_falta: float = Field(..., ge=0, description="Monto de descuento por falta injustificada (S/)")


class ConfiguracionDescuentoResponse(BaseModel):
    id: int
    tipo_descuento: Literal["monto_fijo", "proporcional_tarifa"]
    monto_por_minuto: float
    monto_falta: float

    class Config:
        from_attributes = True
