from datetime import datetime, time
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import SecurityManager
from app.main import app
from app.models.asistencia import AsistenciaModel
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


def _headers_autenticados() -> dict[str, str]:
    token = SecurityManager.create_access_token({"sub": "admin", "rol": "ADMIN"})
    return {"Authorization": f"Bearer {token}"}


def _crear_empleado(
    db,
    dni: str,
    nombres: str,
    cargo: str = "Grifero",
    tarifa_hora: float = 12.0,
    activo: bool = True,
) -> EmpleadoModel:
    empleado = EmpleadoModel(
        dni=dni,
        nombres=nombres,
        cargo=cargo,
        tarifa_hora=tarifa_hora,
        codigo_qr=f"QR-{dni}",
        activo=activo,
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
    return turno


def _url_cierre(anio: int = 2026, mes: int = 11) -> str:
    return f"/api/v1/planilla/cierre-mensual?anio={anio}&mes={mes}"


def test_cierre_mensual_requiere_token():
    respuesta = client.get(_url_cierre())

    assert respuesta.status_code == 401
    assert respuesta.headers.get("www-authenticate") == "Bearer"


def test_cierre_mensual_rechaza_token_invalido():
    respuesta = client.get(
        _url_cierre(),
        headers={"Authorization": "Bearer token-invalido"},
    )

    assert respuesta.status_code == 401


def test_cierre_incluye_empleado_activo_sin_asistencias(db_session):
    empleado = _crear_empleado(
        db_session,
        dni="70000001",
        nombres="Sin Asistencias",
        tarifa_hora=15.0,
    )

    respuesta = client.get(_url_cierre(), headers=_headers_autenticados())

    assert respuesta.status_code == 200
    data = respuesta.json()
    assert len(data) == 1
    assert data[0] == {
        "empleado_id": empleado.id,
        "dni": "70000001",
        "nombres": "Sin Asistencias",
        "cargo": "Grifero",
        "tarifa_hora": 15.0,
        "horas_trabajadas": 0.0,
        "minutos_tardanza": 0,
        "pago_bruto": 0.0,
        "monto_descuento": 0.0,
        "pago_neto": 0.0,
    }


def test_cierre_calcula_horas_de_jornada_completa(db_session):
    empleado = _crear_empleado(db_session, dni="70000002", nombres="Jornada Completa")
    _crear_turno_manana(db_session)

    db_session.add_all(
        [
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 10, 6, 0),
                tipo_evento="ENTRADA",
                estado="A tiempo",
            ),
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 10, 14, 0),
                tipo_evento="SALIDA",
                estado="Completado",
            ),
        ]
    )
    db_session.commit()

    respuesta = client.get(_url_cierre(), headers=_headers_autenticados())

    assert respuesta.status_code == 200
    data = respuesta.json()
    assert len(data) == 1
    assert data[0]["horas_trabajadas"] == 8.0
    assert data[0]["minutos_tardanza"] == 0
    assert data[0]["pago_bruto"] == 96.0
    assert data[0]["monto_descuento"] == 0.0
    assert data[0]["pago_neto"] == 96.0


def test_cierre_calcula_tardanza_y_descuento(db_session):
    empleado = _crear_empleado(
        db_session,
        dni="70000003",
        nombres="Con Tardanza",
        tarifa_hora=12.0,
    )
    _crear_turno_manana(db_session)

    db_session.add_all(
        [
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 12, 6, 15),
                tipo_evento="ENTRADA",
                estado="Tardanza",
            ),
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 12, 14, 0),
                tipo_evento="SALIDA",
                estado="Completado",
            ),
        ]
    )
    db_session.commit()

    respuesta = client.get(_url_cierre(), headers=_headers_autenticados())

    assert respuesta.status_code == 200
    data = respuesta.json()
    assert len(data) == 1
    assert data[0]["horas_trabajadas"] == 7.75
    assert data[0]["minutos_tardanza"] == 15
    assert data[0]["pago_bruto"] == 93.0
    assert data[0]["monto_descuento"] == 3.0
    assert data[0]["pago_neto"] == 90.0


def test_cierre_omite_tardanza_justificada(db_session):
    empleado = _crear_empleado(
        db_session,
        dni="70000007",
        nombres="Tardanza Justificada",
        tarifa_hora=12.0,
    )
    _crear_turno_manana(db_session)

    db_session.add_all(
        [
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 15, 6, 15),
                tipo_evento="ENTRADA",
                estado="Tardanza",
                justificado=True,
                fecha_justificacion=datetime(2026, 11, 15, 8, 0),
                motivo_justificacion="Permiso autorizado",
            ),
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 15, 14, 0),
                tipo_evento="SALIDA",
                estado="Completado",
            ),
        ]
    )
    db_session.commit()

    respuesta = client.get(_url_cierre(), headers=_headers_autenticados())

    assert respuesta.status_code == 200
    data = respuesta.json()
    assert len(data) == 1
    assert data[0]["horas_trabajadas"] == 7.75
    assert data[0]["minutos_tardanza"] == 0
    assert data[0]["monto_descuento"] == 0.0


