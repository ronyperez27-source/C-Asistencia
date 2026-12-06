from datetime import datetime, time

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.asistencia import reset_marcaje_rate_limiter
from app.core.database import Base, get_db
from app.main import app
from app.models.asistencia import AsistenciaModel
from app.models.empleado import EmpleadoModel
from app.models.turno import Turno
from app.services.asistencia_service import registrar_marca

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
def preparar_bd_y_limiter():
    Base.metadata.drop_all(bind=engine_test)
    Base.metadata.create_all(bind=engine_test)
    reset_marcaje_rate_limiter()

    override_anterior = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = override_get_db
    try:
        yield
    finally:
        reset_marcaje_rate_limiter()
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


def test_marcaje_empleado_inactivo_retorna_403(db_session):
    empleado = EmpleadoModel(
        dni="70000001",
        nombres="Trabajador Cesado",
        cargo="Grifero",
        tarifa_hora=12.0,
        codigo_qr="QR-INACTIVO-1",
        activo=False,
    )
    db_session.add(empleado)
    db_session.commit()

    resp = client.post("/api/v1/asistencia/marcar", json={"codigo_qr": "70000001"})
    assert resp.status_code == 403
    assert resp.json()["detail"] == "El trabajador se encuentra inactivo"


def test_marcaje_cooldown_dni_5_segundos(db_session):
    empleado = EmpleadoModel(
        dni="70000002",
        nombres="Luis Perez",
        cargo="Grifero",
        tarifa_hora=12.0,
        codigo_qr="QR-COOLDOWN-1",
        activo=True,
    )
    db_session.add(empleado)
    db_session.commit()

    r1 = client.post("/api/v1/asistencia/marcar", json={"codigo_qr": "70000002"})
    assert r1.status_code == 200

    r2 = client.post("/api/v1/asistencia/marcar", json={"codigo_qr": "70000002"})
    assert r2.status_code == 429
    assert "5 segundos" in r2.json()["detail"]


def test_marcaje_rate_limit_ip_15_por_minuto(db_session):
    headers = {"X-Forwarded-For": "203.0.113.10"}
    for i in range(15):
        resp = client.post(
            "/api/v1/asistencia/marcar",
            json={"codigo_qr": f"NO-EXISTE-{i:02d}"},
            headers=headers,
        )
        assert resp.status_code == 404

    resp_bloqueado = client.post(
        "/api/v1/asistencia/marcar",
        json={"codigo_qr": "NO-EXISTE-16"},
        headers=headers,
    )
    assert resp_bloqueado.status_code == 429
    assert "Demasiados intentos" in resp_bloqueado.json()["detail"]


def test_entrada_fuera_de_ventana_turno_dia_y_noche(db_session):
    turno_manana = Turno(
        nombre="Mañana",
        hora_inicio=time(6, 0),
        hora_fin=time(14, 0),
        tolerancia_minutos=5,
    )
    turno_noche = Turno(
        nombre="Noche",
        hora_inicio=time(22, 0),
        hora_fin=time(6, 0),
        tolerancia_minutos=5,
    )
    db_session.add_all([turno_manana, turno_noche])
    db_session.commit()
    db_session.refresh(turno_manana)
    db_session.refresh(turno_noche)

    emp_dia = EmpleadoModel(
        dni="70000003",
        nombres="Operador Dia",
        cargo="Grifero",
        tarifa_hora=12.0,
        codigo_qr="QR-DIA-1",
        turno_id=turno_manana.id,
        activo=True,
    )
    emp_noche = EmpleadoModel(
        dni="70000004",
        nombres="Operador Noche",
        cargo="Grifero",
        tarifa_hora=12.0,
        codigo_qr="QR-NOCHE-1",
        turno_id=turno_noche.id,
        activo=True,
    )
    db_session.add_all([emp_dia, emp_noche])
    db_session.commit()

    # Turno día: 04:59 está fuera de ventana (antes de 05:00)
    with pytest.raises(HTTPException) as exc_temprano:
        registrar_marca(db_session, "QR-DIA-1", datetime(2026, 11, 17, 4, 59, 0), "ENTRADA")
    assert exc_temprano.value.status_code == 400
    assert "06:00 - 14:00" in exc_temprano.value.detail

    # Turno día: 05:00 está dentro de ventana -> A tiempo
    res_dia = registrar_marca(db_session, "QR-DIA-1", datetime(2026, 11, 17, 5, 0, 0), "ENTRADA")
    assert res_dia["tipo_evento"] == "ENTRADA"
    assert "A tiempo" in res_dia["mensaje"]

    # Turno noche (22:00 - 06:00): 20:59 está fuera de ventana
    with pytest.raises(HTTPException) as exc_noche:
        registrar_marca(db_session, "QR-NOCHE-1", datetime(2026, 11, 17, 20, 59, 0), "ENTRADA")
    assert exc_noche.value.status_code == 400
    assert "22:00 - 06:00" in exc_noche.value.detail

    # Turno noche: 21:15 está dentro de ventana (60 min antes) -> A tiempo
    res_noche = registrar_marca(db_session, "QR-NOCHE-1", datetime(2026, 11, 17, 21, 15, 0), "ENTRADA")
    assert res_noche["tipo_evento"] == "ENTRADA"
    assert "A tiempo" in res_noche["mensaje"]

    # Turno noche: ingreso pasada la medianoche (01:30 AM) sigue dentro del turno noche -> Tardanza
    emp_noche2 = EmpleadoModel(
        dni="70000005",
        nombres="Operador Noche Madrugada",
        cargo="Grifero",
        tarifa_hora=12.0,
        codigo_qr="QR-NOCHE-2",
        turno_id=turno_noche.id,
        activo=True,
    )
    db_session.add(emp_noche2)
    db_session.commit()
    res_madrugada = registrar_marca(
        db_session, "QR-NOCHE-2", datetime(2026, 11, 18, 1, 30, 0), "ENTRADA"
    )
    assert res_madrugada["tipo_evento"] == "ENTRADA"
    assert "Tardanza" in res_madrugada["mensaje"]

    # Turno noche: 06:05 AM ya está fuera de ventana
    emp_noche3 = EmpleadoModel(
        dni="70000006",
        nombres="Operador Noche Tarde",
        cargo="Grifero",
        tarifa_hora=12.0,
        codigo_qr="QR-NOCHE-3",
        turno_id=turno_noche.id,
        activo=True,
    )
    db_session.add(emp_noche3)
    db_session.commit()
    with pytest.raises(HTTPException) as exc_noche_fin:
        registrar_marca(db_session, "QR-NOCHE-3", datetime(2026, 11, 18, 6, 5, 0), "ENTRADA")
    assert exc_noche_fin.value.status_code == 400


