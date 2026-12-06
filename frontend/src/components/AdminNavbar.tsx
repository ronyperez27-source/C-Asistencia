import { useCallback, useEffect, useRef, useState } from 'react';
import './AdminNavbar.css';

interface AlertaItem {
  id: number;
  mensaje: string;
  estado: 'Pendiente' | 'Ingreso registrado' | string;
  creado_en: string | null;
  actualizado_en: string | null;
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
  Kiosco: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  ),
  Salir: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
};

export function AdminNavbar() {
  const rutaActual = window.location.pathname;
  const API_URL = `http://${window.location.hostname}:8000`;

  const [alertas, setAlertas] = useState<AlertaItem[]>([]);
  const [pendientes, setPendientes] = useState(0);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [vistasIds, setVistasIds] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('alertas_vistas_ids') || '[]');
    } catch {
      return [];
    }
  });

  const contenedorRef = useRef<HTMLDivElement | null>(null);

  const marcarAlertasComoVistas = useCallback((lista: AlertaItem[]) => {
    if (lista.length === 0) return;
    setVistasIds((prev) => {
      const actualizadas = Array.from(new Set([...prev, ...lista.map((a) => a.id)]));
      localStorage.setItem('alertas_vistas_ids', JSON.stringify(actualizadas));
      return actualizadas;
    });
  }, []);

  const cargarAlertas = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/alertas/?solo_hoy=true`);
      if (!res.ok) return;
      const data = await res.json();
      const items: AlertaItem[] = data.items || [];
      setAlertas(items);
      setPendientes(data.pendientes || 0);
      if (panelAbierto) {
        marcarAlertasComoVistas(items);
      }
    } catch {
      // Silencioso si el backend se está reiniciando
    }
  }, [API_URL, panelAbierto, marcarAlertasComoVistas]);

  useEffect(() => {
    cargarAlertas();
    const intervalo = setInterval(cargarAlertas, 30000);
    return () => clearInterval(intervalo);
  }, [cargarAlertas]);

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

  const noVistas = alertas.filter(
    (a) => a.estado === 'Pendiente' && !vistasIds.includes(a.id)
  ).length;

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
            className={`alertas-bell-btn ${noVistas > 0 ? 'con-pendientes' : ''}`}
            onClick={() => {
              const siguienteEstado = !panelAbierto;
              setPanelAbierto(siguienteEstado);
              if (siguienteEstado) {
                marcarAlertasComoVistas(alertas);
                cargarAlertas();
              }
            }}
            title="Alertas de posible ausencia"
          >
            <IconosNav.Campana />
            {noVistas > 0 && <span className="alertas-badge">{noVistas}</span>}
          </button>

          {panelAbierto && (
            <div className="alertas-dropdown">
              <div className="alertas-dropdown-header">
                <strong>Alertas de Posible Ausencia (Hoy)</strong>
                <span className="alertas-count-pill">{pendientes} pendientes</span>
              </div>

              {alertas.length === 0 ? (
                <div className="alertas-empty">
                  Sin alertas registradas en la jornada de hoy.
                </div>
              ) : (
                <ul className="alertas-list">
                  {alertas.map((alerta) => {
                    const esPendiente = alerta.estado === 'Pendiente';
                    return (
                      <li
                        key={alerta.id}
                        className={`alerta-item ${esPendiente ? 'pendiente' : 'resuelta'}`}
                      >
                        <div className="alerta-item-top">
                          <span className={`alerta-estado-tag ${esPendiente ? 'tag-warn' : 'tag-ok'}`}>
                            {alerta.estado}
                          </span>
                          <span className="alerta-hora">
                            {esPendiente
                              ? `Detectada ${alerta.creado_en}`
                              : `Ingresó ${alerta.actualizado_en || alerta.creado_en}`}
                          </span>
                        </div>
                        <p className="alerta-mensaje">{alerta.mensaje}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <a href="/marcaje" className="unified-btn-kiosco">
          <IconosNav.Kiosco />
          <span>Ir a Kiosco</span>
        </a>
        <button type="button" onClick={cerrarSesion} className="unified-btn-salir">
          <IconosNav.Salir />
          <span>Cerrar Sesión</span>
        </button>
      </div>
    </header>
  );
}