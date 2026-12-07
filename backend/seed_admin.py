import argparse
import os
import sys

from app.core.database import Base, SessionLocal, engine
from app.core.seed import asegurar_admin_inicial
from app.api.turnos import asegurar_turnos_base


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Crea tablas base, turnos iniciales y usuario administrador en la BD configurada."
    )
    parser.add_argument(
        "--username",
        default=os.getenv("ADMIN_USERNAME", "admin"),
        help="Nombre de usuario administrador (por defecto: admin)",
    )
    parser.add_argument(
        "--password",
        default=os.getenv("ADMIN_PASSWORD"),
        help="Contraseña del administrador (mínimo 6 caracteres)",
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Si el usuario ya existe, actualiza su contraseña con la indicada.",
    )
    args = parser.parse_args()

    if not args.password or len(args.password) < 6:
        print("Error: debes indicar --password (o ADMIN_PASSWORD) de al menos 6 caracteres.", file=sys.stderr)
        sys.exit(1)

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        asegurar_turnos_base(db)
        admin = asegurar_admin_inicial(
            db=db,
            username=args.username,
            password=args.password,
            actualizar_si_existe=args.reset,
        )
        print(f"OK: administrador '{admin.username}' listo (id={admin.id}, rol={admin.rol}).")
    finally:
        db.close()


if __name__ == "__main__":
    main()
