from datetime import date, datetime, time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import SecurityManager
from app.core.time_utils import obtener_timestamp_servidor
from app.main import app
from app.models.alerta_ausencia import AlertaAusenciaModel
from app.models.empleado import EmpleadoModel
from app.models.turno import Turno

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


def _headers_autenticados(rol: str = "ADMIN") -> dict[str, str]:
    token = SecurityManager.create_access_token({"sub": "admin", "rol": rol})
    return {"Authorization": f"Bearer {token}"}


def _crear_empleado(db, dni: str = "70556677") -> EmpleadoModel:
    empleado = EmpleadoModel(
        dni=dni,
        nombres="Ana Torres",
        cargo="Grifera",
        tarifa_hora=12.0,
        codigo_qr=f"QR-{dni}",
        activo=True,
    )
    db.add(empleado)
    db.commit()
    db.refresh(empleado)
    return empleado


def _crear_turno(db) -> Turno:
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


def _crear_alerta(
    db,
    empleado: EmpleadoModel,
    turno: Turno,
    estado: str = "Pendiente",
    fecha: date | None = None,
    leida: bool = False,
) -> AlertaAusenciaModel:
    alerta = AlertaAusenciaModel(
        empleado_id=empleado.id,
        turno_id=turno.id,
        fecha=fecha or obtener_timestamp_servidor().date(),
        mensaje=(
            f"Atención: El empleado {empleado.nombres} no ha registrado ingreso "
            f"en el turno {turno.nombre}"
        ),
        estado=estado,
        leida=leida,
        creado_en=obtener_timestamp_servidor(),
    )
    db.add(alerta)
    db.commit()
    db.refresh(alerta)
    return alerta


def test_listado_requiere_token():
    respuesta = client.get("/api/v1/alertas/")

    assert respuesta.status_code == 401
    assert respuesta.headers.get("www-authenticate") == "Bearer"


def test_listado_rechaza_usuario_sin_rol_admin():
    respuesta = client.get(
        "/api/v1/alertas/",
        headers=_headers_autenticados(rol="OPERADOR"),
    )

    assert respuesta.status_code == 403
    assert "administrador" in respuesta.json()["detail"].lower()


def test_listado_incluye_empleado_turno_hora_y_estado_lectura(db_session):
    empleado = _crear_empleado(db_session)
    turno = _crear_turno(db_session)
    _crear_alerta(db_session, empleado, turno)

    respuesta = client.get(
        "/api/v1/alertas/?solo_hoy=true",
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    data = respuesta.json()
    assert data["total"] == 1
    assert data["pendientes"] == 1
    assert data["no_leidas"] == 1

    item = data["items"][0]
    assert item["empleado_nombre"] == "Ana Torres"
    assert item["empleado_dni"] == "70556677"
    assert item["turno_nombre"] == "Mañana"
    assert item["hora_inicio"] == "06:00"
    assert item["hora_fin"] == "14:00"
    assert item["estado"] == "Pendiente"
    assert item["leida"] is False


def test_marcar_alerta_individual_como_leida(db_session):
    empleado = _crear_empleado(db_session)
    turno = _crear_turno(db_session)
    alerta = _crear_alerta(db_session, empleado, turno)

    respuesta = client.patch(
        f"/api/v1/alertas/{alerta.id}/leer",
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    assert respuesta.json() == {"id": alerta.id, "leida": True}

    listado = client.get(
        "/api/v1/alertas/?solo_hoy=true",
        headers=_headers_autenticados(),
    ).json()

    assert listado["no_leidas"] == 0
    assert listado["items"][0]["leida"] is True
    assert listado["items"][0]["estado"] == "Pendiente"


def test_marcar_leida_no_altera_la_hora_de_ingreso(db_session):
    empleado = _crear_empleado(db_session)
    turno = _crear_turno(db_session)
    alerta = _crear_alerta(db_session, empleado, turno, estado="Ingreso registrado")

    momento_ingreso = datetime(2026, 12, 6, 6, 22)
    alerta.actualizado_en = momento_ingreso
    db_session.commit()

    respuesta = client.patch(
        f"/api/v1/alertas/{alerta.id}/leer",
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200

    db_session.expire_all()
    alerta_actualizada = (
        db_session.query(AlertaAusenciaModel)
        .filter(AlertaAusenciaModel.id == alerta.id)
        .first()
    )
    assert alerta_actualizada.leida is True
    assert alerta_actualizada.actualizado_en == momento_ingreso


def test_marcar_alerta_inexistente_devuelve_404():
    respuesta = client.patch(
        "/api/v1/alertas/999999/leer",
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 404
    assert respuesta.json()["detail"] == "Alerta no encontrada"


def test_marcar_todas_las_alertas_del_dia_como_leidas(db_session):
    empleado = _crear_empleado(db_session)
    otro_empleado = _crear_empleado(db_session, dni="70889900")
    turno = _crear_turno(db_session)
    _crear_alerta(db_session, empleado, turno, estado="Pendiente")
    _crear_alerta(db_session, otro_empleado, turno, estado="Ingreso registrado")

    respuesta = client.patch(
        "/api/v1/alertas/leer-todas?solo_hoy=true",
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    assert respuesta.json() == {"actualizadas": 2}

    listado = client.get(
        "/api/v1/alertas/?solo_hoy=true",
        headers=_headers_autenticados(),
    ).json()

    assert listado["no_leidas"] == 0
    assert all(item["leida"] is True for item in listado["items"])


def test_get_con_verificar_genera_y_devuelve_alerta_en_el_mismo_poll(
    db_session,
    monkeypatch,
):
    momento = datetime(2026, 12, 6, 6, 15)
    monkeypatch.setattr(
        "app.api.alertas.obtener_timestamp_servidor",
        lambda: momento,
    )
    monkeypatch.setattr(
        "app.services.alerta_service.obtener_timestamp_servidor",
        lambda: momento,
    )
    monkeypatch.setattr("app.api.alertas._ultima_verificacion", 0.0)

    _crear_empleado(db_session)
    _crear_turno(db_session)

    respuesta = client.get(
        "/api/v1/alertas/?solo_hoy=true&verificar=true",
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    data = respuesta.json()
    assert data["total"] == 1
    assert data["pendientes"] == 1
    assert data["items"][0]["estado"] == "Pendiente"
    assert data["items"][0]["empleado_nombre"] == "Ana Torres"


def test_listado_sin_filtro_de_hoy_incluye_alertas_anteriores(db_session):
    empleado = _crear_empleado(db_session)
    turno = _crear_turno(db_session)
    _crear_alerta(db_session, empleado, turno, fecha=date(2026, 1, 2))
    _crear_alerta(db_session, empleado, turno)

    respuesta = client.get(
        "/api/v1/alertas/?solo_hoy=false",
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    assert respuesta.json()["total"] == 2
