from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class MarcacionRequest(BaseModel):
    codigo_qr: str = Field(..., description="Código QR del fotocheck o DNI escaneado")
    tipo_evento: str | None = None


class MarcacionResponse(BaseModel):
    mensaje: str
    empleado_nombres: str
    cargo: str
    tipo_evento: str
    fecha_hora: datetime
    minutos_tardanza: int = Field(
        default=0,
        ge=0,
        description="Minutos de tardanza acumulados en la entrada (0 si es salida o llegó a tiempo)",
    )


class JustificarAsistenciaRequest(BaseModel):
    motivo_justificacion: str = Field(
        ...,
        min_length=5,
        max_length=255,
        description="Motivo u observación de la justificación",
    )

    @field_validator("motivo_justificacion")
    @classmethod
    def limpiar_motivo(cls, valor: str) -> str:
        valor_limpio = valor.strip()
        if len(valor_limpio) < 5:
            raise ValueError("El motivo debe tener al menos 5 caracteres")
        return valor_limpio


class AsistenciaAdminResponse(BaseModel):
    id: int
    empleado_id: int
    dni: str
    nombres: str
    cargo: str
    fecha_hora: datetime
    tipo_evento: str
    estado: str
    estado_efectivo: str
    minutos_tardanza: int = Field(ge=0)
    monto_descuento: float = Field(ge=0)
    justificado: bool
    justificado_por_id: int | None = None
    justificado_por: str | None = None
    fecha_justificacion: datetime | None = None
    motivo_justificacion: str | None = None
