import { useEffect, useState } from 'react';
<<<<<<< HEAD
import './AdminTurnosPage.css';
=======
import { Clock, CheckCircle2, Save, AlertCircle } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import { API_BASE_URL } from '../config/api';
>>>>>>> origin/main

interface TurnoConfig {
  id?: number;
  nombre: string;
  hora_inicio: string;
  hora_fin: string;
  tolerancia_minutos: number;
}

const TURNOS_INICIALES: TurnoConfig[] = [
  { id: 1, nombre: 'Turno Mañana', hora_inicio: '07:00', hora_fin: '14:00', tolerancia_minutos: 5 },
  { id: 2, nombre: 'Turno Tarde', hora_inicio: '14:00', hora_fin: '22:00', tolerancia_minutos: 5 },
  { id: 3, nombre: 'Turno Noche', hora_inicio: '22:00', hora_fin: '06:00', tolerancia_minutos: 5 },
];

const IconosAdmin = {
  SolManana: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 18a5 5 0 0 0-10 0" />
      <line x1="12" y1="2" x2="12" y2="9" />
      <line x1="4.22" y1="10.22" x2="5.64" y2="11.64" />
      <line x1="1" y1="18" x2="3" y2="18" />
      <line x1="21" y1="18" x2="23" y2="18" />
      <line x1="18.36" y1="11.64" x2="19.78" y2="10.22" />
      <line x1="23" y1="22" x2="1" y2="22" />
      <polyline points="8 6 12 2 16 6" />
    </svg>
  ),
  SolTarde: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  ),
  LunaNoche: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  ),
  Cronometro: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2 2" />
      <path d="M5 3 2 6" />
      <path d="m22 6-3-3" />
      <line x1="10" y1="2" x2="14" y2="2" />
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
  Guardar: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  ),
  Check: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
};

function calcularLimite(horaInicio: string, toleranciaMin: number): string {
  if (!horaInicio || !horaInicio.includes(':')) return '--:--';
  const [hStr, mStr] = horaInicio.split(':');
  const totalMinutos = Number(hStr) * 60 + Number(mStr) + (Number(toleranciaMin) || 0);
  const horasFinal = Math.floor((totalMinutos % 1440) / 60);
  const minutosFinal = totalMinutos % 60;
  return `${String(horasFinal).padStart(2, '0')}:${String(minutosFinal).padStart(2, '0')}`;
}