def test_cierre_excluye_empleados_inactivos(db_session):
    _crear_empleado(
        db_session,
        dni="70000004",
        nombres="Empleado Inactivo",
        activo=False,
    )

    respuesta = client.get(_url_cierre(), headers=_headers_autenticados())

    assert respuesta.status_code == 200
    assert respuesta.json() == []


def test_simular_descuento_sigue_siendo_publico():
    respuesta = client.get(
        "/api/v1/planilla/simular-descuento",
        params={"tarifa_hora": 12.0, "minutos_tardanza": 30},
    )

    assert respuesta.status_code == 200
    assert respuesta.json()["monto_descuento"] == 6.0


@pytest.mark.parametrize(
    "ruta",
    [
        "/api/v1/planilla/exportar/excel",
        "/api/v1/planilla/exportar/pdf",
    ],
)
def test_exportaciones_requieren_token(ruta):
    respuesta = client.get(ruta, params={"anio": 2026, "mes": 11})

    assert respuesta.status_code == 401
    assert respuesta.headers.get("www-authenticate") == "Bearer"


def test_exportar_excel_con_token(db_session):
    empleado = _crear_empleado(
        db_session,
        dni="70000005",
        nombres="Exportación Excel",
        tarifa_hora=12.0,
    )
    _crear_turno_manana(db_session)
    db_session.add_all(
        [
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 13, 6, 15),
                tipo_evento="ENTRADA",
                estado="Tardanza",
            ),
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 13, 14, 0),
                tipo_evento="SALIDA",
                estado="Completado",
            ),
        ]
    )
    db_session.commit()

    respuesta = client.get(
        "/api/v1/planilla/exportar/excel",
        params={"anio": 2026, "mes": 11},
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    assert (
        respuesta.headers["content-type"]
        == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert (
        respuesta.headers["content-disposition"]
        == 'attachment; filename="planilla_2026_11.xlsx"'
    )
    assert len(respuesta.content) > 0

    libro = load_workbook(BytesIO(respuesta.content))
    hoja = libro.active

    assert hoja["A1"].value == (
        "Grifo El Huamanguino - Reporte de Planilla (11/2026)"
    )
    assert [hoja.cell(row=3, column=columna).value for columna in range(1, 10)] == [
        "DNI",
        "Empleado",
        "Cargo",
        "Tarifa/h (S/)",
        "Horas Trabajadas",
        "Minutos Tardanza",
        "Pago Bruto (S/)",
        "Descuento (S/)",
        "Neto a Pagar (S/)",
    ]
    assert hoja["A4"].value == "70000005"
    assert hoja["B4"].value == "Exportación Excel"
    assert hoja["C4"].value == "Grifero"
    assert hoja["D4"].value == 12.0
    assert hoja["E4"].value == 7.75
    assert hoja["F4"].value == 15
    assert hoja["G4"].value == 93.0
    assert hoja["H4"].value == 3.0
    assert hoja["I4"].value == 90.0
    assert hoja["A5"].value == "TOTAL"
    assert hoja["E5"].value == 7.75
    assert hoja["F5"].value == 15
    assert hoja["G5"].value == 93.0
    assert hoja["H5"].value == 3.0
    assert hoja["I5"].value == 90.0


def test_exportar_pdf_con_token(db_session):
    empleado = _crear_empleado(
        db_session,
        dni="70000006",
        nombres="Exportación PDF",
        tarifa_hora=12.0,
    )
    _crear_turno_manana(db_session)
    db_session.add_all(
        [
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 14, 6, 15),
                tipo_evento="ENTRADA",
                estado="Tardanza",
            ),
            AsistenciaModel(
                empleado_id=empleado.id,
                fecha_hora=datetime(2026, 11, 14, 14, 0),
                tipo_evento="SALIDA",
                estado="Completado",
            ),
        ]
    )
    db_session.commit()

    respuesta = client.get(
        "/api/v1/planilla/exportar/pdf",
        params={"anio": 2026, "mes": 11},
        headers=_headers_autenticados(),
    )

    assert respuesta.status_code == 200
    assert respuesta.headers["content-type"] == "application/pdf"
    assert (
        respuesta.headers["content-disposition"]
        == 'attachment; filename="planilla_2026_11.pdf"'
    )
    assert len(respuesta.content) > 0
    assert respuesta.content.startswith(b"%PDF")


def test_cierre_filtros_por_cargo_y_busqueda(db_session):
    emp1 = _crear_empleado(
        db_session,
        dni="70000010",
        nombres="Carlos Mendoza",
        cargo="Grifero",
        tarifa_hora=10.0,
    )
    _crear_empleado(
        db_session,
        dni="70000011",
        nombres="Lucia Quispe",
        cargo="Supervisor",
        tarifa_hora=15.0,
    )
    _crear_turno_manana(db_session)
    db_session.add_all(
        [
            AsistenciaModel(
                empleado_id=emp1.id,
                fecha_hora=datetime(2026, 11, 15, 6, 0),
                tipo_evento="ENTRADA",
                estado="A tiempo",
            ),
            AsistenciaModel(
                empleado_id=emp1.id,
                fecha_hora=datetime(2026, 11, 15, 14, 0),
                tipo_evento="SALIDA",
                estado="Completado",
            ),
        ]
    )
    db_session.commit()

    res_cargo = client.get(
        f"{_url_cierre()}&cargo=Supervisor",
        headers=_headers_autenticados(),
    )
    assert res_cargo.status_code == 200
    assert [item["dni"] for item in res_cargo.json()] == ["70000011"]

    res_busq = client.get(
        f"{_url_cierre()}&busqueda=Carlos",
        headers=_headers_autenticados(),
    )
    assert res_busq.status_code == 200
    data_busq = res_busq.json()
    assert len(data_busq) == 1
    assert data_busq[0]["pago_bruto"] == 80.0
    assert data_busq[0]["pago_neto"] == 80.0


