from datetime import datetime, time, timedelta
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.models.empleado import EmpleadoModel
from app.models.asistencia import AsistenciaModel
from app.models.turno import Turno
from app.models.alerta_ausencia import AlertaAusenciaModel


def _determinar_estado_entrada(db: Session, hora_marcaje: time) -> str:
    """Evalúa puntualidad contra los turnos configurados ('A tiempo' o 'Tardanza')."""
    turnos = db.query(Turno).all()
    if not turnos:
        return "A tiempo"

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
            (EmpleadoModel.codigo_qr == codigo_limpio) | (EmpleadoModel.dni == codigo_limpio),
            EmpleadoModel.activo == True,
        )
        .first()
    )

    if not empleado:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Código no registrado o trabajador inactivo. No se generó registro.",
        )

    inicio_dia = datetime.combine(timestamp_servidor.date(), time.min)
    ultimo_registro = (
        db.query(AsistenciaModel)
        .filter(
            AsistenciaModel.empleado_id == empleado.id,
            AsistenciaModel.fecha_hora >= inicio_dia,
        )
        .order_by(AsistenciaModel.fecha_hora.desc())
        .first()
    )

    if tipo_evento == "ENTRADA":
        if ultimo_registro and ultimo_registro.tipo_evento == "ENTRADA":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{empleado.nombres} ya tiene una ENTRADA abierta. Debe registrar SALIDA.",
            )
        evento_final = "ENTRADA"
    elif tipo_evento == "SALIDA":
        if not ultimo_registro or ultimo_registro.tipo_evento != "ENTRADA":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{empleado.nombres} no tiene una ENTRADA previa registrada hoy.",
            )
        evento_final = "SALIDA"
    else:
        if ultimo_registro and ultimo_registro.tipo_evento == "ENTRADA":
            evento_final = "SALIDA"
        else:
            evento_final = "ENTRADA"

    if evento_final == "ENTRADA":
        estado = _determinar_estado_entrada(db, timestamp_servidor.time())
    else:
        estado = "Completado"

    nueva_asistencia = AsistenciaModel(
        empleado_id=empleado.id,
        fecha_hora=timestamp_servidor,
        tipo_evento=evento_final,
        estado=estado,
    )
    
    if evento_final == "ENTRADA":
        estado = _determinar_estado_entrada(db, timestamp_servidor.time())

        # CAH-54: Si existía alerta "Pendiente" para hoy (o turno nocturno iniciado ayer), actualizarla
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
    else:
        estado = "Completado"
        
    db.add(nueva_asistencia)
    db.commit()
    db.refresh(nueva_asistencia)

    return {
        "mensaje": f"{evento_final} registrada correctamente ({estado}).",
        "empleado_nombres": empleado.nombres,
        "cargo": getattr(empleado, "cargo", None) or "Operador",
        "tipo_evento": nueva_asistencia.tipo_evento,
        "fecha_hora": nueva_asistencia.fecha_hora,
    }