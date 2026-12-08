import { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../config/api';
import type { AlertaAusencia } from '../hooks/useAlertas';
import './AdminNavbar.css';

interface AdminNavbarProps {
  alertas: AlertaAusencia[];
  pendientes: number;
  noLeidas: number;
  cargando: boolean;
  errorConexion: boolean;
  onMarcarLeida: (id: number) => void;
  onMarcarTodasLeidas: () => void;
  onRecargar: () => void;
}

const IconosNav = {
  Reloj: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  Usuarios: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  Asistencias: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="m9 14 2 2 4-4" />
    </svg>
  ),
  Planilla: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  ),
  Campana: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  ),
  Salir: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
  Llave: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
    </svg>
  ),
  Ojo: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  OjoCerrado: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ),
};

function obtenerUsernameDeToken(): string {
  const token = localStorage.getItem('token_admin') || localStorage.getItem('token');
  if (!token) return '';
  try {
    const payloadBase64 = token.split('.')[1];
    if (!payloadBase64) return '';
    const json = atob(payloadBase64.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(json) as { sub?: unknown };
    return typeof payload.sub === 'string' ? payload.sub : '';
  } catch {
    return '';
  }
}

export function AdminNavbar({
  alertas,
  pendientes,
  noLeidas,
  cargando,
  errorConexion,
  onMarcarLeida,
  onMarcarTodasLeidas,
  onRecargar,
}: AdminNavbarProps) {
  const rutaActual = window.location.pathname;

  const [panelAbierto, setPanelAbierto] = useState(false);
  const [modalClaveAbierto, setModalClaveAbierto] = useState(false);
  const [usernameActual, setUsernameActual] = useState('');
  const [nuevoUsername, setNuevoUsername] = useState('');
  const [passwordActual, setPasswordActual] = useState('');
  const [passwordNueva, setPasswordNueva] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');
  const [mostrarActual, setMostrarActual] = useState(false);
  const [guardandoClave, setGuardandoClave] = useState(false);
  const [errorClave, setErrorClave] = useState<string | null>(null);
  const [exitoClave, setExitoClave] = useState<string | null>(null);
  const contenedorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const manejarClickFuera = (e: MouseEvent) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) {
        setPanelAbierto(false);
      }
    };
    document.addEventListener('mousedown', manejarClickFuera);
    return () => document.removeEventListener('mousedown', manejarClickFuera);
  }, []);

  const cerrarSesion = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('token_admin');
    window.location.href = '/';
  };

  const abrirModalClave = () => {
    const actual = obtenerUsernameDeToken();
    setUsernameActual(actual);
    setNuevoUsername(actual);
    setPasswordActual('');
    setPasswordNueva('');
    setConfirmarPassword('');
    setMostrarActual(false);
    setErrorClave(null);
    setExitoClave(null);
    setModalClaveAbierto(true);
  };

  const cerrarModalClave = () => {
    if (guardandoClave) return;
    setModalClaveAbierto(false);
  };

  const handleCambiarPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorClave(null);
    setExitoClave(null);

    const usernameLimpio = nuevoUsername.trim();
    if (usernameLimpio.length < 3 || /\s/.test(usernameLimpio)) {
      setErrorClave('El usuario debe tener al menos 3 caracteres y sin espacios.');
      return;
    }

    const cambiaUsername = usernameLimpio !== usernameActual;
    const cambiaPassword = passwordNueva.length > 0;

    if (!cambiaUsername && !cambiaPassword) {
      setErrorClave('Modifica el usuario o ingresa una nueva contraseña.');
      return;
    }

    if (!passwordActual) {
      setErrorClave('Ingresa tu contraseña actual para confirmar.');
      return;
    }

    if (cambiaPassword) {
      if (passwordNueva.length < 6) {
        setErrorClave('La nueva contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (passwordNueva !== confirmarPassword) {
        setErrorClave('Las contraseñas nuevas no coinciden.');
        return;
      }
    }

    const token = localStorage.getItem('token_admin') || localStorage.getItem('token');
    if (!token) {
      setErrorClave('Sesión expirada. Vuelve a iniciar sesión.');
      return;
    }

    setGuardandoClave(true);
    try {
      const payload: {
        password_actual: string;
        nuevo_username?: string;
        password_nueva?: string;
      } = {
        password_actual: passwordActual,
      };
      if (cambiaUsername) payload.nuevo_username = usernameLimpio;
      if (cambiaPassword) payload.password_nueva = passwordNueva;

      const res = await fetch(`${API_BASE_URL}/auth/cambiar-password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (typeof data.access_token === 'string' && data.access_token) {
          localStorage.setItem('token', data.access_token);
          localStorage.setItem('token_admin', data.access_token);
        }
        setExitoClave(data.mensaje || 'Credenciales actualizadas correctamente.');
        setTimeout(() => {
          setModalClaveAbierto(false);
          setExitoClave(null);
        }, 1200);
      } else {
        setErrorClave(data.detail || 'No se pudieron actualizar las credenciales.');
      }
    } catch {
      setErrorClave('Error de conexión con el servidor.');
    } finally {
      setGuardandoClave(false);
    }
  };

  const hayPendientesNoLeidas = alertas.some(
    (alerta) => alerta.estado === 'Pendiente' && !alerta.leida,
  );

  return (
    <header className="unified-topbar">
      <div className="unified-brand">
        <img
          src="/logo-huamanguino.png"
          alt="Grifo El Huamanguino"
          className="unified-logo"
        />
        <div className="unified-divider" />
        <div>
          <span className="unified-eyebrow">EESS • PANEL DE ADMINISTRACIÓN</span>
          <strong className="unified-title">Grifo El Huamanguino</strong>
        </div>
      </div>

      <nav className="unified-nav" aria-label="Navegación administrativa">
        <a
          href="/admin/turnos"
          className={`unified-nav-link ${rutaActual === '/admin/turnos' ? 'activo' : ''}`}
        >
          <IconosNav.Reloj />
          <span>Turnos</span>
        </a>
        <a
          href="/admin/empleados"
          className={`unified-nav-link ${rutaActual === '/admin/empleados' ? 'activo' : ''}`}
        >
          <IconosNav.Usuarios />
          <span>Empleados</span>
        </a>
        <a
          href="/admin/asistencias"
          className={`unified-nav-link ${rutaActual === '/admin/asistencias' ? 'activo' : ''}`}
        >
          <IconosNav.Asistencias />
          <span>Asistencias</span>
        </a>
        <a
          href="/admin/planilla"
          className={`unified-nav-link ${rutaActual === '/admin/planilla' ? 'activo' : ''}`}
        >
          <IconosNav.Planilla />
          <span>Planilla</span>
        </a>
      </nav>

      <div className="unified-actions">
        <div className="alertas-wrapper" ref={contenedorRef}>
          <button
            type="button"
            className={`alertas-bell-btn ${hayPendientesNoLeidas ? 'con-pendientes' : ''} ${errorConexion ? 'sin-conexion' : ''}`}
            onClick={() => {
              const siguienteEstado = !panelAbierto;
              setPanelAbierto(siguienteEstado);
              if (siguienteEstado) {
                onRecargar();
              }
            }}
            title={
              errorConexion
                ? 'Reconectando alertas de posible ausencia'
                : 'Alertas de posible ausencia'
            }
            aria-label={`Alertas de posible ausencia${noLeidas > 0 ? `, ${noLeidas} sin leer` : ''}`}
            aria-expanded={panelAbierto}
            aria-haspopup="true"
          >
            <IconosNav.Campana />
            {noLeidas > 0 && <span className="alertas-badge">{noLeidas}</span>}
          </button>

          {panelAbierto && (
            <div className="alertas-dropdown">
              <div className="alertas-dropdown-header">
                <div>
                  <strong>Alertas de Posible Ausencia (Hoy)</strong>
                  {errorConexion && (
                    <span className="alertas-offline">Reconectando con el servidor…</span>
                  )}
                </div>
                <span className="alertas-count-pill">{pendientes} pendientes</span>
              </div>

              <div className="alertas-dropdown-acciones">
                <span>{noLeidas} sin leer</span>
                <button
                  type="button"
                  className="alertas-btn-todas"
                  onClick={onMarcarTodasLeidas}
                  disabled={noLeidas === 0}
                >
                  Marcar todas como leídas
                </button>
              </div>

              {cargando && alertas.length === 0 ? (
                <div className="alertas-empty">Cargando alertas…</div>
              ) : alertas.length === 0 ? (
                <div className="alertas-empty">
                  Sin alertas registradas en la jornada de hoy.
                </div>
              ) : (
                <ul className="alertas-list">
                  {alertas.map((alerta) => {
                    const esPendiente = alerta.estado === 'Pendiente';
                    const esNoLeida = !alerta.leida;
                    return (
                      <li
                        key={alerta.id}
                        className={`alerta-item ${esPendiente ? 'pendiente' : 'resuelta'} ${esNoLeida ? 'no-leida' : 'leida'}`}
                      >
                        <div className="alerta-item-top">
                          <span className="alerta-item-estado">
                            {esNoLeida && (
                              <span
                                className="alerta-no-leida-dot"
                                aria-label="Alerta no leída"
                              />
                            )}
                            <span className={`alerta-estado-tag ${esPendiente ? 'tag-warn' : 'tag-ok'}`}>
                              {alerta.estado}
                            </span>
                          </span>
                          <span className="alerta-hora">
                            {esPendiente
                              ? `Detectada ${alerta.creado_en}`
                              : `Ingresó ${alerta.actualizado_en || alerta.creado_en}`}
                          </span>
                        </div>

                        <div className="alerta-item-datos">
                          <span>
                            <strong>{alerta.empleado_nombre}</strong>
                            {' · '}DNI {alerta.empleado_dni}
                          </span>
                          <span>
                            {alerta.turno_nombre}
                            {' · '}Prog. {alerta.hora_inicio}
                          </span>
                        </div>

                        <p className="alerta-mensaje">{alerta.mensaje}</p>

                        {esNoLeida && (
                          <button
                            type="button"
                            className="alerta-btn-leer"
                            onClick={() => onMarcarLeida(alerta.id)}
                          >
                            Marcar leída
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={abrirModalClave}
          className="unified-btn-clave"
          title="Usuario y clave"
          aria-label="Usuario y clave"
        >
          <IconosNav.Llave />
          <span className="unified-btn-label">Usuario y clave</span>
        </button>
        <button
          type="button"
          onClick={cerrarSesion}
          className="unified-btn-salir"
          title="Cerrar Sesión"
          aria-label="Cerrar Sesión"
        >
          <IconosNav.Salir />
          <span className="unified-btn-label">Cerrar Sesión</span>
        </button>
      </div>

      {modalClaveAbierto && (
        <div
          className="clave-modal-backdrop"
          onClick={cerrarModalClave}
          role="dialog"
          aria-modal="true"
          aria-labelledby="clave-modal-titulo"
        >
          <div className="clave-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="clave-modal-header">
              <div className="clave-modal-icon">
                <IconosNav.Llave />
              </div>
              <div>
                <h2 id="clave-modal-titulo" className="clave-modal-title">
                  Cuenta de administrador
                </h2>
                <p className="clave-modal-subtitle">
                  Actualiza tu usuario o contraseña de acceso al panel.
                </p>
              </div>
            </div>

            <form onSubmit={handleCambiarPassword} className="clave-modal-form" noValidate>
              {errorClave && <div className="clave-modal-alerta clave-modal-alerta--error">{errorClave}</div>}
              {exitoClave && <div className="clave-modal-alerta clave-modal-alerta--exito">{exitoClave}</div>}

              <div className="clave-modal-field">
                <label htmlFor="admin-username">Usuario</label>
                <input
                  id="admin-username"
                  type="text"
                  value={nuevoUsername}
                  onChange={(e) => setNuevoUsername(e.target.value)}
                  placeholder="Nombre de usuario (mínimo 3 caracteres)"
                  autoComplete="username"
                />
              </div>

              <div className="clave-modal-field">
                <label htmlFor="clave-actual">Contraseña actual</label>
                <div className="clave-modal-input-wrap">
                  <input
                    id="clave-actual"
                    type={mostrarActual ? 'text' : 'password'}
                    value={passwordActual}
                    onChange={(e) => setPasswordActual(e.target.value)}
                    placeholder="Ingresa tu contraseña actual"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="clave-modal-eye"
                    onClick={() => setMostrarActual((v) => !v)}
                    aria-label={mostrarActual ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'}
                  >
                    {mostrarActual ? <IconosNav.OjoCerrado /> : <IconosNav.Ojo />}
                  </button>
                </div>
              </div>

              <div className="clave-modal-field">
                <label htmlFor="clave-nueva">Nueva contraseña (opcional, mín. 6 caracteres)</label>
                <input
                  id="clave-nueva"
                  type="password"
                  value={passwordNueva}
                  onChange={(e) => setPasswordNueva(e.target.value)}
                  placeholder="Déjalo vacío si solo cambias el usuario"
                  autoComplete="new-password"
                />
              </div>

              <div className="clave-modal-field">
                <label htmlFor="clave-confirmar">Confirmar nueva contraseña</label>
                <input
                  id="clave-confirmar"
                  type="password"
                  value={confirmarPassword}
                  onChange={(e) => setConfirmarPassword(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  autoComplete="new-password"
                />
              </div>

              <div className="clave-modal-actions">
                <button
                  type="button"
                  className="clave-modal-btn-cancelar"
                  onClick={cerrarModalClave}
                  disabled={guardandoClave}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="clave-modal-btn-guardar"
                  disabled={guardandoClave}
                >
                  {guardandoClave ? 'Guardando…' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
