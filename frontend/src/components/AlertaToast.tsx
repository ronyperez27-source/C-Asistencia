import { useEffect } from 'react';
import type { AlertaToast as AlertaToastData } from '../hooks/useAlertas';
import './AlertaToast.css';

interface AlertaToastProps {
  toasts: AlertaToastData[];
  onClose: (id: string) => void;
}

function IconoCampana() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function ToastItem({
  toast,
  onClose,
}: {
  toast: AlertaToastData;
  onClose: (id: string) => void;
}) {
  useEffect(() => {
    const temporizador = window.setTimeout(() => onClose(toast.id), 8000);
    return () => window.clearTimeout(temporizador);
  }, [toast.id, onClose]);

  const { alerta } = toast;
  const esPendiente = alerta.estado === 'Pendiente';

  return (
    <div
      className={`alerta-toast ${esPendiente ? 'alerta-toast--pendiente' : 'alerta-toast--resuelta'}`}
      role="alert"
    >
      <span className="alerta-toast__icono">
        <IconoCampana />
      </span>

      <div className="alerta-toast__cuerpo">
        <span className="alerta-toast__eyebrow">
          Alerta de posible ausencia
        </span>
        <strong className="alerta-toast__titulo">{alerta.empleado_nombre}</strong>
        <span className="alerta-toast__meta">
          DNI {alerta.empleado_dni} · {alerta.turno_nombre} · Prog. {alerta.hora_inicio}
        </span>
        <span
          className={`alerta-toast__estado ${esPendiente ? 'alerta-toast__estado--pendiente' : 'alerta-toast__estado--resuelta'}`}
        >
          {alerta.estado}
        </span>
        <p className="alerta-toast__mensaje">{alerta.mensaje}</p>
      </div>

      <button
        type="button"
        className="alerta-toast__cerrar"
        onClick={() => onClose(toast.id)}
        aria-label="Cerrar alerta"
        title="Cerrar alerta"
      >
        ×
      </button>
    </div>
  );
}

export function AlertaToast({ toasts, onClose }: AlertaToastProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="alerta-toast-stack" aria-live="assertive" aria-atomic="false">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onClose={onClose} />
      ))}
    </div>
  );
}
