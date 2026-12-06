from datetime import datetime, time, timedelta

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.time_utils import obtener_timestamp_servidor
from app.models.alerta_ausencia import AlertaAusenciaModel
from app.models.asistencia import AsistenciaModel
from app.models.empleado import EmpleadoModel
from app.models.turno import Turno


def _turno_en_ventana_alerta(turno: Turno, ahora: datetime) -> tuple[bool, datetime.date]:
    """
    Determina si 'ahora' está >= 15 minutos después del inicio del turno
    y antes de que el turno termine. Retorna (aplica, fecha_inicio_turno).
    """
    hoy = ahora.date()
    inicio_hoy = datetime.combine(hoy, turno.hora_inicio)

    if turno.hora_inicio <= turno.hora_fin:
        fin_hoy = datetime.combine(hoy, turno.hora_fin)
        if inicio_hoy + timedelta(minutes=15) <= ahora < fin_hoy:
            return True, hoy
        return False, hoy

    # Turno nocturno que cruza medianoche (ej. 22:00 a 06:00)
    if ahora.time() >= turno.hora_inicio:
        fin_manana = datetime.combine(hoy + timedelta(days=1), turno.hora_fin)
        if inicio_hoy + timedelta(minutes=15) <= ahora < fin_manana:
            return True, hoy
    else:
        ayer = hoy - timedelta(days=1)
        inicio_ayer = datetime.combine(ayer, turno.hora_inicio)
        fin_hoy = datetime.combine(hoy, turno.hora_fin)
        if inicio_ayer + timedelta(minutes=15) <= ahora < fin_hoy:
            return True, ayer

    return False, hoy


def verificar_posibles_ausencias(db: Session, ahora: datetime | None = None) -> list[AlertaAusenciaModel]:
    """Evalúa turnos activos sin marcación tras 15 minutos y genera alertas únicas."""
    momento_actual = ahora or obtener_timestamp_servidor()
    turnos = db.query(Turno).all()
    if not turnos:
        return []

    empleados_activos = db.query(EmpleadoModel).filter(EmpleadoModel.activo == True).all()
    if not empleados_activos:
        return []

    alertas_creadas: list[AlertaAusenciaModel] = []

    for turno in turnos:
        aplica, fecha_turno = _turno_en_ventana_alerta(turno, momento_actual)
        if not aplica:
            continue

        inicio_turno_dt = datetime.combine(fecha_turno, turno.hora_inicio)

        for empleado in empleados_activos:
            # Si el empleado tiene un turno_id asignado específico y no coincide, se omite
            turno_asignado = getattr(empleado, "turno_id", None)
            if turno_asignado is not None and turno_asignado != turno.id:
                continue

            # Verificar si ya marcó ENTRADA desde el inicio de este turno
            ya_marco = (
                db.query(AsistenciaModel)
                .filter(
                    AsistenciaModel.empleado_id == empleado.id,
                    AsistenciaModel.tipo_evento == "ENTRADA",
                    AsistenciaModel.fecha_hora >= inicio_turno_dt,
                )
                .first()
            )
            if ya_marco:
                continue

            # Verificar si ya existe alerta para (empleado_id, turno_id, fecha_turno)
            alerta_existente = (
                db.query(AlertaAusenciaModel)
                .filter(
                    AlertaAusenciaModel.empleado_id == empleado.id,
                    AlertaAusenciaModel.turno_id == turno.id,
                    AlertaAusenciaModel.fecha == fecha_turno,
                )
                .first()
            )
            if alerta_existente:
                continue

            mensaje = (
                f"Atención: El empleado {empleado.nombres} no ha registrado ingreso "
                f"en el turno {turno.nombre}"
            )
            nueva_alerta = AlertaAusenciaModel(
                empleado_id=empleado.id,
                turno_id=turno.id,
                fecha=fecha_turno,
                mensaje=mensaje,
                estado="Pendiente",
                creado_en=momento_actual,
            )

            try:
                db.add(nueva_alerta)
                db.commit()
                db.refresh(nueva_alerta)
                alertas_creadas.append(nueva_alerta)
            except IntegrityError:
                db.rollback()

    return alertas_creadas


def tarea_programada_ausencias() -> None:
    """Job ejecutado cada 1 minuto por APScheduler."""
    db = SessionLocal()
    try:
        verificar_posibles_ausencias(db)
    finally:
        db.close()