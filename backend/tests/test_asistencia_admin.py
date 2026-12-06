from datetime import datetime, time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import SecurityManager
from app.main import app
from app.models.asistencia import AsistenciaModel
from app.models.empleado import EmpleadoModel
from app.models.turno import Turno
from app.models.usuario import Usuario

SQLALCHEMY_TEST_URL = "sqlite://"
engine_test = create_engine(
    SQLALCHEMY_TEST_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine_test)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


client = TestClient(app)


@pytest.fixture(autouse=True)
def preparar_bd():
    Base.metadata.drop_all(bind=engine_test)
    Base.metadata.create_all(bind=engine_test)

    override_anterior = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = override_get_db

    try:
        yield
    finally:
        if override_anterior is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = override_anterior


@pytest.fixture
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


def _headers_autenticados(username: str = "admin", rol: str = "ADMIN") -> dict[str, str]:
    token = SecurityManager.create_access_token({"sub": username, "rol": rol})
    return {"Authorization": f"Bearer {token}"}


def _crear_admin(
    db,
    username: str = "admin",
    rol: str = "ADMIN",
    activo: bool = True,
) -> Usuario:
    admin = Usuario(
        username=username,
        password_hash=SecurityManager.hash_password("Admin2026!"),
        rol=rol,
        activo=activo,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def _crear_empleado(
    db,
    dni: str = "70001001",
    nombres: str = "Empleado Prueba",
    tarifa_hora: float = 12.0,
) -> EmpleadoModel:
    empleado = EmpleadoModel(
        dni=dni,
        nombres=nombres,
        cargo="Grifero",
        tarifa_hora=tarifa_hora,
        codigo_qr=f"QR-{dni}",
        activo=True,
    )
    db.add(empleado)
    db.commit()
    db.refresh(empleado)
    return empleado


def _crear_turno_manana(db) -> Turno:
    turno = Turno(
        nombre="Mañana",
        hora_inicio=time(6, 0),
        hora_fin=time(14, 0),
        tolerancia_minutos=5,
    )
    db.add(turno)
    db.commit()
    db.refresh(turno)
    return turno


def _crear_asistencia(
    db,
    empleado: EmpleadoModel,
    fecha_hora: datetime,
    tipo_evento: str,
    estado: str,
    **extra,
) -> AsistenciaModel:
    registro = AsistenciaModel(
        empleado_id=empleado.id,
        fecha_hora=fecha_hora,
        tipo_evento=tipo_evento,
        estado=estado,
        **extra,
    )
    db.add(registro)
    db.commit()
    db.refresh(registro)
    return registro


def _url_listado(**params) -> str:
    consulta = "&".join(f"{clave}={valor}" for clave, valor in params.items())
    return f"/api/v1/asistencia/{'?' + consulta if consulta else ''}"


def test_listado_requiere_token():
    respuesta = client.get(_url_listado())

    assert respuesta.status_code == 401
    assert respuesta.headers.get("www-authenticate") == "Bearer"


def test_listado_rechaza_usuario_sin_rol_admin():
    respuesta = client.get(
        _url_listado(),
        headers=_headers_autenticados(username="operador", rol="OPERADOR"),
    )

    assert respuesta.status_code == 403
    assert "administrador" in respuesta.json()["detail"].lower()


def test_listado_filtra_por_fecha_y_empleado(db_session):
    empleado_a = _crear_empleado(db_session, dni="70001002", nombres="Empleado A")
    empleado_b = _crear_empleado(db_session, dni="70001003", nombres="Empleado B")
    _crear_asistencia(
        db_session,
        empleado_a,
        datetime(2026, 11, 17, 6, 0),
        "ENTRADA",
        "A tiempo",
    )
    _crear_asistencia(
        db_session,
        empleado_a,
        datetime(2026, 11, 18, 6, 0),
        "ENTRADA",
        "A tiempo",
    )
    _crear_asistencia(
        db_session,
        empleado_b,
        datetime(2026, 11, 17, 6, 0),
        "ENTRADA",
        "A tiempo",
    )

    respuesta = client.get(
        _url_listado(fecha="2026-11-17", empleado_id=empleado_a.id),
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    data = respuesta.json()
    assert len(data) == 1
    assert data[0]["empleado_id"] == empleado_a.id
    assert data[0]["dni"] == "70001002"
    assert data[0]["nombres"] == "Empleado A"
    assert data[0]["fecha_hora"].startswith("2026-11-17T06:00:00")


def test_listado_calcula_tardanza_y_descuento(db_session):
    empleado = _crear_empleado(db_session, dni="70001004", tarifa_hora=12.0)
    _crear_turno_manana(db_session)
    _crear_asistencia(
        db_session,
        empleado,
        datetime(2026, 11, 19, 6, 15),
        "ENTRADA",
        "Tardanza",
    )

    respuesta = client.get(
        _url_listado(fecha="2026-11-19"),
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    item = respuesta.json()[0]
    assert item["minutos_tardanza"] == 15
    assert item["monto_descuento"] == 3.0
    assert item["estado"] == "Tardanza"
    assert item["estado_efectivo"] == "Tardanza"
    assert item["justificado"] is False


def test_justificar_registro_inexistente_devuelve_404():
    respuesta = client.patch(
        "/api/v1/asistencia/9999/justificar",
        json={"motivo_justificacion": "Motivo válido"},
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 404


def test_justificar_registro_ya_justificado_devuelve_409(db_session):
    admin = _crear_admin(db_session)
    empleado = _crear_empleado(db_session, dni="70001005")
    registro = _crear_asistencia(
        db_session,
        empleado,
        datetime(2026, 11, 20, 6, 15),
        "ENTRADA",
        "Tardanza",
        justificado=True,
        justificado_por_id=admin.id,
        fecha_justificacion=datetime(2026, 11, 20, 8, 0),
        motivo_justificacion="Justificación previa",
    )

    respuesta = client.patch(
        f"/api/v1/asistencia/{registro.id}/justificar",
        json={"motivo_justificacion": "Otro motivo válido"},
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 409


@pytest.mark.parametrize(
    ("estado", "dni"),
    [("A tiempo", "70001012"), ("Completado", "70001013")],
)
def test_justificar_estado_no_justificable_devuelve_400(db_session, estado, dni):
    _crear_admin(db_session)
    empleado = _crear_empleado(db_session, dni=dni)
    registro = _crear_asistencia(
        db_session,
        empleado,
        datetime(2026, 11, 21, 14, 0),
        "SALIDA" if estado == "Completado" else "ENTRADA",
        estado,
    )

    respuesta = client.patch(
        f"/api/v1/asistencia/{registro.id}/justificar",
        json={"motivo_justificacion": "Motivo válido"},
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 400
    assert "Tardanza" in respuesta.json()["detail"]


def test_justificar_exitoso_registra_auditoria_y_descuento_cero(db_session):
    _crear_admin(db_session)
    empleado = _crear_empleado(db_session, dni="70001007", tarifa_hora=12.0)
    _crear_turno_manana(db_session)
    registro = _crear_asistencia(
        db_session,
        empleado,
        datetime(2026, 11, 22, 6, 15),
        "ENTRADA",
        "Tardanza",
    )

    respuesta = client.patch(
        f"/api/v1/asistencia/{registro.id}/justificar",
        json={"motivo_justificacion": "Tráfico intenso por accidente"},
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    data = respuesta.json()
    assert data["justificado"] is True
    assert data["estado_efectivo"] == "Justificado"
    assert data["justificado_por"] == "admin"
    assert data["justificado_por_id"] is not None
    assert data["fecha_justificacion"] is not None
    assert data["motivo_justificacion"] == "Tráfico intenso por accidente"
    assert data["minutos_tardanza"] == 15
    assert data["monto_descuento"] == 0.0

    db_session.expire_all()
    guardado = db_session.query(AsistenciaModel).filter_by(id=registro.id).one()
    assert guardado.justificado is True
    assert guardado.justificado_por_id == data["justificado_por_id"]
    assert guardado.motivo_justificacion == "Tráfico intenso por accidente"


def test_justificar_requiere_rol_admin(db_session):
    _crear_admin(db_session)
    empleado = _crear_empleado(db_session, dni="70001008")
    registro = _crear_asistencia(
        db_session,
        empleado,
        datetime(2026, 11, 23, 6, 15),
        "ENTRADA",
        "Tardanza",
    )

    respuesta = client.patch(
        f"/api/v1/asistencia/{registro.id}/justificar",
        json={"motivo_justificacion": "Motivo válido"},
        headers=_headers_autenticados(username="operador", rol="OPERADOR"),
    )

    assert respuesta.status_code == 403


def test_listado_muestra_auditoria_tras_justificar(db_session):
    _crear_admin(db_session)
    empleado = _crear_empleado(db_session, dni="70001009", tarifa_hora=12.0)
    _crear_turno_manana(db_session)
    registro = _crear_asistencia(
        db_session,
        empleado,
        datetime(2026, 11, 24, 6, 15),
        "ENTRADA",
        "Tardanza",
    )

    patch = client.patch(
        f"/api/v1/asistencia/{registro.id}/justificar",
        json={"motivo_justificacion": "Permiso autorizado"},
        headers=_headers_autenticados(),
    )
    assert patch.status_code == 200

    respuesta = client.get(
        _url_listado(fecha="2026-11-24"),
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    data = respuesta.json()
    assert len(data) == 1
    assert data[0]["justificado"] is True
    assert data[0]["estado_efectivo"] == "Justificado"
    assert data[0]["monto_descuento"] == 0.0
    assert data[0]["justificado_por"] == "admin"
    assert data[0]["motivo_justificacion"] == "Permiso autorizado"
