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

export default function AdminLayout({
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

  return (
    <div className="admin-layout">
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
            {titulo && <h1 className="admin-layout-title">{titulo}</h1>}
            {subtitulo && <p className="admin-layout-subtitle">{subtitulo}</p>}
          </div>
        )}
        <div className="admin-layout-content">{children}</div>
      </main>

      <AlertaToast toasts={toasts} onClose={cerrarToast} />
    </div>
  );
}
