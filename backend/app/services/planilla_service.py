from datetime import datetime, date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle
from sqlalchemy import and_, extract
from sqlalchemy.orm import Session

from app.models.empleado import EmpleadoModel
from app.models.asistencia import AsistenciaModel
from app.models.configuracion_descuento import ConfiguracionDescuento
from app.models.turno import Turno


class PlanillaService:
    @staticmethod
    def obtener_configuracion_descuento(db: Session) -> ConfiguracionDescuento:
        """Obtiene la configuración de descuentos o devuelve valores por defecto."""
        config = db.query(ConfiguracionDescuento).order_by(ConfiguracionDescuento.id).first()
        if config is None:
            config = ConfiguracionDescuento(
                tipo_descuento="proporcional_tarifa",
                monto_por_minuto=0.50,
                monto_falta=0.00,
            )
            db.add(config)
            db.commit()
            db.refresh(config)
        return config

    @staticmethod
    def calcular_descuento_tardanza(
        tarifa_hora: float | Decimal,
        minutos_tardanza: int,
        tipo_descuento: str = "proporcional_tarifa",
        monto_por_minuto: float | Decimal | None = None,
    ) -> dict:
        """
        Calcula el descuento por tardanza según la regla configurada:
        - proporcional_tarifa: tarifa_minuto = tarifa_hora / 60
        - monto_fijo: tarifa_minuto = monto_por_minuto
        """
        if minutos_tardanza < 0:
            raise ValueError("Los minutos de tardanza no pueden ser negativos")
        if Decimal(str(tarifa_hora)) < 0:
            raise ValueError("La tarifa por hora no puede ser negativa")

        tarifa_h = Decimal(str(tarifa_hora))
        if tipo_descuento == "monto_fijo" and monto_por_minuto is not None:
            tarifa_min = Decimal(str(monto_por_minuto))
            if tarifa_min < 0:
                raise ValueError("El monto por minuto no puede ser negativo")
        else:
            tarifa_min = tarifa_h / Decimal("60")

        descuento = (tarifa_min * Decimal(minutos_tardanza)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

        return {
            "tarifa_hora": float(tarifa_h.quantize(Decimal("0.01"))),
            "tarifa_minuto": float(tarifa_min.quantize(Decimal("0.0001"))),
            "minutos_tardanza": minutos_tardanza,
            "monto_descuento": float(descuento),
        }

    @staticmethod
    def _calcular_minutos_retraso(fecha_hora: datetime, turnos: list[Turno]) -> int:
        """Determina a qué turno pertenece el marcaje y devuelve los minutos de retraso."""
        hora_marcaje = fecha_hora.time().replace(second=0, microsecond=0)
        hoy = date.today()

        for turno in turnos:
            inicio = turno.hora_inicio
            fin = turno.hora_fin

            # Turno normal (ej. 06:00 a 14:00 o 14:00 a 22:00)
            if inicio <= fin:
                if inicio <= hora_marcaje < fin:
                    diff = datetime.combine(hoy, hora_marcaje) - datetime.combine(hoy, inicio)
                    return max(0, int(diff.total_seconds() // 60))
            # Turno nocturno que cruza medianoche (ej. 22:00 a 06:00)
            else:
                if hora_marcaje >= inicio or hora_marcaje < fin:
                    dt_inicio = datetime.combine(hoy, inicio)
                    dt_marcaje = datetime.combine(
                        hoy + timedelta(days=1) if hora_marcaje < fin else hoy,
                        hora_marcaje,
                    )
                    diff = dt_marcaje - dt_inicio
                    return max(0, int(diff.total_seconds() // 60))

        return 0

    @staticmethod
    def _calcular_horas_trabajadas(asistencias: list[AsistenciaModel]) -> float:
        """Suma las horas de jornadas completadas (ENTRADA seguida de SALIDA)."""
        total_segundos = 0.0
        entrada_pendiente: datetime | None = None

        for registro in asistencias:
            if registro.tipo_evento == "ENTRADA":
                entrada_pendiente = registro.fecha_hora
            elif registro.tipo_evento == "SALIDA" and entrada_pendiente is not None:
                diferencia = (registro.fecha_hora - entrada_pendiente).total_seconds()
                if diferencia > 0:
                    total_segundos += diferencia
                entrada_pendiente = None

        return round(total_segundos / 3600, 2)

    @staticmethod
    def _sanitizar_celda_excel(valor: str) -> str:
        """Evita inyección de fórmulas en Excel si el texto inicia con caracteres de fórmula."""
        texto = str(valor or "")
        if texto.startswith(("=", "+", "-", "@")):
            return "'" + texto
        return texto

    @staticmethod
    def ejecutar_cierre_mensual(
        db: Session,
        anio: int,
        mes: int,
        empleado_id: int | None = None,
        cargo: str | None = None,
        busqueda: str | None = None,
        dni: str | None = None,
    ) -> list[dict]:
        """Consolida horas, ganancia bruta, tardanzas, descuentos y pago neto de empleados activos.

        Parte siempre de `empleados` con un LEFT JOIN a las asistencias del mes,
        de modo que los trabajadores sin marcajes también aparezcan con ceros.
        """
        consulta = (
            db.query(EmpleadoModel, AsistenciaModel)
            .outerjoin(
                AsistenciaModel,
                and_(
                    AsistenciaModel.empleado_id == EmpleadoModel.id,
                    extract("year", AsistenciaModel.fecha_hora) == anio,
                    extract("month", AsistenciaModel.fecha_hora) == mes,
                ),
            )
            .filter(EmpleadoModel.activo == True)
        )

        if empleado_id is not None:
            consulta = consulta.filter(EmpleadoModel.id == empleado_id)
        if dni and dni.strip():
            consulta = consulta.filter(EmpleadoModel.dni == dni.strip())
        if cargo and cargo.strip():
            consulta = consulta.filter(EmpleadoModel.cargo == cargo.strip())

        filas = consulta.order_by(
            EmpleadoModel.id, AsistenciaModel.fecha_hora, AsistenciaModel.id
        ).all()

        empleados_por_id: dict[int, EmpleadoModel] = {}
        asistencias_por_empleado: dict[int, list[AsistenciaModel]] = {}
        termino = busqueda.strip().lower() if busqueda and busqueda.strip() else None

        for empleado, asistencia in filas:
            if termino and termino not in empleado.nombres.lower() and termino not in empleado.dni.lower():
                continue
            empleados_por_id[empleado.id] = empleado
            asistencias_por_empleado.setdefault(empleado.id, [])
            if asistencia is not None:
                asistencias_por_empleado[empleado.id].append(asistencia)

        turnos = db.query(Turno).all()
        config = PlanillaService.obtener_configuracion_descuento(db)
        monto_falta_dec = Decimal(str(config.monto_falta or 0.0)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        resultados = []

        for emp_id, empleado in empleados_por_id.items():
            asistencias = asistencias_por_empleado.get(emp_id, [])

            minutos_acumulados = sum(
                PlanillaService._calcular_minutos_retraso(registro.fecha_hora, turnos)
                for registro in asistencias
                if registro.tipo_evento == "ENTRADA"
                and registro.estado == "Tardanza"
                and not registro.justificado
            )
            faltas_injustificadas = sum(
                1
                for registro in asistencias
                if registro.estado == "Falta" and not registro.justificado
            )
            horas_trabajadas = PlanillaService._calcular_horas_trabajadas(asistencias)
            calculo = PlanillaService.calcular_descuento_tardanza(
                empleado.tarifa_hora,
                minutos_acumulados,
                tipo_descuento=config.tipo_descuento,
                monto_por_minuto=config.monto_por_minuto,
            )

            tarifa_dec = Decimal(str(empleado.tarifa_hora)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            pago_bruto_dec = (
                Decimal(str(horas_trabajadas)) * Decimal(str(empleado.tarifa_hora))
            ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            descuento_tardanza_dec = Decimal(str(calculo["monto_descuento"])).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            descuento_faltas_dec = (monto_falta_dec * Decimal(faltas_injustificadas)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            descuento_dec = (descuento_tardanza_dec + descuento_faltas_dec).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            pago_neto_dec = max(Decimal("0.00"), pago_bruto_dec - descuento_dec).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )

            resultados.append(
                {
                    "empleado_id": empleado.id,
                    "dni": empleado.dni,
                    "nombres": empleado.nombres,
                    "cargo": empleado.cargo,
                    "tarifa_hora": float(tarifa_dec),
                    "horas_trabajadas": horas_trabajadas,
                    "minutos_tardanza": minutos_acumulados,
                    "pago_bruto": float(pago_bruto_dec),
                    "monto_descuento": float(descuento_dec),
                    "pago_neto": float(pago_neto_dec),
                }
            )

        return resultados

    @staticmethod
    def _totales_cierre(datos: list[dict]) -> tuple[float, int, float, float, float]:
        """Devuelve horas, minutos, descuento, pago bruto y pago neto totales del cierre."""
        horas = round(
            sum(float(item.get("horas_trabajadas") or 0.0) for item in datos), 2
        )
        minutos = sum(int(item.get("minutos_tardanza") or 0) for item in datos)
        descuento = round(
            sum(float(item.get("monto_descuento") or 0.0) for item in datos), 2
        )
        bruto = round(
            sum(float(item.get("pago_bruto") or 0.0) for item in datos), 2
        )
        neto = round(
            sum(float(item.get("pago_neto") or 0.0) for item in datos), 2
        )
        return horas, minutos, descuento, bruto, neto

    @staticmethod
    def generar_excel_cierre_mensual(
        datos: list[dict],
        anio: int,
        mes: int,
        es_individual: bool = False,
    ) -> BytesIO:
        """Genera el reporte de planilla en Excel (XLSX) en memoria."""
        periodo = f"{mes:02d}/{anio}"
        libro = Workbook()
        hoja = libro.active
        hoja.title = "Planilla"

        hoja.merge_cells("A1:I1")
        titulo = hoja["A1"]
        if es_individual and len(datos) == 1:
            emp_nombre = PlanillaService._sanitizar_celda_excel(datos[0].get("nombres", ""))
            emp_dni = PlanillaService._sanitizar_celda_excel(datos[0].get("dni", ""))
            titulo.value = (
                f"Grifo El Huamanguino - Reporte Individual: {emp_nombre} (DNI {emp_dni}) ({periodo})"
            )
        else:
            titulo.value = f"Grifo El Huamanguino - Reporte de Planilla ({periodo})"
        titulo.font = Font(bold=True, size=14, color="FFFFFF")
        titulo.fill = PatternFill("solid", fgColor="071426")
        titulo.alignment = Alignment(horizontal="center", vertical="center")
        hoja.row_dimensions[1].height = 28

        encabezados = [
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
        for columna, encabezado in enumerate(encabezados, start=1):
            celda = hoja.cell(row=3, column=columna, value=encabezado)
            celda.font = Font(bold=True, color="FFFFFF")
            celda.fill = PatternFill("solid", fgColor="EA580C")
            celda.alignment = Alignment(
                horizontal="center", vertical="center", wrap_text=True
            )
            celda.border = Border(bottom=Side(style="thin", color="C2410C"))
        hoja.row_dimensions[3].height = 30

        fila = 4
        for item in datos:
            hoja.cell(row=fila, column=1, value=PlanillaService._sanitizar_celda_excel(item.get("dni", "")))
            hoja.cell(row=fila, column=2, value=PlanillaService._sanitizar_celda_excel(item.get("nombres", "")))
            hoja.cell(row=fila, column=3, value=PlanillaService._sanitizar_celda_excel(item.get("cargo", "")))
            hoja.cell(row=fila, column=4, value=float(item.get("tarifa_hora") or 0.0))
            hoja.cell(row=fila, column=5, value=float(item.get("horas_trabajadas") or 0.0))
            hoja.cell(row=fila, column=6, value=int(item.get("minutos_tardanza") or 0))
            hoja.cell(row=fila, column=7, value=float(item.get("pago_bruto") or 0.0))
            hoja.cell(row=fila, column=8, value=float(item.get("monto_descuento") or 0.0))
            hoja.cell(row=fila, column=9, value=float(item.get("pago_neto") or 0.0))

            for columna in range(1, 10):
                celda = hoja.cell(row=fila, column=columna)
                celda.border = Border(bottom=Side(style="thin", color="E2E8F0"))
                if columna in (4, 5, 7, 8, 9):
                    celda.number_format = "0.00"
                    celda.alignment = Alignment(horizontal="right")
                elif columna == 6:
                    celda.number_format = "0"
                    celda.alignment = Alignment(horizontal="right")
            fila += 1

        horas, minutos, descuento, bruto, neto = PlanillaService._totales_cierre(datos)
        hoja.cell(row=fila, column=1, value="TOTAL")
        hoja.merge_cells(start_row=fila, start_column=1, end_row=fila, end_column=4)
        hoja.cell(row=fila, column=5, value=horas)
        hoja.cell(row=fila, column=6, value=minutos)
        hoja.cell(row=fila, column=7, value=bruto)
        hoja.cell(row=fila, column=8, value=descuento)
        hoja.cell(row=fila, column=9, value=neto)

        for columna in range(1, 10):
            celda = hoja.cell(row=fila, column=columna)
            celda.font = Font(bold=True, color="FFFFFF")
            celda.fill = PatternFill("solid", fgColor="0F2744")
            celda.border = Border(top=Side(style="medium", color="EA580C"))
            if columna in (5, 7, 8, 9):
                celda.number_format = "0.00"
                celda.alignment = Alignment(horizontal="right")
            elif columna == 6:
                celda.number_format = "0"
                celda.alignment = Alignment(horizontal="right")
        hoja.cell(row=fila, column=1).alignment = Alignment(horizontal="left")

        hoja.column_dimensions["A"].width = 13
        hoja.column_dimensions["B"].width = 28
        hoja.column_dimensions["C"].width = 16
        hoja.column_dimensions["D"].width = 15
        hoja.column_dimensions["E"].width = 17
        hoja.column_dimensions["F"].width = 17
        hoja.column_dimensions["G"].width = 17
        hoja.column_dimensions["H"].width = 16
        hoja.column_dimensions["I"].width = 18
        hoja.freeze_panes = "A4"
        hoja.auto_filter.ref = f"A3:I{max(fila - 1, 3)}"

        buffer = BytesIO()
        libro.save(buffer)
        buffer.seek(0)
        return buffer

    @staticmethod
    def generar_pdf_cierre_mensual(
        datos: list[dict],
        anio: int,
        mes: int,
        es_individual: bool = False,
    ) -> BytesIO:
        """Genera el reporte de planilla en PDF en memoria."""
        periodo = f"{mes:02d}/{anio}"
        buffer = BytesIO()

        subtitulo_texto = f"Reporte de Planilla - Periodo {periodo}"
        if es_individual and len(datos) == 1:
            emp_nombre = str(datos[0].get("nombres", ""))
            emp_dni = str(datos[0].get("dni", ""))
            subtitulo_texto = (
                f"Reporte Individual - {emp_nombre} (DNI {emp_dni}) - Periodo {periodo}"
            )

        documento = SimpleDocTemplate(
            buffer,
            pagesize=A4,
            rightMargin=22,
            leftMargin=22,
            topMargin=26,
            bottomMargin=26,
            title=subtitulo_texto,
            author="Grifo El Huamanguino",
        )

        estilos = getSampleStyleSheet()
        estilo_titulo = ParagraphStyle(
            "TituloPlanilla",
            parent=estilos["Title"],
            fontName="Helvetica-Bold",
            fontSize=16,
            leading=20,
            alignment=1,
            textColor=colors.HexColor("#071426"),
            spaceAfter=4,
        )
        estilo_subtitulo = ParagraphStyle(
            "SubtituloPlanilla",
            parent=estilos["Normal"],
            fontName="Helvetica",
            fontSize=10,
            leading=14,
            alignment=1,
            textColor=colors.HexColor("#475569"),
            spaceAfter=12,
        )

        elementos = [
            Paragraph("Grifo El Huamanguino", estilo_titulo),
            Paragraph(subtitulo_texto, estilo_subtitulo),
        ]

        filas: list[list[str]] = [
            [
                "DNI",
                "Empleado",
                "Cargo",
                "Tarifa/h",
                "Horas",
                "Tard. (min)",
                "Bruto (S/)",
                "Desc. (S/)",
                "Neto (S/)",
            ]
        ]
        for item in datos:
            filas.append(
                [
                    str(item.get("dni", "")),
                    str(item.get("nombres", "")),
                    str(item.get("cargo", "")),
                    f"{float(item.get('tarifa_hora') or 0.0):.2f}",
                    f"{float(item.get('horas_trabajadas') or 0.0):.2f}",
                    str(int(item.get("minutos_tardanza") or 0)),
                    f"{float(item.get('pago_bruto') or 0.0):.2f}",
                    f"{float(item.get('monto_descuento') or 0.0):.2f}",
                    f"{float(item.get('pago_neto') or 0.0):.2f}",
                ]
            )

        horas, minutos, descuento, bruto, neto = PlanillaService._totales_cierre(datos)
        filas.append(
            [
                "TOTAL",
                "",
                "",
                "",
                f"{horas:.2f}",
                str(minutos),
                f"{bruto:.2f}",
                f"{descuento:.2f}",
                f"{neto:.2f}",
            ]
        )

        tabla = Table(
            filas,
            colWidths=[48, 122, 60, 44, 44, 48, 56, 54, 58],
            repeatRows=1,
        )
        tabla.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#071426")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("ALIGN", (0, 0), (-1, 0), "CENTER"),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                    ("ALIGN", (3, 1), (-1, -1), "RIGHT"),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                    (
                        "ROWBACKGROUNDS",
                        (0, 1),
                        (-1, -1),
                        [colors.white, colors.HexColor("#F8FAFC")],
                    ),
                    ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#0F2744")),
                    ("TEXTCOLOR", (0, -1), (-1, -1), colors.white),
                    ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                    ("LINEABOVE", (0, -1), (-1, -1), 1.0, colors.HexColor("#EA580C")),
                ]
            )
        )
        elementos.append(tabla)

        documento.build(elementos)
        buffer.seek(0)
        return buffer