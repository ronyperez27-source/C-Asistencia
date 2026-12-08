import pytest
from fastapi import HTTPException
from app.services.auth_service import AuthService
from app.repositories.usuario_repository import IUsuarioRepository
from app.models.usuario import Usuario
from app.core.security import SecurityManager
from app.schemas.auth_schema import LoginRequest

class FakeUsuarioRepository(IUsuarioRepository):
    def __init__(self):
        self.usuarios = {
            "admin": Usuario(
                id=1,
                username="admin",
                password_hash=SecurityManager.hash_password("Admin2026!"),
                rol="ADMIN",
                activo=True
            ),
            "operador": Usuario(
                id=2,
                username="operador",
                password_hash=SecurityManager.hash_password("Operador123!"),
                rol="OPERADOR",
                activo=True
            )
        }

    def get_by_username(self, username: str):
        return self.usuarios.get(username)

    def update_password(self, usuario: Usuario, nuevo_hash: str) -> Usuario:
        usuario.password_hash = nuevo_hash
        return usuario

def _crear_captcha_valido():
    reto = SecurityManager.generate_captcha()
    return reto["captcha_token"], reto["pregunta"]

def test_login_admin_exitoso():
    servicio = AuthService(FakeUsuarioRepository())
    token, respuesta = _crear_captcha_valido()
    
    resultado = servicio.autenticar_administrador(
        LoginRequest(
            username="admin",
            password="Admin2026!",
            captcha_token=token,
            captcha_answer=respuesta
        )
    )
    assert resultado.access_token is not None
    assert resultado.rol == "ADMIN"

def test_login_captcha_incorrecto():
    servicio = AuthService(FakeUsuarioRepository())
    token, _ = _crear_captcha_valido()
    
    with pytest.raises(HTTPException) as exc:
        servicio.autenticar_administrador(
            LoginRequest(
                username="admin",
                password="Admin2026!",
                captcha_token=token,
                captcha_answer="ZZZZZ"
            )
        )
    assert exc.value.status_code == 400

def test_login_contrasena_incorrecta():
    servicio = AuthService(FakeUsuarioRepository())
    token, respuesta = _crear_captcha_valido()
    
    with pytest.raises(HTTPException) as exc:
        servicio.autenticar_administrador(
            LoginRequest(
                username="admin",
                password="WrongPassword",
                captcha_token=token,
                captcha_answer=respuesta
            )
        )
    assert exc.value.status_code == 401

def test_login_usuario_sin_rol_admin():
    servicio = AuthService(FakeUsuarioRepository())
    token, respuesta = _crear_captcha_valido()
    
    with pytest.raises(HTTPException) as exc:
        servicio.autenticar_administrador(
            LoginRequest(
                username="operador",
                password="Operador123!",
                captcha_token=token,
                captcha_answer=respuesta
            )
        )
    assert exc.value.status_code == 403


def test_cambiar_password_admin_endpoint_exitoso_y_validaciones():
    from fastapi.testclient import TestClient
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool
    from app.core.database import Base, get_db
    from app.main import app

    engine_test = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine_test)
    Base.metadata.create_all(bind=engine_test)

    db = TestingSession()
    admin = Usuario(
        username="admin_test",
        password_hash=SecurityManager.hash_password("ClaveInicial123"),
        rol="ADMIN",
        activo=True,
    )
    db.add(admin)
    db.commit()

    def override_get_db():
        try:
            yield db
        finally:
            pass

    prev = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)

    try:
        # Sin token -> 401
        r_unauth = client.patch(
            "/api/v1/auth/cambiar-password",
            json={"password_actual": "ClaveInicial123", "password_nueva": "NuevaClave456"},
        )
        assert r_unauth.status_code == 401

        # Token no admin -> 403
        token_operador = SecurityManager.create_access_token({"sub": "op", "rol": "OPERADOR"})
        r_forb = client.patch(
            "/api/v1/auth/cambiar-password",
            headers={"Authorization": f"Bearer {token_operador}"},
            json={"password_actual": "ClaveInicial123", "password_nueva": "NuevaClave456"},
        )
        assert r_forb.status_code == 403

        token_admin = SecurityManager.create_access_token({"sub": "admin_test", "rol": "ADMIN"})
        headers = {"Authorization": f"Bearer {token_admin}"}

        # Contraseña nueva menor a 6 caracteres -> 422
        r_corta = client.patch(
            "/api/v1/auth/cambiar-password",
            headers=headers,
            json={"password_actual": "ClaveInicial123", "password_nueva": "12345"},
        )
        assert r_corta.status_code == 422

        # Contraseña actual incorrecta -> 400
        r_mala = client.patch(
            "/api/v1/auth/cambiar-password",
            headers=headers,
            json={"password_actual": "Incorrecta", "password_nueva": "NuevaClave456"},
        )
        assert r_mala.status_code == 400

        # Cambio exitoso -> 200 y hash actualizado en BD
        r_ok = client.patch(
            "/api/v1/auth/cambiar-password",
            headers=headers,
            json={"password_actual": "ClaveInicial123", "password_nueva": "NuevaClave456"},
        )
        assert r_ok.status_code == 200
        assert r_ok.json()["username"] == "admin_test"
        assert r_ok.json()["access_token"]
        db.refresh(admin)
        assert SecurityManager.verify_password("NuevaClave456", admin.password_hash)

        # Cambio solo de username -> 200, actualiza username y devuelve nuevo JWT
        r_user = client.patch(
            "/api/v1/auth/cambiar-password",
            headers=headers,
            json={"nuevo_username": "admin_nuevo", "password_actual": "NuevaClave456"},
        )
        assert r_user.status_code == 200
        assert r_user.json()["username"] == "admin_nuevo"
        db.refresh(admin)
        assert admin.username == "admin_nuevo"
    finally:
        if prev is None:
            app.dependency_overrides.pop(get_db, None)
        else:
            app.dependency_overrides[get_db] = prev
        db.close()
        Base.metadata.drop_all(bind=engine_test)


def test_asegurar_admin_inicial_idempotente():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool
    from app.core.database import Base
    from app.core.seed import asegurar_admin_inicial

    engine_test = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine_test)
    Base.metadata.create_all(bind=engine_test)
    db = TestingSession()

    try:
        admin1 = asegurar_admin_inicial(db, "admin", "ClaveSegura2026")
        assert admin1.username == "admin"
        assert admin1.rol == "ADMIN"
        assert SecurityManager.verify_password("ClaveSegura2026", admin1.password_hash)

        # Segunda llamada sin actualizar_si_existe no duplica ni pisa clave
        admin2 = asegurar_admin_inicial(db, "admin", "OtraClaveDiferente")
        assert admin2.id == admin1.id
        assert db.query(Usuario).count() == 1
        assert SecurityManager.verify_password("ClaveSegura2026", admin2.password_hash)

        # Con actualizar_si_existe=True actualiza la clave
        admin3 = asegurar_admin_inicial(db, "admin", "ClaveRenovada2026", actualizar_si_existe=True)
        assert admin3.id == admin1.id
        assert SecurityManager.verify_password("ClaveRenovada2026", admin3.password_hash)
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine_test)