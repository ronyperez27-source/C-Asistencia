import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Inbox,
  LoaderCircle,
  RefreshCw,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import { API_BASE_URL } from '../config/api';
import './AdminAsistenciasPage.css';

interface AsistenciaAdmin {
  id: number;
  empleado_id: number;
  dni: string;
  nombres: string;
  cargo: string;
  fecha_hora: string;
  tipo_evento: string;
  estado: string;
  estado_efectivo: string;
  minutos_tardanza: number;
  monto_descuento: number;
  justificado: boolean;
  justificado_por_id: number | null;
  justificado_por: string | null;
  fecha_justificacion: string | null;
  motivo_justificacion: string | null;
}

interface EmpleadoOption {
  id: number;
  dni: string;
  nombres: string;
  cargo: string;
  activo: boolean;
}

const ESTADOS_JUSTIFICABLES = new Set(['Tardanza', 'Falta']);

const formatoMoneda = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatoEntero = new Intl.NumberFormat('es-PE');

function cabecerasAutenticadas(): HeadersInit {
  const token =
    localStorage.getItem('token_admin') || localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function fechaHoyLima(): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}

function interpretarFechaLima(valor: string | null): Date | null {
  if (!valor) return null;
  const tieneZona = /(?:Z|[+-]\d{2}:?\d{2})$/.test(valor);
  const fecha = new Date(tieneZona ? valor : `${valor}-05:00`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function formatearFechaHora(valor: string | null): string {
  const fecha = interpretarFechaLima(valor);
  if (!fecha) return '—';
  return fecha.toLocaleString('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatearSoles(monto: number): string {
  return `S/ ${formatoMoneda.format(Number.isFinite(monto) ? monto : 0)}`;
}

function esEstadoJustificable(estado: string): boolean {
  return ESTADOS_JUSTIFICABLES.has(estado);
}

async function leerDetalleError(respuesta: Response): Promise<string> {
  try {
    const cuerpo = await respuesta.json();
    if (typeof cuerpo?.detail === 'string') return cuerpo.detail;
  } catch {
    /* El backend no devolvió JSON. */
  }
  return '';
}

function claseEstado(registro: AsistenciaAdmin): string {
  if (registro.justificado) return 'asistencia-badge asistencia-badge--justificado';
  if (registro.estado === 'Tardanza') return 'asistencia-badge asistencia-badge--tardanza';
  if (registro.estado === 'Falta') return 'asistencia-badge asistencia-badge--falta';
  if (registro.estado === 'Completado') return 'asistencia-badge asistencia-badge--completado';
  return 'asistencia-badge asistencia-badge--atiempo';
}

export default function AdminAsistenciasPage() {
  const [fecha, setFecha] = useState<string>(fechaHoyLima);
  const [empleadoId, setEmpleadoId] = useState<string>('');

  const [registros, setRegistros] = useState<AsistenciaAdmin[]>([]);
  const [empleados, setEmpleados] = useState<EmpleadoOption[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actualizadoEn, setActualizadoEn] = useState<Date | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const [seleccionado, setSeleccionado] = useState<AsistenciaAdmin | null>(null);
  const [motivo, setMotivo] = useState<string>('');
  const [justificando, setJustificando] = useState<boolean>(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const solicitudRef = useRef(0);

  const cargarEmpleados = useCallback(async () => {
    try {
      const respuesta = await fetch(`${API_BASE_URL}/empleados/`, {
        headers: cabecerasAutenticadas(),
      });
      if (!respuesta.ok) return;
      const data: EmpleadoOption[] = await respuesta.json();
      setEmpleados(Array.isArray(data) ? data : []);
    } catch {
      /* El selector de empleados es opcional; el listado principal sigue funcionando. */
    }
  }, []);

  const cargarAsistencias = useCallback(async () => {
    const idSolicitud = ++solicitudRef.current;
    setCargando(true);
    setError(null);

    const params = new URLSearchParams();
    if (fecha) params.set('fecha', fecha);
    if (empleadoId) params.set('empleado_id', empleadoId);

    try {
      const respuesta = await fetch(
        `${API_BASE_URL}/asistencia/?${params.toString()}`,
        { headers: cabecerasAutenticadas() }
      );

      if (!respuesta.ok) {
        const detalle = await leerDetalleError(respuesta);
        if (respuesta.status === 401 || respuesta.status === 403) {
          throw new Error(
            'No autorizado. Inicia sesión nuevamente para consultar las asistencias.'
          );
        }
        throw new Error(
          detalle ||
            `No se pudo obtener el listado de asistencias (HTTP ${respuesta.status}).`
        );
      }

      const data: AsistenciaAdmin[] = await respuesta.json();
      if (idSolicitud !== solicitudRef.current) return;

      setRegistros(Array.isArray(data) ? data : []);
      setActualizadoEn(new Date());
    } catch (err) {
      if (idSolicitud !== solicitudRef.current) return;
      setRegistros([]);
      setError(
        err instanceof Error
          ? err.message
          : 'Error de red al consultar las asistencias. Verifica la conexión con el servidor.'
      );
    } finally {
      if (idSolicitud === solicitudRef.current) setCargando(false);
    }
  }, [fecha, empleadoId]);

  useEffect(() => {
    void cargarEmpleados();
  }, [cargarEmpleados]);

  useEffect(() => {
    void cargarAsistencias();
  }, [cargarAsistencias]);

  const cerrarModal = useCallback(() => {
    if (justificando) return;
    setSeleccionado(null);
    setMotivo('');
    setErrorModal(null);
  }, [justificando]);

  useEffect(() => {
    if (!seleccionado) return;

    const alPresionarEscape = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') cerrarModal();
    };
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', alPresionarEscape);

    return () => {
      document.body.style.overflow = overflowAnterior;
      window.removeEventListener('keydown', alPresionarEscape);
    };
  }, [seleccionado, cerrarModal]);

  const abrirModal = (registro: AsistenciaAdmin) => {
    if (registro.justificado || !esEstadoJustificable(registro.estado)) return;
    setSeleccionado(registro);
    setMotivo('');
    setErrorModal(null);
    setMensajeExito(null);
  };

  const confirmarJustificacion = async () => {
    if (!seleccionado) return;

    const motivoLimpio = motivo.trim();
    if (motivoLimpio.length < 5) {
      setErrorModal('El motivo debe tener al menos 5 caracteres.');
      return;
    }

    setJustificando(true);
    setErrorModal(null);

    try {
      const respuesta = await fetch(
        `${API_BASE_URL}/asistencia/${seleccionado.id}/justificar`,
        {
          method: 'PATCH',
          headers: {
            ...cabecerasAutenticadas(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ motivo_justificacion: motivoLimpio }),
        }
      );

      if (!respuesta.ok) {
        const detalle = await leerDetalleError(respuesta);
        if (respuesta.status === 409) {
          throw new Error(detalle || 'El registro ya se encuentra justificado.');
        }
        if (respuesta.status === 400) {
          throw new Error(
            detalle ||
              'Solo se pueden justificar registros con estado Tardanza o Falta.'
          );
        }
        if (respuesta.status === 401 || respuesta.status === 403) {
          throw new Error('No autorizado. Inicia sesión nuevamente como administrador.');
        }
        throw new Error(
          detalle || `No se pudo justificar la asistencia (HTTP ${respuesta.status}).`
        );
      }

      const actualizado: AsistenciaAdmin = await respuesta.json();
      setRegistros((previos) =>
        previos.map((item) => (item.id === actualizado.id ? actualizado : item))
      );
      setMensajeExito(
        `Asistencia de ${actualizado.nombres} justificada correctamente.`
      );
      setSeleccionado(null);
      setMotivo('');
    } catch (err) {
      setErrorModal(
        err instanceof Error
          ? err.message
          : 'Error de red al justificar la asistencia. Intenta nuevamente.'
      );
    } finally {
      setJustificando(false);
    }
  };

  const totales = useMemo(() => {
    let tardanzas = 0;
    let descuento = 0;
    let justificadas = 0;

    for (const registro of registros) {
      if (esEstadoJustificable(registro.estado)) tardanzas += 1;
      if (registro.justificado) justificadas += 1;
      if (Number.isFinite(registro.monto_descuento)) {
        descuento += registro.monto_descuento;
      }
    }

    return {
      registros: registros.length,
      tardanzas,
      descuento,
      justificadas,
    };
  }, [registros]);

  const horaActualizacion = actualizadoEn?.toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <AdminLayout
      paginaActiva="asistencias"
      titulo="Justificación de Asistencias"
      subtitulo="Revisa las marcaciones del personal y justifica tardanzas o faltas con su respectiva observación"
    >
      <div className="asistencias-page">
        <section className="asistencias-filtros" aria-label="Filtros de asistencias">
          <div className="asistencias-filtros__barra">
            <div className="asistencias-filtros__campo">
              <label className="asistencias-filtros__label" htmlFor="asistencias-fecha">
                Fecha
              </label>
              <div className="asistencias-input-wrap">
                <CalendarDays size={16} aria-hidden="true" />
                <input
                  id="asistencias-fecha"
                  type="date"
                  value={fecha}
                  onChange={(evento: ChangeEvent<HTMLInputElement>) =>
                    setFecha(evento.target.value)
                  }
                />
              </div>
            </div>

            <div className="asistencias-filtros__campo asistencias-filtros__campo--empleado">
              <label className="asistencias-filtros__label" htmlFor="asistencias-empleado">
                Empleado
              </label>
              <div className="asistencias-select-wrap">
                <Users size={16} aria-hidden="true" />
                <select
                  id="asistencias-empleado"
                  value={empleadoId}
                  onChange={(evento: ChangeEvent<HTMLSelectElement>) =>
                    setEmpleadoId(evento.target.value)
                  }
                >
                  <option value="">Todos los empleados</option>
                  {empleados.map((empleado) => (
                    <option key={empleado.id} value={empleado.id}>
                      {empleado.nombres} · {empleado.dni}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              className="asistencias-btn asistencias-btn--primary"
              onClick={() => void cargarAsistencias()}
              disabled={cargando}
            >
              <RefreshCw
                size={16}
                className={cargando ? 'asistencias-spin' : undefined}
                aria-hidden="true"
              />
              <span>{cargando ? 'Consultando…' : 'Actualizar'}</span>
            </button>
          </div>

          <div className="asistencias-filtros__meta">
            <span>
              Mostrando registros de <strong>{fecha || 'todos los días'}</strong>
              {empleadoId ? ' para el empleado seleccionado' : ''}.
            </span>
            {horaActualizacion && !cargando && (
              <span className="asistencias-filtros__stamp">
                Actualizado a las {horaActualizacion}
              </span>
            )}
          </div>
        </section>

        {mensajeExito && (
          <div className="asistencias-aviso asistencias-aviso--ok" role="status">
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{mensajeExito}</span>
            <button
              type="button"
              className="asistencias-aviso__cerrar"
              onClick={() => setMensajeExito(null)}
              aria-label="Cerrar aviso"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <section className="asistencias-resumen" aria-label="Resumen de asistencias">
          <article className="asistencias-card">
            <div className="asistencias-card__icon asistencias-card__icon--azul" aria-hidden="true">
              <Users size={18} />
            </div>
            <div>
              <span className="asistencias-card__label">Registros</span>
              <strong className="asistencias-card__value">
                {formatoEntero.format(totales.registros)}
              </strong>
            </div>
          </article>

          <article className="asistencias-card">
            <div className="asistencias-card__icon asistencias-card__icon--ambar" aria-hidden="true">
              <Clock size={18} />
            </div>
            <div>
              <span className="asistencias-card__label">Tardanzas / faltas</span>
              <strong className="asistencias-card__value">
                {formatoEntero.format(totales.tardanzas)}
              </strong>
            </div>
          </article>

          <article className="asistencias-card">
            <div className="asistencias-card__icon asistencias-card__icon--verde" aria-hidden="true">
              <CheckCircle2 size={18} />
            </div>
            <div>
              <span className="asistencias-card__label">Justificadas</span>
              <strong className="asistencias-card__value">
                {formatoEntero.format(totales.justificadas)}
              </strong>
            </div>
          </article>

          <article className="asistencias-card">
            <div className="asistencias-card__icon asistencias-card__icon--rojo" aria-hidden="true">
              <Wallet size={18} />
            </div>
            <div>
              <span className="asistencias-card__label">Descuento vigente</span>
              <strong className="asistencias-card__value">
                {formatearSoles(totales.descuento)}
              </strong>
            </div>
          </article>
        </section>

        <section className="asistencias-tabla" aria-label="Listado de asistencias">
          <header className="asistencias-tabla__header">
            <div className="asistencias-tabla__header-main">
              <div className="asistencias-tabla__icon" aria-hidden="true">
                <Clock size={18} />
              </div>
              <div>
                <h2 className="asistencias-tabla__title">Marcaciones del periodo</h2>
                <p className="asistencias-tabla__subtitle">
                  {formatoEntero.format(totales.registros)}{' '}
                  {totales.registros === 1 ? 'registro' : 'registros'} encontrados
                </p>
              </div>
            </div>
            {horaActualizacion && !cargando && (
              <span className="asistencias-tabla__stamp">
                Actualizado {horaActualizacion}
              </span>
            )}
          </header>

          {error ? (
            <div className="asistencias-estado asistencias-estado--error" role="alert">
              <div className="asistencias-estado__icon" aria-hidden="true">
                <AlertCircle size={28} />
              </div>
              <p>No se pudo cargar el listado</p>
              <span>{error}</span>
              <button
                type="button"
                className="asistencias-btn asistencias-btn--outline"
                onClick={() => void cargarAsistencias()}
              >
                <RefreshCw size={15} />
                <span>Reintentar</span>
              </button>
            </div>
          ) : cargando && registros.length === 0 ? (
            <div className="asistencias-estado" role="status" aria-live="polite">
              <LoaderCircle size={30} className="asistencias-spin" aria-hidden="true" />
              <p>Consultando asistencias…</p>
              <span>Estamos cargando las marcaciones del periodo seleccionado.</span>
            </div>
          ) : registros.length === 0 ? (
            <div className="asistencias-estado">
              <div className="asistencias-estado__icon" aria-hidden="true">
                <Inbox size={28} />
              </div>
              <p>No hay asistencias para los filtros seleccionados</p>
              <span>Prueba con otra fecha o selecciona todos los empleados.</span>
            </div>
          ) : (
            <div
              className="asistencias-tabla__scroll"
              role="region"
              aria-label="Tabla de asistencias, desplazable horizontalmente"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora</th>
                    <th scope="col">Empleado</th>
                    <th scope="col">Evento</th>
                    <th scope="col">Estado</th>
                    <th scope="col" className="asistencias-tabla__num">
                      Tardanza
                    </th>
                    <th scope="col" className="asistencias-tabla__num">
                      Descuento
                    </th>
                    <th scope="col">Auditoría</th>
                    <th scope="col" className="asistencias-tabla__accion">
                      Acción
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {registros.map((registro, indice) => {
                    const justificable =
                      !registro.justificado && esEstadoJustificable(registro.estado);
                    return (
                      <tr
                        key={registro.id}
                        className={
                          indice % 2 === 0 ? undefined : 'asistencias-tabla__fila--alterna'
                        }
                      >
                        <td>
                          <span className="asistencias-fecha">
                            {formatearFechaHora(registro.fecha_hora)}
                          </span>
                        </td>
                        <td>
                          <div className="asistencias-empleado">
                            <span className="asistencias-avatar" aria-hidden="true">
                              {registro.nombres
                                .trim()
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((parte) => parte.charAt(0).toUpperCase())
                                .join('')}
                            </span>
                            <div>
                              <span className="asistencias-empleado__nombre">
                                {registro.nombres}
                              </span>
                              <span className="asistencias-empleado__meta">
                                {registro.dni} · {registro.cargo}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`asistencias-evento ${
                              registro.tipo_evento === 'ENTRADA'
                                ? 'asistencias-evento--entrada'
                                : 'asistencias-evento--salida'
                            }`}
                          >
                            {registro.tipo_evento}
                          </span>
                        </td>
                        <td>
                          <span className={claseEstado(registro)}>
                            {registro.estado_efectivo}
                          </span>
                          {registro.justificado && (
                            <span className="asistencias-estado-original">
                              Original: {registro.estado}
                            </span>
                          )}
                        </td>
                        <td className="asistencias-tabla__num">
                          <span
                            className={`asistencias-minutos ${
                              registro.minutos_tardanza > 0
                                ? 'asistencias-minutos--alerta'
                                : ''
                            }`}
                          >
                            {formatoEntero.format(registro.minutos_tardanza)}
                            <small> min</small>
                          </span>
                        </td>
                        <td className="asistencias-tabla__num">
                          <span
                            className={`asistencias-monto ${
                              registro.monto_descuento === 0
                                ? 'asistencias-monto--cero'
                                : ''
                            }`}
                          >
                            {formatearSoles(registro.monto_descuento)}
                          </span>
                        </td>
                        <td>
                          {registro.justificado ? (
                            <div className="asistencias-auditoria">
                              <span className="asistencias-auditoria__quien">
                                <CheckCircle2 size={14} aria-hidden="true" />
                                {registro.justificado_por ?? 'Administrador'}
                              </span>
                              <span className="asistencias-auditoria__cuando">
                                {formatearFechaHora(registro.fecha_justificacion)}
                              </span>
                              <span
                                className="asistencias-auditoria__motivo"
                                title={registro.motivo_justificacion ?? undefined}
                              >
                                {registro.motivo_justificacion ?? 'Sin motivo registrado'}
                              </span>
                            </div>
                          ) : (
                            <span className="asistencias-sin-auditoria">Sin justificar</span>
                          )}
                        </td>
                        <td className="asistencias-tabla__accion">
                          {justificable ? (
                            <button
                              type="button"
                              className="asistencias-btn asistencias-btn--justificar"
                              onClick={() => abrirModal(registro)}
                            >
                              <CheckCircle2 size={15} />
                              <span>Marcar como justificado</span>
                            </button>
                          ) : (
                            <span className="asistencias-accion-bloqueada">
                              {registro.justificado ? 'Ya justificado' : 'No aplica'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {seleccionado && (
        <div
          className="asistencias-modal-overlay"
          onMouseDown={(evento) => {
            if (evento.target === evento.currentTarget) cerrarModal();
          }}
        >
          <div
            className="asistencias-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="justificar-titulo"
          >
            <header className="asistencias-modal__header">
              <div>
                <span className="asistencias-modal__eyebrow">Justificación de asistencia</span>
                <h2 id="justificar-titulo" className="asistencias-modal__title">
                  {seleccionado.nombres}
                </h2>
                <p className="asistencias-modal__subtitle">
                  {formatearFechaHora(seleccionado.fecha_hora)} · {seleccionado.estado}
                </p>
              </div>
              <button
                type="button"
                className="asistencias-modal__cerrar"
                onClick={cerrarModal}
                disabled={justificando}
                aria-label="Cerrar modal"
              >
                <X size={18} />
              </button>
            </header>

            <div className="asistencias-modal__body">
              <p className="asistencias-modal__texto">
                Al justificar este registro, el descuento por tardanza se dejará en
                <strong> S/ 0.00</strong> y el cierre mensual de planilla omitirá este
                evento. La acción quedará registrada con tu usuario y la fecha de hoy.
              </p>

              <label className="asistencias-modal__label" htmlFor="motivo-justificacion">
                Motivo u observación
              </label>
              <textarea
                id="motivo-justificacion"
                className="asistencias-modal__textarea"
                value={motivo}
                onChange={(evento: ChangeEvent<HTMLTextAreaElement>) =>
                  setMotivo(evento.target.value)
                }
                rows={4}
                maxLength={255}
                placeholder="Ej. Tráfico por accidente en la vía de acceso al grifo"
                autoFocus
                disabled={justificando}
              />
              <div className="asistencias-modal__contador">
                {motivo.trim().length}/255 · mínimo 5 caracteres
              </div>

              {errorModal && (
                <div className="asistencias-modal__error" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{errorModal}</span>
                </div>
              )}
            </div>

            <footer className="asistencias-modal__footer">
              <button
                type="button"
                className="asistencias-btn asistencias-btn--outline"
                onClick={cerrarModal}
                disabled={justificando}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="asistencias-btn asistencias-btn--primary"
                onClick={() => void confirmarJustificacion()}
                disabled={justificando || motivo.trim().length < 5}
              >
                {justificando ? (
                  <LoaderCircle size={16} className="asistencias-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={16} aria-hidden="true" />
                )}
                <span>{justificando ? 'Guardando…' : 'Confirmar justificación'}</span>
              </button>
            </footer>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