export default function AdminTurnosPage() {
<<<<<<< HEAD
  const [turnos, setTurnos] = useState<TurnoConfig[]>(TURNOS_INICIALES);
  const [guardandoIndex, setGuardandoIndex] = useState<number | null>(null);
  const [alerta, setAlerta] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const API_URL = `http://${window.location.hostname}:8000`;
=======
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [mensaje, setMensaje] = useState<string>('');
  const [cargando, setCargando] = useState<boolean>(true);
  const [guardandoId, setGuardandoId] = useState<number | null>(null);

  const cargarTurnos = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/turnos/`);
      if (res.ok) {
        const data = await res.json();
        setTurnos(data);
      }
    } catch (err) {
      console.error('Error al cargar turnos:', err);
    } finally {
      setCargando(false);
    }
  };
>>>>>>> origin/main

  useEffect(() => {
    const cargarTurnos = async () => {
      try {
        const res = await fetch(`${API_URL}/turnos/`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            const normalizados = data.map((t: any) => ({
              id: t.id,
              nombre: t.nombre,
              hora_inicio: String(t.hora_inicio).slice(0, 5),
              hora_fin: String(t.hora_fin).slice(0, 5),
              tolerancia_minutos: Number(t.tolerancia_minutos ?? 5),
            }));
            setTurnos(normalizados);
          }
        }
      } catch {
        // Mantiene valores por defecto si el servidor aún está iniciando
      }
    };
    cargarTurnos();
  }, [API_URL]);

  const actualizarCampo = (index: number, campo: keyof TurnoConfig, valor: string | number) => {
    setTurnos((prev) =>
      prev.map((turno, i) => (i === index ? { ...turno, [campo]: valor } : turno))
    );
  };

<<<<<<< HEAD
  const guardarTurno = async (index: number) => {
    const turno = turnos[index];
    setGuardandoIndex(index);
    setAlerta(null);

    try {
      const url = turno.id ? `${API_URL}/turnos/${turno.id}` : `${API_URL}/turnos/`;
      const method = turno.id ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: turno.nombre,
          hora_inicio: turno.hora_inicio,
          hora_fin: turno.hora_fin,
          tolerancia_minutos: Number(turno.tolerancia_minutos),
        }),
      });

      if (res.ok) {
        setAlerta({
          tipo: 'ok',
          texto: `Configuración de ${turno.nombre} guardada correctamente (Límite: ${calcularLimite(
            turno.hora_inicio,
            turno.tolerancia_minutos
          )}).`,
        });
      } else {
        const err = await res.json().catch(() => ({}));
        setAlerta({
          tipo: 'error',
          texto: err.detail || `No se pudo actualizar ${turno.nombre}.`,
        });
      }
    } catch {
      setAlerta({
        tipo: 'error',
        texto: 'Error de conexión con el servidor al guardar el turno.',
      });
    } finally {
      setGuardandoIndex(null);
    }
  };

  const cerrarSesion = () => {
    localStorage.removeItem('token');
    window.location.href = '/';
  };

  const renderIconoTurno = (nombre: string, index: number) => {
    const lower = nombre.toLowerCase();
    if (lower.includes('mañana') || index === 0) return <IconosAdmin.SolManana />;
    if (lower.includes('tarde') || index === 1) return <IconosAdmin.SolTarde />;
    return <IconosAdmin.LunaNoche />;
  };

  return (
    <div className="admin-page">
      {/* BARRA SUPERIOR CORPORATIVA */}
      <header className="admin-topbar">
        <div className="admin-brand">
          <img
            src="/logo-huamanguino.png"
            alt="El Huamanguino"
            className="admin-logo"
          />
          <div className="admin-brand-divider" />
          <div>
            <span className="admin-eyebrow">EESS • PANEL DE ADMINISTRACIÓN</span>
            <h1>Configuración de Turnos y Tolerancia de Puntualidad</h1>
          </div>
        </div>

        <div className="admin-actions">
          <a href="/marcaje" className="btn-top-kiosco">
            <IconosAdmin.Kiosco />
            <span>Ir a Kiosco</span>
          </a>
          <button type="button" onClick={cerrarSesion} className="btn-top-salir">
            <IconosAdmin.Salir />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="admin-main">
        {alerta && (
          <div className={`admin-alerta ${alerta.tipo === 'ok' ? 'alerta-ok' : 'alerta-error'}`}>
            <IconosAdmin.Check />
            <span>{alerta.texto}</span>
          </div>
        )}

        <div className="turnos-grid">
          {turnos.map((turno, index) => {
            const limiteCalculado = calcularLimite(turno.hora_inicio, turno.tolerancia_minutos);

            return (
              <article key={turno.id ?? turno.nombre} className="turno-card">
                <div className="turno-card-header">
                  <div className="turno-icon-badge">
                    {renderIconoTurno(turno.nombre, index)}
                  </div>
                  <h2>{turno.nombre}</h2>
                </div>

                <hr className="turno-divider" />

                <div className="turno-fields">
                  <div className="turno-field-group">
                    <label>Hora de Inicio</label>
                    <input
                      type="time"
                      value={turno.hora_inicio}
                      onChange={(e) => actualizarCampo(index, 'hora_inicio', e.target.value)}
                    />
                  </div>

                  <div className="turno-field-group">
                    <label>Hora de Fin</label>
                    <input
                      type="time"
                      value={turno.hora_fin}
                      onChange={(e) => actualizarCampo(index, 'hora_fin', e.target.value)}
                    />
                  </div>

                  <div className="turno-field-group">
                    <label>Tolerancia fija (minutos)</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={turno.tolerancia_minutos}
                      onChange={(e) =>
                        actualizarCampo(index, 'tolerancia_minutos', Number(e.target.value))
                      }
                    />
                  </div>
                </div>

                <div className="limite-box">
                  <div className="limite-label">
                    <IconosAdmin.Cronometro />
                    <span>Límite sin penalización:</span>
                  </div>
                  <div className="limite-hora">{limiteCalculado}</div>
                </div>

                <button
                  type="button"
                  className="btn-guardar-turno"
                  disabled={guardandoIndex === index}
                  onClick={() => guardarTurno(index)}
                >
                  <IconosAdmin.Guardar />
                  <span>{guardandoIndex === index ? 'Guardando...' : 'Guardar Cambios'}</span>
                </button>
              </article>
            );
          })}
        </div>
      </main>

      <footer className="admin-footer">
        <span>EL HUAMANGUINO — Estación de Servicios</span>
        <span>Sistema de Gestión de Asistencia y Planillas</span>
      </footer>
    </div>
=======
  const guardarTurno = async (turno: Turno) => {
    setMensaje('');
    setGuardandoId(turno.id);
    try {
      const res = await fetch(`${API_BASE_URL}/turnos/${turno.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hora_inicio: turno.hora_inicio,
          hora_fin: turno.hora_fin,
          tolerancia_minutos: Number(turno.tolerancia_minutos),
        }),
      });

      if (res.ok) {
        const actualizado = await res.json();
        setTurnos((prev) => prev.map((t) => (t.id === turno.id ? actualizado : t)));
        setMensaje(`Turno ${turno.nombre} actualizado. Límite sin penalización: ${actualizado.hora_limite.slice(0, 5)}`);
      }
    } catch (err) {
      console.error('Error al guardar turno:', err);
    } finally {
      setGuardandoId(null);
    }
  };

  return (
    <AdminLayout
      paginaActiva="turnos"
      titulo="Configuración de Turnos Operativos"
      subtitulo="Horarios de guardia y parámetros de tolerancia para el personal de pista y tienda"
    >
      {mensaje && (
        <div
          style={{
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            padding: '0.85rem 1.25rem',
            borderRadius: '10px',
            marginBottom: '1.5rem',
            fontWeight: 600,
            fontSize: '0.9rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <CheckCircle2 size={18} style={{ color: '#059669', flexShrink: 0 }} />
          <span>{mensaje}</span>
        </div>
      )}

      {cargando ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
          <p style={{ fontWeight: 600 }}>Cargando turnos operativos…</p>
        </div>
      ) : turnos.length === 0 ? (
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            padding: '2.5rem',
            textAlign: 'center',
            color: '#64748b',
          }}
        >
          <AlertCircle size={32} style={{ color: '#94a3b8', margin: '0 auto 0.5rem' }} />
          <p style={{ fontWeight: 600 }}>No se encontraron turnos configurados.</p>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '1.5rem',
          }}
        >
          {turnos.map((turno) => (
            <div
              key={turno.id}
              style={{
                backgroundColor: '#ffffff',
                padding: '1.5rem',
                borderRadius: '14px',
                boxShadow: '0 4px 6px -1px rgba(15, 23, 42, 0.05)',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                {/* Cabecera de Tarjeta de Turno */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderBottom: '1px solid #e2e8f0',
                    paddingBottom: '0.75rem',
                    marginBottom: '1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '8px',
                        backgroundColor: '#fff7ed',
                        border: '1px solid #ffedd5',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ea580c',
                      }}
                    >
                      <Clock size={18} />
                    </div>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                      Turno {turno.nombre}
                    </h2>
                  </div>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      color: '#ea580c',
                      backgroundColor: '#fff7ed',
                      padding: '0.2rem 0.55rem',
                      borderRadius: '6px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                    }}
                  >
                    EESS
                  </span>
                </div>

                {/* Hora de Inicio */}
                <div style={{ marginBottom: '1rem' }}>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: '#475569',
                      marginBottom: '0.35rem',
                    }}
                  >
                    Hora de Inicio
                  </label>
                  <input
                    type="time"
                    value={turno.hora_inicio.slice(0, 5)}
                    onChange={(e) => manejarCambio(turno.id, 'hora_inicio', e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      boxSizing: 'border-box',
                      fontSize: '0.95rem',
                      fontFamily: 'ui-monospace, monospace',
                      fontVariantNumeric: 'tabular-nums',
                      color: '#0f172a',
                      backgroundColor: '#ffffff',
                    }}
                  />
                </div>

                {/* Hora de Fin */}
                <div style={{ marginBottom: '1rem' }}>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: '#475569',
                      marginBottom: '0.35rem',
                    }}
                  >
                    Hora de Fin
                  </label>
                  <input
                    type="time"
                    value={turno.hora_fin.slice(0, 5)}
                    onChange={(e) => manejarCambio(turno.id, 'hora_fin', e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      boxSizing: 'border-box',
                      fontSize: '0.95rem',
                      fontFamily: 'ui-monospace, monospace',
                      fontVariantNumeric: 'tabular-nums',
                      color: '#0f172a',
                      backgroundColor: '#ffffff',
                    }}
                  />
                </div>

                {/* Tolerancia en Minutos */}
                <div style={{ marginBottom: '1.1rem' }}>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: '#475569',
                      marginBottom: '0.35rem',
                    }}
                  >
                    Tolerancia Fija (minutos)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={turno.tolerancia_minutos}
                    onChange={(e) => manejarCambio(turno.id, 'tolerancia_minutos', Number(e.target.value))}
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      boxSizing: 'border-box',
                      fontSize: '0.95rem',
                      fontFamily: 'ui-monospace, monospace',
                      fontVariantNumeric: 'tabular-nums',
                      color: '#0f172a',
                      backgroundColor: '#ffffff',
                    }}
                  />
                </div>

                {/* Banner de Tolerancia / Límite */}
                <div
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fef3c7',
                    padding: '0.75rem 0.9rem',
                    borderRadius: '8px',
                    marginBottom: '1.25rem',
                    fontSize: '0.84rem',
                    color: '#92400e',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <Clock size={15} style={{ color: '#d97706', flexShrink: 0 }} />
                  <span>
                    Límite puntual:{' '}
                    <span style={{ fontFamily: 'ui-monospace, monospace', fontVariantNumeric: 'tabular-nums', color: '#78350f' }}>
                      {turno.hora_limite.slice(0, 5)}
                    </span>
                  </span>
                </div>
              </div>

              {/* Botón Guardar Cambios */}
              <button
                onClick={() => guardarTurno(turno)}
                disabled={guardandoId === turno.id}
                style={{
                  width: '100%',
                  backgroundColor: '#ea580c',
                  color: '#ffffff',
                  border: 'none',
                  padding: '0.75rem',
                  borderRadius: '9px',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: guardandoId === turno.id ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)',
                  transition: 'background-color 0.15s',
                  fontFamily: 'inherit',
                }}
              >
                <Save size={16} />
                <span>{guardandoId === turno.id ? 'Guardando…' : 'Guardar Cambios'}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </AdminLayout>
>>>>>>> origin/main
  );
}
