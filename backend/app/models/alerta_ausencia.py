from datetime import datetime

from sqlalchemy import (
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)

from app.core.database import Base


class AlertaAusenciaModel(Base):
    __tablename__ = "alertas_ausencia"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    empleado_id = Column(Integer, ForeignKey("empleados.id"), nullable=False, index=True)
    turno_id = Column(Integer, ForeignKey("turnos.id"), nullable=False, index=True)
    fecha = Column(Date, nullable=False, index=True)
    mensaje = Column(String(255), nullable=False)
    estado = Column(String(50), nullable=False, default="Pendiente")
    creado_en = Column(DateTime, nullable=False, default=datetime.now)
    actualizado_en = Column(DateTime, nullable=True, onupdate=datetime.now)

    __table_args__ = (
        UniqueConstraint("empleado_id", "turno_id", "fecha", name="uq_alerta_empleado_turno_fecha"),
    )