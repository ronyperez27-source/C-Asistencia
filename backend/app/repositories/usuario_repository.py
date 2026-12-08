from abc import ABC, abstractmethod
from typing import Optional
from sqlalchemy.orm import Session
from app.models.usuario import Usuario

class IUsuarioRepository(ABC):
    @abstractmethod
    def get_by_username(self, username: str) -> Optional[Usuario]:
        pass

    @abstractmethod
    def update_password(self, usuario: Usuario, nuevo_hash: str) -> Usuario:
        pass

    def username_en_uso(self, username: str, excluir_id: int) -> bool:
        existente = self.get_by_username(username)
        return existente is not None and existente.id != excluir_id

    def update_credentials(
        self,
        usuario: Usuario,
        nuevo_username: Optional[str] = None,
        nuevo_hash: Optional[str] = None,
    ) -> Usuario:
        if nuevo_username is not None:
            usuario.username = nuevo_username
        if nuevo_hash is not None:
            return self.update_password(usuario, nuevo_hash)
        return usuario


class SQLServerUsuarioRepository(IUsuarioRepository):
    def __init__(self, db: Session):
        self.db = db

    def get_by_username(self, username: str) -> Optional[Usuario]:
        return self.db.query(Usuario).filter(
            Usuario.username == username,
            Usuario.activo == True
        ).first()

    def username_en_uso(self, username: str, excluir_id: int) -> bool:
        return (
            self.db.query(Usuario)
            .filter(Usuario.username == username, Usuario.id != excluir_id)
            .first()
            is not None
        )

    def update_password(self, usuario: Usuario, nuevo_hash: str) -> Usuario:
        usuario.password_hash = nuevo_hash
        self.db.commit()
        self.db.refresh(usuario)
        return usuario

    def update_credentials(
        self,
        usuario: Usuario,
        nuevo_username: Optional[str] = None,
        nuevo_hash: Optional[str] = None,
    ) -> Usuario:
        if nuevo_username is not None:
            usuario.username = nuevo_username
        if nuevo_hash is not None:
            usuario.password_hash = nuevo_hash
        self.db.commit()
        self.db.refresh(usuario)
        return usuario