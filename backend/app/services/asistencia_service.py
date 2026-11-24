from datetime import datetime, time
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.models.empleado import EmpleadoModel
from app.models.asistencia import AsistenciaModel
from app.models.turno import Turno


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
    # 1. Validar que el código no sea nulo, vacío o ilegible[cite: 17]
    if not codigo_qr or not codigo_qr.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Código ilegible o vacío. No se generó registro.",
        )

    codigo_limpio = codigo_qr.strip()

    # 2. Buscar empleado por codigo_qr o dni, verificando que esté activo[cite: 17]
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

    # 3. Obtener el último marcaje del trabajador en el día actual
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

<<<<<<< HEAD
    # 4. Determinar y validar el tipo de evento (ENTRADA o SALIDA)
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
        # Modo automático si no se especifica botón (compatibilidad con pruebas previas)
        if ultimo_registro and ultimo_registro.tipo_evento == "ENTRADA":
            evento_final = "SALIDA"
        else:
            evento_final = "ENTRADA"

    # 5. Calcular el estado del marcaje[cite: 11]
    if evento_final == "ENTRADA":
        estado = _determinar_estado_entrada(db, timestamp_servidor.time())
=======
    tipo_evento = "SALIDA" if (ultima_marca and ultima_marca.tipo_evento == "ENTRADA") else "ENTRADA"

    # 4. Evaluar puntualidad (ejemplo: turno 06:00 AM -> 05:58 AM es "A tiempo")
    minutos_tardanza = 0
    if tipo_evento == "ENTRADA":
        hora_limite = time(6, 0)
        # Normalizamos segundos para comparar contra el minuto exacto del límite
        hora_marcaje = timestamp_servidor.time().replace(second=0, microsecond=0)

        if hora_marcaje <= hora_limite:
            estado = "A tiempo"
        else:
            estado = "Tardanza"
            limite_dt = datetime.combine(timestamp_servidor.date(), hora_limite)
            minutos_tardanza = max(
                0, int((timestamp_servidor - limite_dt).total_seconds() // 60)
            )

        mensaje = f"Entrada Registrada - {estado}"
>>>>>>> origin/main
    else:
        estado = "Completado"

    # 6. Guardar registro en la base de datos[cite: 11]
    nueva_asistencia = AsistenciaModel(
        empleado_id=empleado.id,
        fecha_hora=timestamp_servidor,
        tipo_evento=evento_final,
        estado=estado,
    )
    db.add(nueva_asistencia)
    db.commit()
    db.refresh(nueva_asistencia)

    return {
        "mensaje": f"{evento_final} registrada correctamente ({estado}).",
        "empleado_nombres": empleado.nombres,
<<<<<<< HEAD
        "cargo": getattr(empleado, "cargo", None) or "Operador",
        "tipo_evento": nueva_asistencia.tipo_evento,
        "fecha_hora": nueva_asistencia.fecha_hora,
=======
        "cargo": empleado.cargo,
        "tipo_evento": tipo_evento,
        "fecha_hora": nueva_asistencia.fecha_hora,
        "minutos_tardanza": minutos_tardanza
>>>>>>> origin/main
    }