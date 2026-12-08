from sqlalchemy import Column, Float, Integer, String

from app.core.database import Base


class ConfiguracionDescuento(Base):
    __tablename__ = "configuracion_descuento"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tipo_descuento = Column(
        String(30), nullable=False, default="proporcional_tarifa"
    )  # "monto_fijo" | "proporcional_tarifa"
    monto_por_minuto = Column(Float, nullable=False, default=0.50)
    monto_falta = Column(Float, nullable=False, default=0.00)
