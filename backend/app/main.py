from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.database import engine, Base
from app.models.empleado import EmpleadoModel
from app.models.asistencia import AsistenciaModel  # <-- Importar antes de create_all
from app.models.turno import Turno
from app.api.empleados import router as empleados_router
from app.api.asistencia import router as asistencia_router  # <-- Nuevo router
from app.api.turnos import router as turnos_router
from app.api import auth_router
from app.api.planilla import router as planilla_router


Base.metadata.create_all(bind=engine)

app = FastAPI(title="Sistema de Asistencia - El Huamanguino")

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=".*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router, prefix="/api/v1")
app.include_router(empleados_router)
app.include_router(asistencia_router, prefix="/api/v1")
app.include_router(turnos_router)
app.include_router(planilla_router, prefix="/api/v1")

@app.get("/")
def inicio():
    return {"mensaje": "API conectada a SQL Server correctamente"}


@app.get("/health")
def health():
    return {"status": "ok"}