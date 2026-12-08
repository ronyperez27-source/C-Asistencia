from contextlib import asynccontextmanager

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth_router
from app.api.alertas import router as alertas_router
from app.api.asistencia import router as asistencia_router
from app.api.configuracion import router as configuracion_router
from app.api.empleados import router as empleados_router
from app.api.planilla import router as planilla_router
from app.api.turnos import router as turnos_router
from app.core.database import Base, engine
from app.core.seed import ejecutar_seed_inicial
from app.models.alerta_ausencia import AlertaAusenciaModel
from app.models.asistencia import AsistenciaModel
from app.models.configuracion_descuento import ConfiguracionDescuento
from app.models.empleado import EmpleadoModel
from app.models.turno import Turno
from app.models.usuario import Usuario
from app.services.alerta_service import tarea_programada_ausencias


Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):
    ejecutar_seed_inicial()
    scheduler = BackgroundScheduler()
    scheduler.add_job(
        tarea_programada_ausencias,
        "interval",
        minutes=1,
        id="job_alertas_ausencia",
    )
    scheduler.start()
    try:
        yield
    finally:
        scheduler.shutdown(wait=False)


app = FastAPI(
    title="Sistema de Asistencia - El Huamanguino",
    lifespan=lifespan,
)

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
app.include_router(turnos_router, prefix="/api/v1")
app.include_router(planilla_router, prefix="/api/v1")
app.include_router(alertas_router)
app.include_router(configuracion_router)


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/")
def inicio():
    return {"mensaje": "API conectada a SQL Server correctamente"}
