// ─── types/empleado.ts ───────────────────────────────────────────────────────
// Tipos compartidos entre los subcomponentes del módulo de empleados.

import { API_BASE_URL } from '../../config/api';

export interface TurnoOption {
  id: number;
  nombre: string;
  hora_inicio: string;
  hora_fin: string;
}

export interface EmpleadoResponse {
  id: number;
  dni: string;
  nombres: string;
  cargo: string;
  tarifa_hora: number;
  codigo_qr: string;
  turno_id?: number | null;
  turno_nombre?: string | null;
  activo: boolean;
}

export interface FormData {
  nombres: string;
  dni: string;
  cargo: string;
  tarifa_hora: string;
  turno_id: string;
}

export interface FormErrors {
  nombres?: string;
  dni?: string;
  cargo?: string;
  tarifa_hora?: string;
}

export const FORM_INICIAL: FormData = {
  nombres: '',
  dni: '',
  cargo: '',
  tarifa_hora: '',
  turno_id: '',
};

export const CARGOS_OPERATIVOS = ['Empleado', 'Supervisor'] as const;

export const API_EMPLEADOS = `${API_BASE_URL}/empleados/`;
export const API_TURNOS = `${API_BASE_URL}/turnos/`;
