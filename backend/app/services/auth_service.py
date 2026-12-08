from fastapi import HTTPException, status
from app.repositories.usuario_repository import IUsuarioRepository
from app.core.security import SecurityManager
from app.schemas.auth_schema import (
    CambiarPasswordRequest,
    CambiarPasswordResponse,
    LoginRequest,
    TokenResponse,
)

class AuthService:
    def __init__(self, usuario_repo: IUsuarioRepository):
        self.usuario_repo = usuario_repo

    def autenticar_administrador(self, credenciales: LoginRequest) -> TokenResponse:
        if not SecurityManager.verify_captcha(credenciales.captcha_token, credenciales.captcha_answer):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Código CAPTCHA incorrecto o expirado"
            )

        usuario = self.usuario_repo.get_by_username(credenciales.username)
        
        if not usuario or not SecurityManager.verify_password(credenciales.password, usuario.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Usuario o contraseña incorrectos"
            )

        if usuario.rol != "ADMIN":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Acceso restringido únicamente a la Administradora"
            )

        token = SecurityManager.create_access_token(
            data={"sub": usuario.username, "rol": usuario.rol}
        )
        return TokenResponse(access_token=token, rol=usuario.rol)

    def cambiar_password(
        self,
        username: str,
        datos: CambiarPasswordRequest,
    ) -> CambiarPasswordResponse:
        usuario = self.usuario_repo.get_by_username(username)
        if not usuario:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Usuario administrador no encontrado",
            )

        if not SecurityManager.verify_password(datos.password_actual, usuario.password_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="La contraseña actual es incorrecta",
            )

        nuevo_username_limpio: str | None = None
        if datos.nuevo_username is not None:
            candidato = datos.nuevo_username.strip()
            if len(candidato) < 3 or " " in candidato:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="El usuario debe tener al menos 3 caracteres y no contener espacios",
                )
            if candidato != usuario.username:
                if self.usuario_repo.username_en_uso(candidato, usuario.id):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Ese nombre de usuario ya está en uso",
                    )
                nuevo_username_limpio = candidato

        nuevo_hash = (
            SecurityManager.hash_password(datos.password_nueva)
            if datos.password_nueva
            else None
        )

        if nuevo_username_limpio is None and nuevo_hash is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Debes indicar un nuevo usuario o una nueva contraseña",
            )

        actualizado = self.usuario_repo.update_credentials(
            usuario,
            nuevo_username=nuevo_username_limpio,
            nuevo_hash=nuevo_hash,
        )
        token = SecurityManager.create_access_token(
            data={"sub": actualizado.username, "rol": actualizado.rol}
        )

        if nuevo_username_limpio and nuevo_hash:
            mensaje = "Usuario y contraseña actualizados correctamente"
        elif nuevo_username_limpio:
            mensaje = "Nombre de usuario actualizado correctamente"
        else:
            mensaje = "Contraseña actualizada correctamente"

        return CambiarPasswordResponse(
            mensaje=mensaje,
            username=actualizado.username,
            access_token=token,
        )