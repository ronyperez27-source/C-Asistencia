from datetime import datetime, time

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.models.alerta_ausencia import AlertaAusenciaModel
from app.models.empleado import EmpleadoModel
from app.models.turno import Turno
from app.services.alerta_service import verificar_posibles_ausencias
from app.services.asistencia_service import registrar_marca


def _crear_sesion_memoria():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine)()


def test_escenario_1_tardanza_normal_sin_alerta_ausencia():
    db = _crear_sesion_memoria()
    turno = Turno(nombre="Turno Mañana", hora_inicio=time(6, 0), hora_fin=time(14, 0), tolerancia_minutos=5)
    emp = EmpleadoModel(
        nombres="Carlos Quispe",
        dni="70112233",
        cargo="Empleado",
        tarifa_hora=12.0,
        codigo_qr="70112233",
        activo=True,
    )
    db.add_all([turno, emp])
    db.commit()

    # Empleado marca ingreso a las 06:10 a. m. (tardanza normal, < 15 min)
    res = registrar_marca(db, "70112233", datetime(2026, 12, 6, 6, 10), tipo_evento="ENTRADA")
    alertas = db.query(AlertaAusenciaModel).all()

    assert "Tardanza" in res["mensaje"]
    assert len(alertas) == 0


def test_escenario_2_generacion_alerta_unica_a_los_15_minutos():
    db = _crear_sesion_memoria()
    turno = Turno(nombre="Turno Mañana", hora_inicio=time(6, 0), hora_fin=time(14, 0), tolerancia_minutos=5)
    emp = EmpleadoModel(
        nombres="Lucía Ramos",
        dni="70445566",
        cargo="Empleado",
        tarifa_hora=12.0,
        codigo_qr="70445566",
        activo=True,
    )
    db.add_all([turno, emp])
    db.commit()

    # Ejecución a las 06:15 a. m. y repetición a las 06:16 a. m.
    verificar_posibles_ausencias(db, datetime(2026, 12, 6, 6, 15))
    verificar_posibles_ausencias(db, datetime(2026, 12, 6, 6, 16))

    alertas = db.query(AlertaAusenciaModel).all()
    assert len(alertas) == 1
    assert alertas[0].estado == "Pendiente"
    assert alertas[0].mensaje == "Atención: El empleado Lucía Ramos no ha registrado ingreso en el turno Turno Mañana"


def test_escenario_3_actualizacion_automatica_al_llegar_despues():
    db = _crear_sesion_memoria()
    turno = Turno(nombre="Turno Mañana", hora_inicio=time(6, 0), hora_fin=time(14, 0), tolerancia_minutos=5)
    emp = EmpleadoModel(
        nombres="Marco Silva",
        dni="70778899",
        cargo="Empleado",
        tarifa_hora=12.0,
        codigo_qr="70778899",
        activo=True,
    )
    db.add_all([turno, emp])
    db.commit()

    # 06:15 a. m. -> Genera alerta Pendiente
    verificar_posibles_ausencias(db, datetime(2026, 12, 6, 6, 15))

    # 06:22 a. m. -> Marca ingreso en el kiosco
    res = registrar_marca(db, "70778899", datetime(2026, 12, 6, 6, 22), tipo_evento="ENTRADA")
    alerta = db.query(AlertaAusenciaModel).first()

    assert "Tardanza" in res["mensaje"]
    assert alerta is not None
    assert alerta.estado == "Ingreso registrado"