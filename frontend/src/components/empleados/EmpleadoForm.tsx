import { UserPlus, UserCheck } from 'lucide-react';
import type { FormData, FormErrors, TurnoOption } from './empleado.types';
import { CARGOS_OPERATIVOS } from './empleado.types';
import './empleados.css';

interface Props {
  form: FormData;
  errors: FormErrors;
  turnos: TurnoOption[];
  enviando: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  onDniKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export default function EmpleadoForm({
  form,
  errors,
  turnos,
  enviando,
  onChange,
  onDniKeyDown,
  onSubmit,
}: Props) {
  return (
    <div className="emp-card">
      <form className="emp-form" onSubmit={onSubmit} noValidate>
        <div className="emp-form__header-row">
          <div className="emp-form__icon-badge">
            <UserPlus size={18} />
          </div>
          <h2 className="emp-form__title">Registrar Nuevo Empleado</h2>
        </div>

        {/* ── Nombres ── */}
        <div className="emp-form__field">
          <label htmlFor="nombres" className="emp-form__label">
            Nombres Completos <span className="emp-form__required">*</span>
          </label>
          <input
            id="nombres"
            name="nombres"
            type="text"
            value={form.nombres}
            onChange={onChange}
            placeholder="Ej: Juan Carlos Pérez Flores"
            className={`emp-form__input${errors.nombres ? ' emp-form__input--error' : ''}`}
            autoComplete="off"
          />
          {errors.nombres && <span className="emp-form__error">{errors.nombres}</span>}
        </div>

        {/* ── DNI ── */}
        <div className="emp-form__field">
          <label htmlFor="dni" className="emp-form__label">
            DNI (8 dígitos) <span className="emp-form__required">*</span>
          </label>
          <input
            id="dni"
            name="dni"
            type="text"
            inputMode="numeric"
            maxLength={8}
            value={form.dni}
            onChange={onChange}
            onKeyDown={onDniKeyDown}
            placeholder="12345678"
            className={`emp-form__input emp-form__input--numeric${errors.dni ? ' emp-form__input--error' : ''}`}
            autoComplete="off"
          />
          <span className="emp-form__hint">Exactamente 8 dígitos numéricos sin letras ni símbolos.</span>
          {errors.dni && <span className="emp-form__error">{errors.dni}</span>}
        </div>

        {/* ── Cargo ── */}
        <div className="emp-form__field">
          <label htmlFor="cargo" className="emp-form__label">
            Cargo Operativo <span className="emp-form__required">*</span>
          </label>
          <select
            id="cargo"
            name="cargo"
            value={form.cargo}
            onChange={onChange}
            className={`emp-form__select${errors.cargo ? ' emp-form__select--error' : ''}`}
          >
            <option value="">— Selecciona un cargo sujeto a marcaje —</option>
            {CARGOS_OPERATIVOS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {errors.cargo && <span className="emp-form__error">{errors.cargo}</span>}
        </div>

        {/* ── Turno Asignado ── */}
        <div className="emp-form__field">
          <label htmlFor="turno_id" className="emp-form__label">
            Turno Asignado
          </label>
          <select
            id="turno_id"
            name="turno_id"
            value={form.turno_id}
            onChange={onChange}
            className="emp-form__select"
          >
            <option value="">— Sin turno fijo (libre) —</option>
            {turnos.map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.nombre} ({t.hora_inicio.slice(0, 5)} - {t.hora_fin.slice(0, 5)})
              </option>
            ))}
          </select>
          <span className="emp-form__hint">
            Si asignas un turno, el kiosco validará la ventana de entrada de ese horario.
          </span>
        </div>

        {/* ── Tarifa por Hora ── */}
        <div className="emp-form__field emp-form__field--last">
          <label htmlFor="tarifa_hora" className="emp-form__label">
            Tarifa por Hora (S/) <span className="emp-form__required">*</span>
          </label>
          <input
            id="tarifa_hora"
            name="tarifa_hora"
            type="number"
            step="0.01"
            min="0.01"
            value={form.tarifa_hora}
            onChange={onChange}
            placeholder="Ej: 5.50"
            className={`emp-form__input emp-form__input--numeric${errors.tarifa_hora ? ' emp-form__input--error' : ''}`}
          />
          {errors.tarifa_hora && <span className="emp-form__error">{errors.tarifa_hora}</span>}
        </div>

        {/* ── Submit ── */}
        <button type="submit" disabled={enviando} className="emp-form__submit">
          {enviando ? (
            <span>Registrando…</span>
          ) : (
            <>
              <UserCheck size={17} />
              <span>Registrar y Generar Fotocheck</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
