import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Briefcase,
  CalendarDays,
  Clock,
  FileSpreadsheet,
  FileText,
  Inbox,
  LoaderCircle,
  RefreshCw,
  Search,
  Table2,
  Timer,
  Users,
  Wallet,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import { API_BASE_URL } from '../config/api';
import './AdminPlanillaPage.css';

// ─── Contrato real de GET /planilla/cierre-mensual ───────────────────────────
// (backend/app/schemas/planilla.py → CierreMensualItemResponse)
interface CierreMensualItem {
  empleado_id: number;
  dni: string;
  nombres: string;
  cargo: string;
  tarifa_hora: number;
  horas_trabajadas: number;
  minutos_tardanza: number;
  pago_bruto: number;
  monto_descuento: number;
  pago_neto: number;
}

type FormatoExportacion = 'excel' | 'pdf';

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const FECHA_ACTUAL = new Date();
const ANIO_ACTUAL = FECHA_ACTUAL.getFullYear();
const MES_ACTUAL = FECHA_ACTUAL.getMonth() + 1;

// Backend acepta anio >= 2020. Se ofrecen los últimos años y el siguiente.
const ANIOS_DISPONIBLES = Array.from(
  { length: ANIO_ACTUAL + 2 - 2020 },
  (_, indice) => ANIO_ACTUAL + 1 - indice
);

const formatoMoneda = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatoEntero = new Intl.NumberFormat('es-PE');

function cabecerasAutenticadas(): HeadersInit {
  const token = localStorage.getItem('token_admin');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function formatearSoles(monto: number): string {
  return `S/ ${formatoMoneda.format(Number.isFinite(monto) ? monto : 0)}`;
}

function formatearHoras(horas: number): string {
  return `${formatoMoneda.format(Number.isFinite(horas) ? horas : 0)} h`;
}

function obtenerIniciales(nombres: string | null): string {
  if (!nombres || !nombres.trim()) return '?';
  return nombres
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toUpperCase())
    .join('');
}

