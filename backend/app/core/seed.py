import logging
from sqlalchemy.orm import Session

from app.api.configuracion import obtener_o_crear_configuracion_descuento
from app.api.turnos import asegurar_turnos_base
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import SecurityManager
from app.models.usuario import Usuario

logger = logging.getLogger(__name__)


def asegurar_admin_inicial(
    db: Session,
    username: str,
    password: str,
    actualizar_si_existe: bool = False,
) -> Usuario:
    """Crea el usuario administrador si no existe (o actualiza su clave si se solicita)."""
    username_limpio = username.strip()
    existente = db.query(Usuario).filter(Usuario.username == username_limpio).first()
    if existente:
        if actualizar_si_existe:
            existente.password_hash = SecurityManager.hash_password(password)
            existente.rol = "ADMIN"
            existente.activo = True
            db.commit()
            db.refresh(existente)
        return existente

    admin = Usuario(
        username=username_limpio,
        password_hash=SecurityManager.hash_password(password),
        rol="ADMIN",
        activo=True,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def ejecutar_seed_inicial() -> None:
    """Inicializa turnos base y usuario administrador (si ADMIN_PASSWORD está configurado)."""
    settings = get_settings()
    db = SessionLocal()
    try:
        asegurar_turnos_base(db)
        obtener_o_crear_configuracion_descuento(db)
        if settings.ADMIN_PASSWORD:
            asegurar_admin_inicial(
                db=db,
                username=settings.ADMIN_USERNAME,
                password=settings.ADMIN_PASSWORD,
            )
    except Exception:
        db.rollback()
        logger.exception("Error durante la inicialización de datos base")
    finally:
        db.close()