def test_exportar_individual_excel_pdf_y_404(db_session):
    emp1 = _crear_empleado(
        db_session,
        dni="70000020",
        nombres="Individual Uno",
        cargo="Grifero",
        tarifa_hora=12.0,
    )
    _crear_empleado(
        db_session,
        dni="70000021",
        nombres="Individual Dos",
        cargo="Supervisor",
        tarifa_hora=15.0,
    )
    _crear_turno_manana(db_session)
    db_session.add_all(
        [
            AsistenciaModel(
                empleado_id=emp1.id,
                fecha_hora=datetime(2026, 11, 16, 6, 0),
                tipo_evento="ENTRADA",
                estado="A tiempo",
            ),
            AsistenciaModel(
                empleado_id=emp1.id,
                fecha_hora=datetime(2026, 11, 16, 14, 0),
                tipo_evento="SALIDA",
                estado="Completado",
            ),
        ]
    )
    db_session.commit()

    res_xls = client.get(
        "/api/v1/planilla/exportar/excel",
        params={"anio": 2026, "mes": 11, "empleado_id": emp1.id},
        headers=_headers_autenticados(),
    )
    assert res_xls.status_code == 200
    assert (
        res_xls.headers["content-disposition"]
        == 'attachment; filename="planilla_2026_11_70000020.xlsx"'
    )
    wb = load_workbook(BytesIO(res_xls.content))
    ws = wb.active
    assert ws["A1"].value == (
        "Grifo El Huamanguino - Reporte Individual: Individual Uno (DNI 70000020) (11/2026)"
    )
    assert ws["A4"].value == "70000020"
    assert ws["A5"].value == "TOTAL"

    res_pdf = client.get(
        "/api/v1/planilla/exportar/pdf",
        params={"anio": 2026, "mes": 11, "empleado_id": emp1.id},
        headers=_headers_autenticados(),
    )
    assert res_pdf.status_code == 200
    assert (
        res_pdf.headers["content-disposition"]
        == 'attachment; filename="planilla_2026_11_70000020.pdf"'
    )
    assert res_pdf.content.startswith(b"%PDF")

    res_404 = client.get(
        "/api/v1/planilla/exportar/excel",
        params={"anio": 2026, "mes": 11, "empleado_id": 99999},
        headers=_headers_autenticados(),
    )
    assert res_404.status_code == 404


def test_configuracion_descuentos_y_calculo_dinamico(db_session):
    emp = _crear_empleado(
        db_session,
        dni="70000030",
        nombres="Regla Dinamica",
        cargo="Grifero",
        tarifa_hora=12.0,
    )
    _crear_turno_manana(db_session)
    db_session.add_all(
        [
            AsistenciaModel(
                empleado_id=emp.id,
                fecha_hora=datetime(2026, 11, 17, 6, 10),
                tipo_evento="ENTRADA",
                estado="Tardanza",
            ),
            AsistenciaModel(
                empleado_id=emp.id,
                fecha_hora=datetime(2026, 11, 17, 14, 0),
                tipo_evento="SALIDA",
                estado="Completado",
            ),
            AsistenciaModel(
                empleado_id=emp.id,
                fecha_hora=datetime(2026, 11, 18, 6, 0),
                tipo_evento="ENTRADA",
                estado="Falta",
            ),
        ]
    )
    db_session.commit()

    # Requiere auth
    assert client.get("/api/v1/configuracion/descuentos").status_code == 401

    # Actualizar a monto_fijo = 0.50/min y monto_falta = 40.00
    res_put = client.put(
        "/api/v1/configuracion/descuentos",
        headers=_headers_autenticados(),
        json={
            "tipo_descuento": "monto_fijo",
            "monto_por_minuto": 0.50,
            "monto_falta": 40.00,
        },
    )
    assert res_put.status_code == 200
    assert res_put.json()["tipo_descuento"] == "monto_fijo"
    assert res_put.json()["monto_por_minuto"] == 0.5
    assert res_put.json()["monto_falta"] == 40.0

    # 10 min * 0.50 = 5.00 + 1 falta * 40.00 = 45.00
    res_cierre = client.get(_url_cierre(), headers=_headers_autenticados())
    assert res_cierre.status_code == 200
    item = res_cierre.json()[0]
    assert item["minutos_tardanza"] == 10
    assert item["monto_descuento"] == 45.0
