import { useState } from 'react';
import { Users, QrCode, Power } from 'lucide-react';
import type { EmpleadoResponse, TurnoOption } from './empleado.types';
import FotocheckCard from './FotocheckCard';
import './empleados.css';

interface Props {
  empleados: EmpleadoResponse[];
  turnos: TurnoOption[];
  cargando: boolean;
  actualizandoId: number | null;
  onCambiarTurno: (empleadoId: number, turnoId: number | null) => Promise<void>;
  onCambiarEstado: (empleado: EmpleadoResponse) => Promise<void>;
}

export default function EmpleadosTable({
  empleados,
  turnos,
  cargando,
  actualizandoId,
  onCambiarTurno,
  onCambiarEstado,
}: Props) {
  const [empleadoSeleccionado, setEmpleadoSeleccionado] = useState<EmpleadoResponse | null>(null);
  const [empleadoConfirmEstado, setEmpleadoConfirmEstado] = useState<EmpleadoResponse | null>(null);
  const activos = empleados.filter((e) => e.activo).length;

  return (
    <div className="emp-tabla">
      {/* ── Encabezado de Tabla ── */}
      <div className="emp-tabla__header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div className="emp-tabla__header-icon">
            <Users size={18} />
          </div>
          <h2 className="emp-tabla__title">Personal Operativo Registrado</h2>
        </div>
        <span className="emp-tabla__badge">
          {activos} {activos === 1 ? 'activo' : 'activos'} de {empleados.length}
        </span>
      </div>

      {/* ── Contenido ── */}
      {cargando ? (
        <div className="emp-tabla__loading">
          <p>Cargando personal…</p>
        </div>
      ) : empleados.length === 0 ? (
        <div className="emp-tabla__empty">
          <div className="emp-tabla__empty-icon">
            <Users size={36} strokeWidth={1.5} />
          </div>
          <p>Aún no hay empleados registrados en el sistema.</p>
        </div>
      ) : (
        <div className="emp-tabla__scroll">
          <table>
            <thead>
              <tr>
                {['#', 'DNI', 'Nombres', 'Cargo', 'Turno', 'Tarifa/h', 'Código Marcaje', 'Estado', 'Acciones'].map(
                  (col) => (
                    <th key={col}>{col}</th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {empleados.map((emp, idx) => (
                <tr
                  key={emp.id}
                  className={idx % 2 === 0 ? 'emp-tabla__row--even' : 'emp-tabla__row--odd'}
                >
                  <td className="emp-tabla__td-num">{idx + 1}</td>
                  <td className="emp-tabla__td-dni">{emp.dni}</td>
                  <td className="emp-tabla__td-nombre">{emp.nombres}</td>
                  <td>
                    <span
                      className={
                        emp.cargo === 'Supervisor'
                          ? 'emp-tabla__badge--supervisor'
                          : 'emp-tabla__badge--empleado'
                      }
                    >
                      {emp.cargo}
                    </span>
                  </td>
                  <td>
                    <select
                      aria-label={`Turno de ${emp.nombres}`}
                      className="emp-tabla__select-turno"
                      value={emp.turno_id ? String(emp.turno_id) : ''}
                      disabled={actualizandoId === emp.id}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : null;
                        void onCambiarTurno(emp.id, val);
                      }}
                    >
                      <option value="">Sin turno</option>
                      {turnos.map((t) => (
                        <option key={t.id} value={String(t.id)}>
                          {t.nombre} ({t.hora_inicio.slice(0, 5)}-{t.hora_fin.slice(0, 5)})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="emp-tabla__td-tarifa">
                    S/ {emp.tarifa_hora.toFixed(2)}
                  </td>
                  <td>
                    <code className="emp-tabla__codigo">{emp.codigo_qr}</code>
                  </td>
                  <td>
                    <span
                      className={
                        emp.activo ? 'emp-tabla__badge--activo' : 'emp-tabla__badge--inactivo'
                      }
                    >
                      {emp.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td>
                    <div className="emp-tabla__acciones">
                      <button
                        type="button"
                        className="emp-tabla__btn-ver-qr"
                        title="Ver Fotocheck y Código QR"
                        onClick={() => setEmpleadoSeleccionado(emp)}
                      >
                        <QrCode size={13} />
                        <span>Ver QR</span>
                      </button>
                      <button
                        type="button"
                        className={
                          emp.activo
                            ? 'emp-tabla__btn-estado emp-tabla__btn-estado--desactivar'
                            : 'emp-tabla__btn-estado emp-tabla__btn-estado--activar'
                        }
                        disabled={actualizandoId === emp.id}
                        title={emp.activo ? 'Desactivar trabajador' : 'Activar trabajador'}
                        onClick={() => setEmpleadoConfirmEstado(emp)}
                      >
                        <Power size={13} />
                        <span>{emp.activo ? 'Desactivar' : 'Activar'}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Modal de Detalle / Fotocheck con QR ── */}
      {empleadoSeleccionado && (
        <div
          className="emp-modal-backdrop"
          onClick={() => setEmpleadoSeleccionado(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="emp-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <FotocheckCard
              empleado={empleadoSeleccionado}
              onCerrar={() => setEmpleadoSeleccionado(null)}
              titulo="Fotocheck Oficial"
              badgeTexto="EESS HUAMANGUINO"
            />
          </div>
        </div>
      )}
      {/* ── Modal de Confirmación de Cambio de Estado ── */}
      {empleadoConfirmEstado && (
        <div
          className="emp-modal-backdrop"
          onClick={() => setEmpleadoConfirmEstado(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="emp-confirm-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="emp-confirm-card__title">
              {empleadoConfirmEstado.activo ? 'Desactivar trabajador' : 'Activar trabajador'}
            </h3>
            <p className="emp-confirm-card__text">
              {empleadoConfirmEstado.activo
                ? `¿Deseas desactivar a ${empleadoConfirmEstado.nombres}? No podrá marcar asistencia en el kiosco, pero se conservará todo su historial.`
                : `¿Deseas activar nuevamente a ${empleadoConfirmEstado.nombres}? Podrá volver a marcar asistencia en el kiosco.`}
            </p>
            <div className="emp-confirm-card__actions">
              <button
                type="button"
                className="emp-confirm-card__btn-cancelar"
                onClick={() => setEmpleadoConfirmEstado(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={
                  empleadoConfirmEstado.activo
                    ? 'emp-confirm-card__btn-confirmar emp-confirm-card__btn-confirmar--danger'
                    : 'emp-confirm-card__btn-confirmar emp-confirm-card__btn-confirmar--success'
                }
                disabled={actualizandoId === empleadoConfirmEstado.id}
                onClick={async () => {
                  const objetivo = empleadoConfirmEstado;
                  setEmpleadoConfirmEstado(null);
                  await onCambiarEstado(objetivo);
                }}
              >
                {empleadoConfirmEstado.activo ? 'Sí, desactivar' : 'Sí, activar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
