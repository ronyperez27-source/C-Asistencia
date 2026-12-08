from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user
from app.schemas.planilla import CierreMensualItemResponse, DescuentoTardanzaResponse
from app.services.planilla_service import PlanillaService

router = APIRouter(prefix="/planilla", tags=["Planilla"])

MEDIA_TYPE_EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
MEDIA_TYPE_PDF = "application/pdf"


@router.get("/simular-descuento", response_model=DescuentoTardanzaResponse)
def simular_descuento(
    tarifa_hora: float = Query(..., ge=0, description="Tarifa por hora del trabajador"),
    minutos_tardanza: int = Query(..., ge=0, description="Minutos acumulados de tardanza"),
    db: Session = Depends(get_db),
):
    config = PlanillaService.obtener_configuracion_descuento(db)
    return PlanillaService.calcular_descuento_tardanza(
        tarifa_hora,
        minutos_tardanza,
        tipo_descuento=config.tipo_descuento,
        monto_por_minuto=config.monto_por_minuto,
    )


@router.get("/cierre-mensual", response_model=List[CierreMensualItemResponse])
def cierre_mensual_descuentos(
    anio: int = Query(..., ge=2020, le=2100),
    mes: int = Query(..., ge=1, le=12),
    empleado_id: int | None = Query(None, gt=0),
    trabajador_id: int | None = Query(None, gt=0),
    dni: str | None = Query(None),
    cargo: str | None = Query(None),
    busqueda: str | None = Query(None),
    db: Session = Depends(get_db),
    _usuario_actual: dict = Depends(get_current_user),
):
    id_objetivo = empleado_id if empleado_id is not None else trabajador_id
    return PlanillaService.ejecutar_cierre_mensual(
        db,
        anio,
        mes,
        empleado_id=id_objetivo,
        cargo=cargo,
        busqueda=busqueda,
        dni=dni,
    )


@router.get("/exportar/excel")
def exportar_excel(
    anio: int = Query(..., ge=2020, le=2100),
    mes: int = Query(..., ge=1, le=12),
    empleado_id: int | None = Query(None, gt=0),
    trabajador_id: int | None = Query(None, gt=0),
    dni: str | None = Query(None),
    cargo: str | None = Query(None),
    busqueda: str | None = Query(None),
    db: Session = Depends(get_db),
    _usuario_actual: dict = Depends(get_current_user),
):
    id_objetivo = empleado_id if empleado_id is not None else trabajador_id
    dni_limpio = dni.strip() if dni and dni.strip() else None
    datos = PlanillaService.ejecutar_cierre_mensual(
        db,
        anio,
        mes,
        empleado_id=id_objetivo,
        cargo=cargo,
        busqueda=busqueda,
        dni=dni_limpio,
    )
    filtro_individual = id_objetivo is not None or dni_limpio is not None
    if filtro_individual and not datos:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empleado no encontrado o inactivo",
        )
    es_individual = filtro_individual and len(datos) == 1
    archivo = PlanillaService.generar_excel_cierre_mensual(
        datos, anio, mes, es_individual=es_individual
    )
    sufijo = f"_{datos[0]['dni']}" if es_individual else ""
    return Response(
        content=archivo.getvalue(),
        media_type=MEDIA_TYPE_EXCEL,
        headers={
            "Content-Disposition": f'attachment; filename="planilla_{anio}_{mes:02d}{sufijo}.xlsx"'
        },
    )


@router.get("/exportar/pdf")
def exportar_pdf(
    anio: int = Query(..., ge=2020, le=2100),
    mes: int = Query(..., ge=1, le=12),
    empleado_id: int | None = Query(None, gt=0),
    trabajador_id: int | None = Query(None, gt=0),
    dni: str | None = Query(None),
    cargo: str | None = Query(None),
    busqueda: str | None = Query(None),
    db: Session = Depends(get_db),
    _usuario_actual: dict = Depends(get_current_user),
):
    id_objetivo = empleado_id if empleado_id is not None else trabajador_id
    dni_limpio = dni.strip() if dni and dni.strip() else None
    datos = PlanillaService.ejecutar_cierre_mensual(
        db,
        anio,
        mes,
        empleado_id=id_objetivo,
        cargo=cargo,
        busqueda=busqueda,
        dni=dni_limpio,
    )
    filtro_individual = id_objetivo is not None or dni_limpio is not None
    if filtro_individual and not datos:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Empleado no encontrado o inactivo",
        )
    es_individual = filtro_individual and len(datos) == 1
    archivo = PlanillaService.generar_pdf_cierre_mensual(
        datos, anio, mes, es_individual=es_individual
    )
    sufijo = f"_{datos[0]['dni']}" if es_individual else ""
    return Response(
        content=archivo.getvalue(),
        media_type=MEDIA_TYPE_PDF,
        headers={
            "Content-Disposition": f'attachment; filename="planilla_{anio}_{mes:02d}{sufijo}.pdf"'
        },
    )
