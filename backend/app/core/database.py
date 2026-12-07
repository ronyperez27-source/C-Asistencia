import urllib.parse
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import get_settings

settings = get_settings()


def _normalizar_database_url(url: str) -> str:
    """Usa psycopg2 para PostgreSQL (Neon/Render) si la URL no fija un driver."""
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://"):]
    return url


if settings.DATABASE_URL:
    SQLALCHEMY_DATABASE_URL = _normalizar_database_url(settings.DATABASE_URL)
elif (
    settings.DB_SERVER
    and settings.DB_NAME
    and settings.DB_USER
    and settings.DB_PASSWORD
):
    odbc_str = (
        f"DRIVER={{ODBC Driver 17 for SQL Server}};"
        f"SERVER={settings.DB_SERVER};"
        f"DATABASE={settings.DB_NAME};"
        f"UID={settings.DB_USER};"
        f"PWD={settings.DB_PASSWORD};"
        f"TrustServerCertificate=yes;"
    )
    params = urllib.parse.quote_plus(odbc_str)
    SQLALCHEMY_DATABASE_URL = f"mssql+pyodbc:///?odbc_connect={params}"
else:
    SQLALCHEMY_DATABASE_URL = "sqlite:///./sql_app.db"

es_sqlite = SQLALCHEMY_DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if es_sqlite else {}
engine_kwargs = {"echo": False, "connect_args": connect_args}
if not es_sqlite:
    # Evita errores por conexiones cerradas en Neon serverless cuando la BD se suspende
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_recycle"] = 300

engine = create_engine(SQLALCHEMY_DATABASE_URL, **engine_kwargs)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
