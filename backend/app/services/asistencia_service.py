from datetime import date, datetime, time, timedelta

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.time_utils import obtener_timestamp_servidor
from app.models.alerta_ausencia import AlertaAusenciaModel
from app.models.asistencia import AsistenciaModel
from app.models.empleado import EmpleadoModel
from app.models.turno import Turno
from app.models.usuario import Usuario
from app.services.planilla_service import PlanillaService


ESTADOS_JUSTIFICABLES = ("Tardanza", "Falta")
MAX_HORAS_DOBLE_TURNO = 18
VENTANA_ANTICIPACION_ENTRADA_MIN = 60


def _validar_ventana_entrada_turno(turno: Turno, timestamp_servidor: datetime) -> None:
    """Valida que la ENTRADA esté entre 60 min antes de hora_inicio y hora_fin."""
    fecha_base = timestamp_servidor.date()
    inicio = turno.hora_inicio
    fin = turno.hora_fin
    cruza_medianoche = inicio > fin

    for delta_dias in (-1, 0, 1):
        fecha_inicio = fecha_base + timedelta(days=delta_dias)
        dt_inicio = datetime.combine(fecha_inicio, inicio)
        fecha_fin = fecha_inicio + timedelta(days=1) if cruza_medianoche else fecha_inicio
        dt_fin = datetime.combine(fecha_fin, fin)

        ventana_inicio = dt_inicio - timedelta(minutes=VENTANA_ANTICIPACION_ENTRADA_MIN)
        if ventana_inicio <= timestamp_servidor <= dt_fin:
            return

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=(
            f"Fuera de horario permitido para su turno asignado "
            f"({turno.nombre}: {inicio.strftime('%H:%M')} - {fin.strftime('%H:%M')})."
        ),
    )


def _obtener_turnos(db: Session) -> list[Turno]:
    """Devuelve los turnos configurados o el turno base de mañana como respaldo."""
    turnos = db.query(Turno).all()
    if turnos:
        return turnos

    return [
        Turno(
            nombre="Mañana",
            hora_inicio=time(6, 0),
            hora_fin=time(14, 0),
            tolerancia_minutos=5,
        )
    ]


def _determinar_estado_entrada(
    db: Session,
    hora_marcaje: time,
    turno_asignado: Turno | None = None,
) -> str:
    """Evalúa puntualidad contra el turno asignado o los turnos configurados ('A tiempo' o 'Tardanza')."""
    turnos = [turno_asignado] if turno_asignado is not None else _obtener_turnos(db)

    for turno in turnos:
        inicio = turno.hora_inicio
        fin = turno.hora_fin
        if inicio <= fin:
            if inicio <= hora_marcaje < fin:
                return turno.evaluar_puntualidad(hora_marcaje)
        else:
            if hora_marcaje >= inicio or hora_marcaje < fin:
                return turno.evaluar_puntualidad(hora_marcaje)

    return "A tiempo"


def _serializar_asistencia(
    registro: AsistenciaModel,
    empleado: EmpleadoModel,
    turnos: list[Turno],
    config_descuento=None,
) -> dict:
    justificado = bool(registro.justificado)

    minutos_tardanza = 0
    if registro.tipo_evento == "ENTRADA" and registro.estado == "Tardanza":
        minutos_tardanza = PlanillaService._calcular_minutos_retraso(
            registro.fecha_hora, turnos
        )

    monto_descuento = 0.0
    if not justificado:
        if minutos_tardanza > 0:
            tipo_desc = config_descuento.tipo_descuento if config_descuento else "proporcional_tarifa"
            monto_min = config_descuento.monto_por_minuto if config_descuento else None
            monto_descuento = PlanillaService.calcular_descuento_tardanza(
                empleado.tarifa_hora,
                minutos_tardanza,
                tipo_descuento=tipo_desc,
                monto_por_minuto=monto_min,
            )["monto_descuento"]
        elif registro.estado == "Falta" and config_descuento is not None:
            monto_descuento = round(float(config_descuento.monto_falta or 0.0), 2)

    return {
        "id": registro.id,
        "empleado_id": empleado.id,
        "dni": empleado.dni,
        "nombres": empleado.nombres,
        "cargo": empleado.cargo,
        "fecha_hora": registro.fecha_hora,
        "tipo_evento": registro.tipo_evento,
        "estado": registro.estado,
        "estado_efectivo": "Justificado" if justificado else registro.estado,
        "minutos_tardanza": minutos_tardanza,
        "monto_descuento": monto_descuento,
        "justificado": justificado,
        "justificado_por_id": registro.justificado_por_id,
        "justificado_por": (
            registro.justificador.username if registro.justificador else None
        ),
        "fecha_justificacion": registro.fecha_justificacion,
        "motivo_justificacion": registro.motivo_justificacion,
    }


