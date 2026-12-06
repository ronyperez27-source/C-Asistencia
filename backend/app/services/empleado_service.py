import uuid
from typing import List
from fastapi import HTTPException, status

from app.models.empleado import EmpleadoModel
from app.repositories.empleado_repository import IEmpleadoRepository
from app.schemas.empleado import EmpleadoCreate, EmpleadoResponse, EmpleadoUpdate


class EmpleadoService:
    def __init__(self, repo: IEmpleadoRepository):
        self.repo = repo

    def generar_codigo_qr_unico(self, dni: str) -> str:
        sufijo = uuid.uuid4().hex[:6].upper()
        return f"EESH-{dni}-{sufijo}"

    def _validar_turno_opcional(self, turno_id: int | None) -> None:
        if turno_id is not None and not self.repo.obtener_turno_por_id(turno_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Turno no encontrado",
            )

    def _to_response(self, emp: EmpleadoModel) -> EmpleadoResponse:
        turno = getattr(emp, "turno", None)
        return EmpleadoResponse(
            id=emp.id,
            dni=emp.dni,
            nombres=emp.nombres,
            cargo=emp.cargo,
            tarifa_hora=emp.tarifa_hora,
            codigo_qr=emp.codigo_qr,
            turno_id=emp.turno_id,
            turno_nombre=turno.nombre if turno is not None else None,
            activo=bool(emp.activo),
        )

    def registrar_empleado(self, datos: EmpleadoCreate) -> EmpleadoResponse:
        existente = self.repo.obtener_por_dni(datos.dni)
        if existente:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El DNI ya se encuentra registrado",
            )

        self._validar_turno_opcional(datos.turno_id)

        nuevo_empleado = EmpleadoModel(
            dni=datos.dni,
            nombres=datos.nombres.strip(),
            cargo=datos.cargo.strip(),
            tarifa_hora=datos.tarifa_hora,
            codigo_qr=self.generar_codigo_qr_unico(datos.dni),
            turno_id=datos.turno_id,
            activo=True,
        )
        guardado = self.repo.crear(nuevo_empleado)
        return self._to_response(guardado)

    def listar_empleados(self) -> List[EmpleadoResponse]:
        empleados = self.repo.listar()
        return [self._to_response(emp) for emp in empleados]

    def actualizar_empleado(
        self, empleado_id: int, datos: EmpleadoUpdate
    ) -> EmpleadoResponse:
        empleado = self.repo.obtener_por_id(empleado_id)
        if not empleado:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Empleado no encontrado",
            )

        if datos.nombres is not None:
            empleado.nombres = datos.nombres.strip()
        if datos.cargo is not None:
            empleado.cargo = datos.cargo.strip()
        if datos.tarifa_hora is not None:
            empleado.tarifa_hora = datos.tarifa_hora
        if datos.turno_id is not None:
            self._validar_turno_opcional(datos.turno_id)
            empleado.turno_id = datos.turno_id
        if datos.activo is not None:
            empleado.activo = datos.activo

        actualizado = self.repo.actualizar(empleado)
        return self._to_response(actualizado)

    def asignar_turno(self, empleado_id: int, turno_id: int | None) -> EmpleadoResponse:
        empleado = self.repo.obtener_por_id(empleado_id)
        if not empleado:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Empleado no encontrado",
            )

        self._validar_turno_opcional(turno_id)
        empleado.turno_id = turno_id
        actualizado = self.repo.actualizar(empleado)
        return self._to_response(actualizado)

    def cambiar_estado(self, empleado_id: int, activo: bool) -> EmpleadoResponse:
        empleado = self.repo.obtener_por_id(empleado_id)
        if not empleado:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Empleado no encontrado",
            )

        empleado.activo = activo
        actualizado = self.repo.actualizar(empleado)
        return self._to_response(actualizado)
