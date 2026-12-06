from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_admin
from app.repositories.empleado_repository import SQLServerEmpleadoRepository
from app.services.empleado_service import EmpleadoService
from app.schemas.empleado import (
    EmpleadoCreate,
    EmpleadoEstadoUpdate,
    EmpleadoResponse,
    EmpleadoTurnoUpdate,
    EmpleadoUpdate,
)

router = APIRouter(prefix="/api/v1/empleados", tags=["Empleados"])


def get_empleado_service(db: Session = Depends(get_db)) -> EmpleadoService:
    repo = SQLServerEmpleadoRepository(db)
    return EmpleadoService(repo)


@router.post("/", response_model=EmpleadoResponse, status_code=status.HTTP_201_CREATED)
def registrar_empleado(
    empleado: EmpleadoCreate,
    service: EmpleadoService = Depends(get_empleado_service),
):
    return service.registrar_empleado(empleado)


@router.get("/", response_model=List[EmpleadoResponse])
def listar_empleados(service: EmpleadoService = Depends(get_empleado_service)):
    return service.listar_empleados()


@router.put("/{empleado_id}", response_model=EmpleadoResponse)
def actualizar_empleado(
    empleado_id: int,
    datos: EmpleadoUpdate,
    service: EmpleadoService = Depends(get_empleado_service),
):
    return service.actualizar_empleado(empleado_id, datos)


@router.patch("/{empleado_id}/turno", response_model=EmpleadoResponse)
def asignar_turno_empleado(
    empleado_id: int,
    datos: EmpleadoTurnoUpdate,
    _admin: dict = Depends(get_current_admin),
    service: EmpleadoService = Depends(get_empleado_service),
):
    return service.asignar_turno(empleado_id, datos.turno_id)


@router.patch("/{empleado_id}/estado", response_model=EmpleadoResponse)
def cambiar_estado_empleado(
    empleado_id: int,
    datos: EmpleadoEstadoUpdate,
    _admin: dict = Depends(get_current_admin),
    service: EmpleadoService = Depends(get_empleado_service),
):
    return service.cambiar_estado(empleado_id, datos.activo)
