from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)

from app.core.database import Base
from app.core.time_utils import obtener_timestamp_servidor


class AlertaAusenciaModel(Base):
    __tablename__ = "alertas_ausencia"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    empleado_id = Column(Integer, ForeignKey("empleados.id"), nullable=False, index=True)
    turno_id = Column(Integer, ForeignKey("turnos.id"), nullable=False, index=True)
    fecha = Column(Date, nullable=False, index=True)
    mensaje = Column(String(255), nullable=False)
    estado = Column(String(50), nullable=False, default="Pendiente")
    leida = Column(Boolean, nullable=False, default=False, index=True)
    creado_en = Column(DateTime, nullable=False, default=obtener_timestamp_servidor)
    # Se actualiza explícitamente al registrar el ingreso; marcar como leída no debe tocarlo.
    actualizado_en = Column(DateTime, nullable=True)

    __table_args__ = (
        UniqueConstraint("empleado_id", "turno_id", "fecha", name="uq_alerta_empleado_turno_fecha"),
    )