def listar_asistencias(
    db: Session,
    fecha: date | None = None,
    fecha_desde: date | None = None,
    fecha_hasta: date | None = None,
    empleado_id: int | None = None,
    justificado: bool | None = None,
) -> list[dict]:
    """Lista asistencias con estado efectivo, descuento y auditoría de justificación."""
    consulta = (
        db.query(AsistenciaModel, EmpleadoModel)
        .join(EmpleadoModel, AsistenciaModel.empleado_id == EmpleadoModel.id)
        .options(joinedload(AsistenciaModel.justificador))
    )

    if fecha is not None:
        inicio = datetime.combine(fecha, time.min)
        fin = inicio + timedelta(days=1)
        consulta = consulta.filter(
            AsistenciaModel.fecha_hora >= inicio,
            AsistenciaModel.fecha_hora < fin,
        )
    else:
        if fecha_desde is not None:
            consulta = consulta.filter(
                AsistenciaModel.fecha_hora >= datetime.combine(fecha_desde, time.min)
            )
        if fecha_hasta is not None:
            fin = datetime.combine(fecha_hasta, time.min) + timedelta(days=1)
            consulta = consulta.filter(AsistenciaModel.fecha_hora < fin)

    if empleado_id is not None:
        consulta = consulta.filter(AsistenciaModel.empleado_id == empleado_id)

    if justificado is not None:
        consulta = consulta.filter(AsistenciaModel.justificado == justificado)

    filas = consulta.order_by(
        AsistenciaModel.fecha_hora.desc(), AsistenciaModel.id.desc()
    ).all()
    turnos = _obtener_turnos(db)
    config_descuento = PlanillaService.obtener_configuracion_descuento(db)

    return [
        _serializar_asistencia(registro, empleado, turnos, config_descuento)
        for registro, empleado in filas
    ]


def justificar_asistencia(
    db: Session,
    asistencia_id: int,
    motivo: str,
    username_admin: str,
) -> dict:
    """Marca una tardanza o falta como justificada y registra la auditoría."""
    registro = (
        db.query(AsistenciaModel)
        .options(joinedload(AsistenciaModel.justificador))
        .filter(AsistenciaModel.id == asistencia_id)
        .first()
    )

    if registro is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registro de asistencia no encontrado",
        )

    if registro.justificado:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El registro ya se encuentra justificado",
        )

    if registro.estado not in ESTADOS_JUSTIFICABLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail='Solo se pueden justificar registros con estado "Tardanza" o "Falta"',
        )

    admin = (
        db.query(Usuario)
        .filter(Usuario.username == username_admin, Usuario.activo == True)
        .first()
    )
    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario administrador no encontrado o inactivo",
        )
    if admin.rol != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso restringido únicamente a administradores",
        )

    motivo_limpio = motivo.strip()
    if len(motivo_limpio) < 5:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El motivo de justificación debe tener al menos 5 caracteres",
        )

    registro.justificado = True
    registro.justificado_por_id = admin.id
    registro.fecha_justificacion = obtener_timestamp_servidor()
    registro.motivo_justificacion = motivo_limpio
    db.commit()
    db.refresh(registro)

    empleado = (
        db.query(EmpleadoModel)
        .filter(EmpleadoModel.id == registro.empleado_id)
        .first()
    )
    if empleado is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empleado asociado al registro no encontrado",
        )

    turnos = _obtener_turnos(db)
    config_descuento = PlanillaService.obtener_configuracion_descuento(db)
    return _serializar_asistencia(registro, empleado, turnos, config_descuento)


