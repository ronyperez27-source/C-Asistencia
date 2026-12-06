import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.core.database import Base, get_db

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


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


@pytest.fixture(autouse=True)
def limpiar_bd():
    Base.metadata.drop_all(bind=engine_test)
    Base.metadata.create_all(bind=engine_test)
    yield


def test_registrar_empleado_valido():
    payload = {
        "dni": "71234567",
        "nombres": "Juan Pérez",
        "cargo": "Grifero",
        "tarifa_hora": 12.5,
    }
    res = client.post("/api/v1/empleados/", json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["dni"] == "71234567"
    assert data["codigo_qr"].startswith("EESH-71234567-")
    assert data["activo"] is True


def test_registrar_dni_duplicado():
    payload = {
        "dni": "71234567",
        "nombres": "Juan Pérez",
        "cargo": "Grifero",
        "tarifa_hora": 12.5,
    }
    client.post("/api/v1/empleados/", json=payload)
    res_dup = client.post("/api/v1/empleados/", json=payload)
    assert res_dup.status_code == 400
    assert res_dup.json()["detail"] == "El DNI ya se encuentra registrado"


def test_registrar_dni_invalido_y_tarifa_negativa():
    res_dni = client.post(
        "/api/v1/empleados/",
        json={"dni": "123", "nombres": "Ana", "cargo": "Cajera", "tarifa_hora": 10},
    )
    assert res_dni.status_code == 422

    res_tarifa = client.post(
        "/api/v1/empleados/",
        json={"dni": "87654321", "nombres": "Ana", "cargo": "Cajera", "tarifa_hora": -5},
    )
    assert res_tarifa.status_code == 422


def test_actualizar_empleado():
    creado = client.post(
        "/api/v1/empleados/",
        json={
            "dni": "44556677",
            "nombres": "Carlos Ruiz",
            "cargo": "Grifero",
            "tarifa_hora": 11.0,
        },
    ).json()

    res = client.put(
        f"/api/v1/empleados/{creado['id']}",
        json={"cargo": "Supervisor", "tarifa_hora": 15.0},
    )
    assert res.status_code == 200
    assert res.json()["cargo"] == "Supervisor"
    assert res.json()["tarifa_hora"] == 15.0


def test_crear_empleado_con_turno_y_cambiar_turno_y_estado():
    from datetime import time
    from app.core.security import SecurityManager
    from app.models.turno import Turno

    db = TestingSessionLocal()
    t1 = Turno(nombre="Mañana", hora_inicio=time(6, 0), hora_fin=time(14, 0), tolerancia_minutos=5)
    t2 = Turno(nombre="Tarde", hora_inicio=time(14, 0), hora_fin=time(22, 0), tolerancia_minutos=5)
    db.add_all([t1, t2])
    db.commit()
    db.refresh(t1)
    db.refresh(t2)
    t1_id, t2_id = t1.id, t2.id
    db.close()

    # Crear con turno_id
    res_create = client.post(
        "/api/v1/empleados/",
        json={
            "dni": "72345678",
            "nombres": "María Gómez",
            "cargo": "Empleado",
            "tarifa_hora": 12.0,
            "turno_id": t1_id,
        },
    )
    assert res_create.status_code == 201
    emp = res_create.json()
    assert emp["turno_id"] == t1_id
    assert emp["turno_nombre"] == "Mañana"
    assert emp["activo"] is True

    # Sin token -> 401 en endpoints protegidos
    assert client.patch(f"/api/v1/empleados/{emp['id']}/turno", json={"turno_id": t2_id}).status_code == 401
    assert client.patch(f"/api/v1/empleados/{emp['id']}/estado", json={"activo": False}).status_code == 401

    token_admin = SecurityManager.create_access_token({"sub": "admin", "rol": "ADMIN"})
    headers = {"Authorization": f"Bearer {token_admin}"}

    # Cambiar turno a Tarde
    res_turno = client.patch(
        f"/api/v1/empleados/{emp['id']}/turno",
        headers=headers,
        json={"turno_id": t2_id},
    )
    assert res_turno.status_code == 200
    assert res_turno.json()["turno_id"] == t2_id
    assert res_turno.json()["turno_nombre"] == "Tarde"

    # Turno inexistente -> 404
    res_turno_404 = client.patch(
        f"/api/v1/empleados/{emp['id']}/turno",
        headers=headers,
        json={"turno_id": 9999},
    )
    assert res_turno_404.status_code == 404

    # Desactivar trabajador
    res_desactivar = client.patch(
        f"/api/v1/empleados/{emp['id']}/estado",
        headers=headers,
        json={"activo": False},
    )
    assert res_desactivar.status_code == 200
    assert res_desactivar.json()["activo"] is False

    # Listado refleja turno_nombre y activo=False
    lista = client.get("/api/v1/empleados/").json()
    assert len(lista) == 1
    assert lista[0]["turno_id"] == t2_id
    assert lista[0]["turno_nombre"] == "Tarde"
    assert lista[0]["activo"] is False

    # Reactivar trabajador
    res_activar = client.patch(
        f"/api/v1/empleados/{emp['id']}/estado",
        headers=headers,
        json={"activo": True},
    )
    assert res_activar.status_code == 200
    assert res_activar.json()["activo"] is True