def test_salida_doble_turno_16_horas_despues_y_limite_18_horas(db_session):
    turno_manana = Turno(
        nombre="Mañana",
        hora_inicio=time(6, 0),
        hora_fin=time(14, 0),
        tolerancia_minutos=5,
    )
    db_session.add(turno_manana)
    db_session.commit()
    db_session.refresh(turno_manana)

    emp = EmpleadoModel(
        dni="70000007",
        nombres="Grifero Doble Turno",
        cargo="Grifero",
        tarifa_hora=12.5,
        codigo_qr="QR-DOBLE-1",
        turno_id=turno_manana.id,
        activo=True,
    )
    db_session.add(emp)
    db_session.commit()

    # Entrada a las 06:00 AM
    res_in = registrar_marca(db_session, "QR-DOBLE-1", datetime(2026, 11, 17, 6, 0, 0), "ENTRADA")
    assert res_in["tipo_evento"] == "ENTRADA"

    # Salida 16 horas después (22:00 PM) cubriendo turno tarde -> debe permitirse
    res_out = registrar_marca(db_session, "QR-DOBLE-1", datetime(2026, 11, 17, 22, 0, 0), "SALIDA")
    assert res_out["tipo_evento"] == "SALIDA"
    assert "Completado" in res_out["mensaje"]

    # Segundo caso: entrada 14:00 y salida 16 horas después cruzando medianoche (06:00 día siguiente)
    emp2 = EmpleadoModel(
        dni="70000008",
        nombres="Grifero Cruza Medianoche",
        cargo="Grifero",
        tarifa_hora=12.5,
        codigo_qr="QR-DOBLE-2",
        activo=True,
    )
    db_session.add(emp2)
    db_session.commit()

    registrar_marca(db_session, "QR-DOBLE-2", datetime(2026, 11, 17, 14, 0, 0), "ENTRADA")
    res_out2 = registrar_marca(db_session, "QR-DOBLE-2", datetime(2026, 11, 18, 6, 0, 0), "SALIDA")
    assert res_out2["tipo_evento"] == "SALIDA"
    assert "Completado" in res_out2["mensaje"]

    # Tercer caso: salida después de más de 18 horas -> rechazada (400)
    emp3 = EmpleadoModel(
        dni="70000009",
        nombres="Grifero Excedido",
        cargo="Grifero",
        tarifa_hora=12.5,
        codigo_qr="QR-DOBLE-3",
        activo=True,
    )
    db_session.add(emp3)
    db_session.commit()

    registrar_marca(db_session, "QR-DOBLE-3", datetime(2026, 11, 17, 6, 0, 0), "ENTRADA")
    with pytest.raises(HTTPException) as exc_18h:
        registrar_marca(db_session, "QR-DOBLE-3", datetime(2026, 11, 18, 0, 1, 0), "SALIDA")
    assert exc_18h.value.status_code == 400
    assert "18 horas" in exc_18h.value.detail
    assert db_session.query(AsistenciaModel).filter(AsistenciaModel.empleado_id == emp3.id).count() == 1
