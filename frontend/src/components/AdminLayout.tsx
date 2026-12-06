import React from 'react';
import './AdminLayout.css';
import { AdminNavbar } from './AdminNavbar';
import { AlertaToast } from './AlertaToast';
import { useAlertas } from '../hooks/useAlertas';

interface AdminLayoutProps {
  paginaActiva: 'turnos' | 'empleados' | 'asistencias' | 'planilla';
  titulo?: string;
  subtitulo?: string;
  children: React.ReactNode;
}

const MODULO_TEMA: Record<
  AdminLayoutProps['paginaActiva'],
  { kicker: string; contexto: string }
> = {
  turnos: {
    kicker: 'Configuración operativa',
    contexto: 'Ajusta horarios y tolerancia. Estos cambios aplican a la validación de marcajes.',
  },
  empleados: {
    kicker: 'Personal operativo',
    contexto: 'Registro de trabajadores y emisión de fotochecks con código QR para el marcaje.',
  },
  asistencias: {
    kicker: 'Control diario',
    contexto: 'Revisa entradas, salidas y tardanzas para tomar decisiones durante la jornada.',
  },
  planilla: {
    kicker: 'Cierre mensual',
    contexto: 'Consolida horas y descuentos por periodo antes de exportar el reporte.',
  },
};

export default function AdminLayout({
  paginaActiva,
  titulo,
  subtitulo,
  children,
}: AdminLayoutProps) {
  const {
    alertas,
    pendientes,
    noLeidas,
    cargando,
    errorConexion,
    recargar,
    marcarLeida,
    marcarTodasLeidas,
    toasts,
    cerrarToast,
  } = useAlertas();

  const tema = MODULO_TEMA[paginaActiva];

  return (
    <div className={`admin-layout admin-layout--${paginaActiva}`}>
      <AdminNavbar
        alertas={alertas}
        pendientes={pendientes}
        noLeidas={noLeidas}
        cargando={cargando}
        errorConexion={errorConexion}
        onMarcarLeida={marcarLeida}
        onMarcarTodasLeidas={marcarTodasLeidas}
        onRecargar={recargar}
      />

      <main className="admin-layout-main">
        {(titulo || subtitulo) && (
          <div className="admin-layout-header">
            <div className="admin-layout-header__copy">
              <span className="admin-layout-kicker">{tema.kicker}</span>
              {titulo && <h1 className="admin-layout-title">{titulo}</h1>}
              {subtitulo && <p className="admin-layout-subtitle">{subtitulo}</p>}
            </div>
            <p className="admin-layout-contexto">{tema.contexto}</p>
          </div>
        )}
        <div className="admin-layout-content">{children}</div>
      </main>

      <AlertaToast toasts={toasts} onClose={cerrarToast} />
    </div>
  );
}
