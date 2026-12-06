from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, text
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.models.usuario import Usuario  # Registra la tabla usuarios para la FK.


class AsistenciaModel(Base):
    __tablename__ = "asistencias"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    empleado_id = Column(Integer, ForeignKey("empleados.id"), nullable=False, index=True)
    fecha_hora = Column(DateTime, nullable=False)
    tipo_evento = Column(String(20), nullable=False)  # "ENTRADA" o "SALIDA"
    estado = Column(String(30), nullable=False)       # "A tiempo", "Tardanza", "Completado"

    # CAH-10: auditoría de justificación por la Administradora.
    justificado = Column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("0"),
    )
    justificado_por_id = Column(
        Integer,
        ForeignKey("usuarios.id"),
        nullable=True,
        index=True,
    )
    fecha_justificacion = Column(DateTime, nullable=True)
    motivo_justificacion = Column(String(255), nullable=True)

    justificador = relationship("Usuario", foreign_keys=[justificado_por_id])