def registrar_marca(
    db: Session,
    codigo_qr: str,
    timestamp_servidor: datetime,
    tipo_evento: str | None = None,
) -> dict:
    if not codigo_qr or not codigo_qr.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Código ilegible o vacío. No se generó registro.",
        )

    codigo_limpio = codigo_qr.strip()

    empleado = (
        db.query(EmpleadoModel)
        .filter(
            (EmpleadoModel.codigo_qr == codigo_limpio) | (EmpleadoModel.dni == codigo_limpio)
        )
        .first()
    )

    if not empleado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Código no registrado. No se generó registro.",
        )

    if not empleado.activo:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="El trabajador se encuentra inactivo",
        )

    ultimo_registro = (
        db.query(AsistenciaModel)
        .filter(
            AsistenciaModel.empleado_id == empleado.id,
            AsistenciaModel.fecha_hora <= timestamp_servidor,
        )
        .order_by(AsistenciaModel.fecha_hora.desc(), AsistenciaModel.id.desc())
        .first()
    )

    limite_doble_turno = timedelta(hours=MAX_HORAS_DOBLE_TURNO)
    tiene_entrada_abierta = (
        ultimo_registro is not None
        and ultimo_registro.tipo_evento == "ENTRADA"
        and (timestamp_servidor - ultimo_registro.fecha_hora) <= limite_doble_turno
    )

    if tipo_evento == "ENTRADA":
        if tiene_entrada_abierta:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{empleado.nombres} ya tiene una ENTRADA abierta. Debe registrar SALIDA.",
            )
        evento_final = "ENTRADA"
    elif tipo_evento == "SALIDA":
        if not ultimo_registro or ultimo_registro.tipo_evento != "ENTRADA":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{empleado.nombres} no tiene una ENTRADA previa abierta.",
            )
        if (timestamp_servidor - ultimo_registro.fecha_hora) > limite_doble_turno:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Han transcurrido más de {MAX_HORAS_DOBLE_TURNO} horas desde la última "
                    f"ENTRADA de {empleado.nombres}. Contacte al administrador."
                ),
            )
        evento_final = "SALIDA"
    else:
        if tiene_entrada_abierta:
            evento_final = "SALIDA"
        else:
            evento_final = "ENTRADA"

    if evento_final == "ENTRADA":
        turno_asignado_id = getattr(empleado, "turno_id", None)
        turno_asignado = None
        if turno_asignado_id is not None:
            turno_asignado = db.query(Turno).filter(Turno.id == turno_asignado_id).first()
            if turno_asignado is not None:
                _validar_ventana_entrada_turno(turno_asignado, timestamp_servidor)
        estado = _determinar_estado_entrada(db, timestamp_servidor.time(), turno_asignado)
    else:
        estado = "Completado"

    nueva_asistencia = AsistenciaModel(
        empleado_id=empleado.id,
        fecha_hora=timestamp_servidor,
        tipo_evento=evento_final,
        estado=estado,
    )
    db.add(nueva_asistencia)

    if evento_final == "ENTRADA":
        # CAH-12: si había una alerta pendiente para hoy o para el turno nocturno
        # iniciado ayer, se marca como atendida al registrar el ingreso.
        fecha_actual = timestamp_servidor.date()
        fechas_validas = [fecha_actual, fecha_actual - timedelta(days=1)]
        alertas_pendientes = (
            db.query(AlertaAusenciaModel)
            .filter(
                AlertaAusenciaModel.empleado_id == empleado.id,
                AlertaAusenciaModel.fecha.in_(fechas_validas),
                AlertaAusenciaModel.estado == "Pendiente",
            )
            .all()
        )
        for alerta in alertas_pendientes:
            alerta.estado = "Ingreso registrado"
            alerta.actualizado_en = timestamp_servidor

    db.commit()
    db.refresh(nueva_asistencia)

    minutos_tardanza = 0
    if nueva_asistencia.tipo_evento == "ENTRADA" and estado == "Tardanza":
        minutos_tardanza = PlanillaService._calcular_minutos_retraso(
            nueva_asistencia.fecha_hora, _obtener_turnos(db)
        )

    mensaje = f"{evento_final} registrada correctamente ({estado})."

    return {
        "mensaje": mensaje,
        "empleado_nombres": empleado.nombres,
        "cargo": getattr(empleado, "cargo", None) or "Operador",
        "tipo_evento": nueva_asistencia.tipo_evento,
        "fecha_hora": nueva_asistencia.fecha_hora,
        "minutos_tardanza": minutos_tardanza,
    }