export default function AdminPlanillaPage() {
  const [mes, setMes] = useState<number>(MES_ACTUAL);
  const [anio, setAnio] = useState<number>(ANIO_ACTUAL);
  const [empleadoIdFiltro, setEmpleadoIdFiltro] = useState<number | ''>('');
  const [busqueda, setBusqueda] = useState<string>('');
  const [cargoFiltro, setCargoFiltro] = useState<string>('TODOS');

  const [datos, setDatos] = useState<CierreMensualItem[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actualizadoEn, setActualizadoEn] = useState<Date | null>(null);

  // Indicadores de carga independientes para cada exportación.
  const [exportando, setExportando] = useState<Record<FormatoExportacion, boolean>>({
    excel: false,
    pdf: false,
  });
  const [errorExportacion, setErrorExportacion] = useState<string | null>(null);

  const solicitudRef = useRef(0);

  const cargarCierre = useCallback(async () => {
    const idSolicitud = ++solicitudRef.current;
    setCargando(true);
    setError(null);

    try {
      const respuesta = await fetch(
        `${API_BASE_URL}/planilla/cierre-mensual?anio=${anio}&mes=${mes}`,
        { headers: cabecerasAutenticadas() }
      );

      if (!respuesta.ok) {
        let detalle = '';
        try {
          const cuerpo = await respuesta.json();
          if (typeof cuerpo?.detail === 'string') detalle = cuerpo.detail;
        } catch {
          /* El backend no devolvió JSON; se usa el mensaje genérico. */
        }

        if (respuesta.status === 401 || respuesta.status === 403) {
          throw new Error('No autorizado. Inicia sesión nuevamente para consultar la planilla.');
        }
        throw new Error(
          detalle || `No se pudo obtener el cierre mensual (HTTP ${respuesta.status}).`
        );
      }

      const data: CierreMensualItem[] = await respuesta.json();
      if (idSolicitud !== solicitudRef.current) return;

      const lista = Array.isArray(data) ? data : [];
      setDatos(lista);
      setEmpleadoIdFiltro((actual) =>
        actual !== '' && !lista.some((item) => item.empleado_id === actual) ? '' : actual
      );
      setActualizadoEn(new Date());
    } catch (err) {
      if (idSolicitud !== solicitudRef.current) return;
      setDatos([]);
      setError(
        err instanceof Error
          ? err.message
          : 'Error de red al consultar la planilla. Verifica la conexión con el servidor.'
      );
    } finally {
      if (idSolicitud === solicitudRef.current) setCargando(false);
    }
  }, [anio, mes]);

  // Consulta automática al montar y cada vez que cambia Mes o Año.
  useEffect(() => {
    void cargarCierre();
  }, [cargarCierre]);

  const exportarReporte = useCallback(
    async (
      formato: FormatoExportacion,
      empleadoObjetivo?: { id: number; dni?: string }
    ) => {
      setExportando((previo) => ({ ...previo, [formato]: true }));
      setErrorExportacion(null);

      try {
        const params = new URLSearchParams({
          anio: String(anio),
          mes: String(mes),
        });

        const idSeleccionado = empleadoObjetivo?.id ?? (empleadoIdFiltro !== '' ? empleadoIdFiltro : null);
        if (idSeleccionado !== null) {
          params.set('empleado_id', String(idSeleccionado));
        } else {
          if (cargoFiltro !== 'TODOS') params.set('cargo', cargoFiltro);
          if (busqueda.trim()) params.set('busqueda', busqueda.trim());
        }

        const respuesta = await fetch(
          `${API_BASE_URL}/planilla/exportar/${formato}?${params.toString()}`,
          { headers: cabecerasAutenticadas() }
        );

        if (!respuesta.ok) {
          let detalle = '';
          try {
            const cuerpo = await respuesta.json();
            if (typeof cuerpo?.detail === 'string') detalle = cuerpo.detail;
          } catch {
            /* El backend no devolvió JSON; se usa el mensaje genérico. */
          }

          if (respuesta.status === 401 || respuesta.status === 403) {
            throw new Error(
              'No autorizado. Inicia sesión nuevamente para exportar la planilla.'
            );
          }
          throw new Error(
            detalle ||
              `No se pudo generar el archivo ${formato === 'excel' ? 'Excel' : 'PDF'} (HTTP ${respuesta.status}).`
          );
        }

        const blob = await respuesta.blob();
        const extension = formato === 'excel' ? 'xlsx' : 'pdf';
        const mesFormateado = String(mes).padStart(2, '0');
        const dniSeleccionado =
          empleadoObjetivo?.dni ??
          (idSeleccionado !== null
            ? datos.find((item) => item.empleado_id === idSeleccionado)?.dni
            : undefined);
        const sufijo = dniSeleccionado ? `_${dniSeleccionado}` : '';
        const url = URL.createObjectURL(blob);

        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = `planilla_${anio}_${mesFormateado}${sufijo}.${extension}`;
        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
      } catch (err) {
        setErrorExportacion(
          err instanceof Error
            ? err.message
            : 'Error de red al generar el reporte. Verifica la conexión con el servidor.'
        );
      } finally {
        setExportando((previo) => ({ ...previo, [formato]: false }));
      }
    },
    [anio, mes, empleadoIdFiltro, cargoFiltro, busqueda, datos]
  );

  const cargosDisponibles = useMemo(() => {
    const setCargos = new Set<string>();
    for (const item of datos) {
      if (item.cargo && item.cargo.trim()) {
        setCargos.add(item.cargo.trim());
      }
    }
    return Array.from(setCargos).sort((a, b) => a.localeCompare(b));
  }, [datos]);

  const datosFiltrados = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    return datos.filter((item) => {
      if (empleadoIdFiltro !== '' && item.empleado_id !== empleadoIdFiltro) return false;
      if (cargoFiltro !== 'TODOS' && item.cargo !== cargoFiltro) return false;
      if (termino) {
        const coincideNombre = item.nombres.toLowerCase().includes(termino);
        const coincideDni = item.dni.toLowerCase().includes(termino);
        if (!coincideNombre && !coincideDni) return false;
      }
      return true;
    });
  }, [datos, empleadoIdFiltro, cargoFiltro, busqueda]);

  const totales = useMemo(() => {
    let horas = 0;
    let minutos = 0;
    let bruto = 0;
    let descuento = 0;
    let neto = 0;

    for (const item of datosFiltrados) {
      if (Number.isFinite(item.horas_trabajadas)) horas += item.horas_trabajadas;
      if (Number.isFinite(item.minutos_tardanza)) minutos += item.minutos_tardanza;
      if (Number.isFinite(item.pago_bruto)) bruto += item.pago_bruto;
      if (Number.isFinite(item.monto_descuento)) descuento += item.monto_descuento;
      if (Number.isFinite(item.pago_neto)) neto += item.pago_neto;
    }

    return {
      empleados: datosFiltrados.length,
      horas: Math.round(horas * 100) / 100,
      minutos,
      bruto: Math.round(bruto * 100) / 100,
      descuento: Math.round(descuento * 100) / 100,
      neto: Math.round(neto * 100) / 100,
    };
  }, [datosFiltrados]);

  const trabajadorSeleccionado =
    empleadoIdFiltro !== ''
      ? datos.find((item) => item.empleado_id === empleadoIdFiltro) ?? null
      : null;

  const periodo = `${MESES[mes - 1]} ${anio}`;
  const horaActualizacion = actualizadoEn?.toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <AdminLayout
      paginaActiva="planilla"
      titulo="Cierre Mensual de Planilla"
      subtitulo="Consolidado de horas trabajadas, tardanzas y descuentos por trabajador para el periodo seleccionado"
    >
      <div className="planilla-page">
        <div className="planilla-controles">
          {/* ── Filtros de periodo ── */}
          <section className="planilla-filtros" aria-label="Filtros del cierre mensual">
            <div className="planilla-bloque__encabezado">
              <span className="planilla-bloque__eyebrow">Consultar periodo</span>
              <h2 className="planilla-bloque__titulo">Mes y año del cierre</h2>
            </div>

            <div className="planilla-filtros__barra">
              <div className="planilla-filtros__campo">
                <label className="planilla-filtros__label" htmlFor="planilla-mes">
                  Mes
                </label>
                <div className="planilla-select-wrap">
                  <CalendarDays size={16} aria-hidden="true" />
                  <select
                    id="planilla-mes"
                    value={mes}
                    onChange={(evento) => setMes(Number(evento.target.value))}
                  >
                    {MESES.map((nombre, indice) => (
                      <option key={nombre} value={indice + 1}>
                        {nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="planilla-filtros__campo">
                <label className="planilla-filtros__label" htmlFor="planilla-anio">
                  Año
                </label>
                <div className="planilla-select-wrap">
                  <CalendarDays size={16} aria-hidden="true" />
                  <select
                    id="planilla-anio"
                    value={anio}
                    onChange={(evento) => setAnio(Number(evento.target.value))}
                  >
                    {ANIOS_DISPONIBLES.map((valor) => (
                      <option key={valor} value={valor}>
                        {valor}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="planilla-filtros__campo planilla-filtros__campo--busqueda">
                <label className="planilla-filtros__label" htmlFor="planilla-empleado">
                  Trabajador
                </label>
                <div className="planilla-select-wrap">
                  <Users size={16} aria-hidden="true" />
                  <select
                    id="planilla-empleado"
                    value={empleadoIdFiltro}
                    onChange={(evento) => {
                      const val = evento.target.value;
                      setEmpleadoIdFiltro(val ? Number(val) : '');
                    }}
                  >
                    <option value="">Todos los trabajadores</option>
                    {datos.map((emp) => (
                      <option key={emp.empleado_id} value={emp.empleado_id}>
                        {emp.nombres} ({emp.dni})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="planilla-filtros__campo planilla-filtros__campo--busqueda">
                <label className="planilla-filtros__label" htmlFor="planilla-busqueda">
                  Buscar
                </label>
                <div className="planilla-select-wrap">
                  <Search size={16} aria-hidden="true" />
                  <input
                    id="planilla-busqueda"
                    type="search"
                    value={busqueda}
                    onChange={(evento) => setBusqueda(evento.target.value)}
                    placeholder="Nombre o DNI…"
                  />
                </div>
              </div>

              <div className="planilla-filtros__campo">
                <label className="planilla-filtros__label" htmlFor="planilla-cargo">
                  Cargo
                </label>
                <div className="planilla-select-wrap">
                  <Briefcase size={16} aria-hidden="true" />
                  <select
                    id="planilla-cargo"
                    value={cargoFiltro}
                    onChange={(evento) => setCargoFiltro(evento.target.value)}
                  >
                    <option value="TODOS">Todos los cargos</option>
                    {cargosDisponibles.map((cargo) => (
                      <option key={cargo} value={cargo}>
                        {cargo}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                className="planilla-btn planilla-btn--primary"
                onClick={() => void cargarCierre()}
                disabled={cargando}
              >
                <RefreshCw
                  size={16}
                  className={cargando ? 'planilla-spin' : undefined}
                  aria-hidden="true"
                />
                <span>{cargando ? 'Consultando…' : 'Actualizar'}</span>
              </button>
            </div>

            <div className="planilla-filtros__meta">
              <span>
                Periodo consultado: <strong>{periodo}</strong>
              </span>
              {horaActualizacion && !cargando && (
                <span className="planilla-filtros__stamp">
                  Actualizado a las {horaActualizacion}
                </span>
              )}
            </div>
          </section>

          {/* ── Exportación (separada de la consulta) ── */}
          <section className="planilla-exportar" aria-label="Exportación de reportes">
            <div className="planilla-bloque__encabezado">
              <span className="planilla-bloque__eyebrow">Exportar reporte</span>
              <h2 className="planilla-bloque__titulo">Descargar cierre</h2>
              <p className="planilla-bloque__desc">
                {trabajadorSeleccionado ? (
                  <>
                    Se exportará el reporte individual de{' '}
                    <strong>{trabajadorSeleccionado.nombres}</strong> (DNI{' '}
                    {trabajadorSeleccionado.dni}).
                  </>
                ) : (
                  'Genera el archivo del periodo consultado para todos los trabajadores visibles.'
                )}
              </p>
            </div>

            <div className="planilla-exportar__alcance">
              <label className="planilla-filtros__label" htmlFor="planilla-exportar-alcance">
                Alcance del reporte
              </label>
              <div className="planilla-select-wrap">
                <Users size={16} aria-hidden="true" />
                <select
                  id="planilla-exportar-alcance"
                  value={empleadoIdFiltro}
                  onChange={(evento) => {
                    const val = evento.target.value;
                    setEmpleadoIdFiltro(val ? Number(val) : '');
                  }}
                >
                  <option value="">Todos los trabajadores</option>
                  {datos.map((emp) => (
                    <option key={emp.empleado_id} value={emp.empleado_id}>
                      {emp.nombres} ({emp.dni})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="planilla-exportar__acciones">
              <button
                type="button"
                className="planilla-btn planilla-btn--excel"
                onClick={() => void exportarReporte('excel')}
                disabled={exportando.excel}
                aria-label="Exportar a Excel"
                aria-busy={exportando.excel}
              >
                {exportando.excel ? (
                  <LoaderCircle size={16} className="planilla-spin" aria-hidden="true" />
                ) : (
                  <FileSpreadsheet size={16} aria-hidden="true" />
                )}
                <span className="planilla-btn__label planilla-btn__label--larga">
                  {exportando.excel ? 'Generando…' : 'Exportar a Excel'}
                </span>
                <span
                  className="planilla-btn__label planilla-btn__label--corta"
                  aria-hidden="true"
                >
                  {exportando.excel ? 'Generando…' : 'Excel'}
                </span>
              </button>

              <button
                type="button"
                className="planilla-btn planilla-btn--pdf"
                onClick={() => void exportarReporte('pdf')}
                disabled={exportando.pdf}
                aria-label="Exportar a PDF"
                aria-busy={exportando.pdf}
              >
                {exportando.pdf ? (
                  <LoaderCircle size={16} className="planilla-spin" aria-hidden="true" />
                ) : (
                  <FileText size={16} aria-hidden="true" />
                )}
                <span className="planilla-btn__label planilla-btn__label--larga">
                  {exportando.pdf ? 'Generando…' : 'Exportar a PDF'}
                </span>
                <span
                  className="planilla-btn__label planilla-btn__label--corta"
                  aria-hidden="true"
                >
                  {exportando.pdf ? 'Generando…' : 'PDF'}
                </span>
              </button>
            </div>
          </section>
        </div>

        {errorExportacion && (
          <div className="planilla-export-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{errorExportacion}</span>
            <button
              type="button"
              className="planilla-export-error__cerrar"
              onClick={() => setErrorExportacion(null)}
              aria-label="Cerrar aviso de exportación"
            >
              ×
            </button>
          </div>
        )}

        {/* ── Tarjetas resumen ── */}
        <section className="planilla-resumen" aria-label="Resumen del cierre mensual">
          <article className="planilla-card planilla-card--empleados">
            <div className="planilla-card__head">
              <div className="planilla-card__icon" aria-hidden="true">
                <Users size={18} />
              </div>
              <span className="planilla-card__label">Empleados</span>
            </div>
            <div className="planilla-card__body">
              <strong className="planilla-card__value">
                {formatoEntero.format(totales.empleados)}
              </strong>
              <span className="planilla-card__hint">Incluidos en el reporte del periodo</span>
            </div>
          </article>

          <article className="planilla-card planilla-card--horas">
            <div className="planilla-card__head">
              <div className="planilla-card__icon" aria-hidden="true">
                <Clock size={18} />
              </div>
              <span className="planilla-card__label">Horas trabajadas</span>
            </div>
            <div className="planilla-card__body">
              <strong className="planilla-card__value">{formatearHoras(totales.horas)}</strong>
              <span className="planilla-card__hint">Jornadas completadas en el periodo</span>
            </div>
          </article>

          <article className="planilla-card planilla-card--bruto">
            <div className="planilla-card__head">
              <div className="planilla-card__icon" aria-hidden="true">
                <Banknote size={18} />
              </div>
              <span className="planilla-card__label">Pago bruto</span>
            </div>
            <div className="planilla-card__body">
              <strong className="planilla-card__value">{formatearSoles(totales.bruto)}</strong>
              <span className="planilla-card__hint">Ganancia por horas trabajadas</span>
            </div>
          </article>

          <article className="planilla-card planilla-card--monto">
            <div className="planilla-card__head">
              <div className="planilla-card__icon" aria-hidden="true">
                <Timer size={18} />
              </div>
              <span className="planilla-card__label">Descuento total</span>
            </div>
            <div className="planilla-card__body">
              <strong className="planilla-card__value">{formatearSoles(totales.descuento)}</strong>
              <span className="planilla-card__hint">
                {formatoEntero.format(totales.minutos)} min de tardanza acumulados
              </span>
            </div>
          </article>

          <article className="planilla-card planilla-card--neto">
            <div className="planilla-card__head">
              <div className="planilla-card__icon" aria-hidden="true">
                <Wallet size={18} />
              </div>
              <span className="planilla-card__label">Neto a pagar</span>
            </div>
            <div className="planilla-card__body">
              <strong className="planilla-card__value">{formatearSoles(totales.neto)}</strong>
              <span className="planilla-card__hint">Total filtrado (bruto menos descuentos)</span>
            </div>
          </article>
        </section>

        {/* ── Tabla consolidada ── */}
        <section className="planilla-tabla" aria-label="Tabla consolidada de planilla">
          <header className="planilla-tabla__header">
            <div className="planilla-tabla__header-main">
              <div className="planilla-tabla__icon" aria-hidden="true">
                <Table2 size={18} />
              </div>
              <div>
                <h2 className="planilla-tabla__title">Cierre consolidado</h2>
                <p className="planilla-tabla__subtitle">
                  {periodo} · {formatoEntero.format(totales.empleados)}{' '}
                  {totales.empleados === 1 ? 'trabajador' : 'trabajadores'}
                </p>
              </div>
            </div>
            {horaActualizacion && !cargando && (
              <span className="planilla-tabla__stamp">Actualizado {horaActualizacion}</span>
            )}
          </header>

          {error ? (
            <div className="planilla-estado planilla-estado--error" role="alert">
              <div className="planilla-estado__icon" aria-hidden="true">
                <AlertCircle size={28} />
              </div>
              <p>No se pudo cargar el cierre mensual</p>
              <span>{error}</span>
              <button
                type="button"
                className="planilla-btn planilla-btn--outline"
                onClick={() => void cargarCierre()}
              >
                <RefreshCw size={15} />
                <span>Reintentar</span>
              </button>
            </div>
          ) : cargando && datos.length === 0 ? (
            <div className="planilla-estado" role="status" aria-live="polite">
              <LoaderCircle size={30} className="planilla-spin" aria-hidden="true" />
              <p>Calculando el cierre de {periodo}…</p>
              <span>Estamos consolidando las horas trabajadas y las tardanzas del periodo.</span>
            </div>
          ) : datosFiltrados.length === 0 ? (
            <div className="planilla-estado">
              <div className="planilla-estado__icon" aria-hidden="true">
                <Inbox size={28} />
              </div>
              <p>
                {datos.length === 0
                  ? `No hay trabajadores en el reporte para ${periodo}`
                  : 'Ningún trabajador coincide con los filtros aplicados'}
              </p>
              <span>
                {datos.length === 0
                  ? 'Verifica que existan empleados activos registrados en el sistema para el periodo seleccionado.'
                  : 'Ajusta o limpia la búsqueda por nombre/DNI o el filtro de cargo.'}
              </span>
            </div>
          ) : (
            <div
              className="planilla-tabla__scroll"
              role="region"
              aria-label="Tabla de planilla, desplazable horizontalmente"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">DNI</th>
                    <th scope="col">Empleado</th>
                    <th scope="col">Cargo</th>
                    <th scope="col" className="planilla-tabla__num">
                      Tarifa/h
                    </th>
                    <th scope="col" className="planilla-tabla__num">
                      Horas Trabajadas
                    </th>
                    <th scope="col" className="planilla-tabla__num">
                      Tardanza
                    </th>
                    <th scope="col" className="planilla-tabla__num">
                      Pago Bruto (S/)
                    </th>
                    <th scope="col" className="planilla-tabla__num">
                      Descuento (S/)
                    </th>
                    <th scope="col" className="planilla-tabla__num">
                      Neto a Pagar (S/)
                    </th>
                    <th scope="col" className="planilla-tabla__acciones-col">
                      Reporte
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {datosFiltrados.map((item, indice) => {
                    const sinTardanza = item.minutos_tardanza === 0;
                    const clave = `${item.empleado_id ?? item.dni ?? 'fila'}-${indice}`;

                    return (
                      <tr
                        key={clave}
                        className={
                          indice % 2 === 0 ? undefined : 'planilla-tabla__fila--alterna'
                        }
                      >
                        <td>
                          <code className="planilla-dni">{item.dni || '—'}</code>
                        </td>
                        <td>
                          <div className="planilla-empleado">
                            <span className="planilla-avatar" aria-hidden="true">
                              {obtenerIniciales(item.nombres)}
                            </span>
                            <div>
                              <span className="planilla-empleado__nombre">
                                {item.nombres || 'Sin nombre'}
                              </span>
                              {item.empleado_id != null && (
                                <span className="planilla-empleado__id">
                                  ID {item.empleado_id}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`planilla-cargo ${
                              item.cargo === 'Supervisor' ? 'planilla-cargo--supervisor' : ''
                            }`}
                          >
                            {item.cargo || '—'}
                          </span>
                        </td>
                        <td className="planilla-tabla__num">
                          <span className="planilla-horas">{formatearSoles(item.tarifa_hora)}</span>
                        </td>
                        <td className="planilla-tabla__num">
                          <span className="planilla-horas">
                            {formatearHoras(item.horas_trabajadas)}
                          </span>
                        </td>
                        <td className="planilla-tabla__num">
                          <span
                            className={`planilla-minutos ${
                              sinTardanza ? 'planilla-minutos--ok' : 'planilla-minutos--alerta'
                            }`}
                          >
                            {formatoEntero.format(item.minutos_tardanza)}
                            <small>min</small>
                          </span>
                        </td>
                        <td className="planilla-tabla__num">
                          <span className="planilla-horas">{formatearSoles(item.pago_bruto)}</span>
                        </td>
                        <td className="planilla-tabla__num">
                          <span
                            className={`planilla-monto ${
                              sinTardanza ? 'planilla-monto--cero' : ''
                            }`}
                          >
                            {formatearSoles(item.monto_descuento)}
                          </span>
                        </td>
                        <td className="planilla-tabla__num">
                          <span className="planilla-neto">{formatearSoles(item.pago_neto)}</span>
                        </td>
                        <td className="planilla-tabla__acciones-col">
                          <div className="planilla-row-export">
                            <button
                              type="button"
                              className="planilla-row-btn planilla-row-btn--excel"
                              onClick={() =>
                                void exportarReporte('excel', {
                                  id: item.empleado_id,
                                  dni: item.dni,
                                })
                              }
                              disabled={exportando.excel}
                              title={`Exportar Excel de ${item.nombres}`}
                              aria-label={`Exportar Excel de ${item.nombres}`}
                            >
                              <FileSpreadsheet size={14} aria-hidden="true" />
                              <span>XLS</span>
                            </button>
                            <button
                              type="button"
                              className="planilla-row-btn planilla-row-btn--pdf"
                              onClick={() =>
                                void exportarReporte('pdf', {
                                  id: item.empleado_id,
                                  dni: item.dni,
                                })
                              }
                              disabled={exportando.pdf}
                              title={`Exportar PDF de ${item.nombres}`}
                              aria-label={`Exportar PDF de ${item.nombres}`}
                            >
                              <FileText size={14} aria-hidden="true" />
                              <span>PDF</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className="planilla-tabla__total-label">
                      Total consolidado ({totales.empleados}{' '}
                      {totales.empleados === 1 ? 'trabajador' : 'trabajadores'})
                    </td>
                    <td className="planilla-tabla__num">{formatearHoras(totales.horas)}</td>
                    <td className="planilla-tabla__num">
                      {formatoEntero.format(totales.minutos)} min
                    </td>
                    <td className="planilla-tabla__num">{formatearSoles(totales.bruto)}</td>
                    <td className="planilla-tabla__num">{formatearSoles(totales.descuento)}</td>
                    <td className="planilla-tabla__num">{formatearSoles(totales.neto)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
