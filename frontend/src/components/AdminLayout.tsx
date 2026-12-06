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

      <main className="admin-layout-main" style={{ maxWidth: '1240px', margin: '0 auto', padding: '1.75rem 1.5rem' }}>
        {(titulo || subtitulo) && (
          <div className="admin-layout-header" style={{ marginBottom: '1.5rem' }}>
            {titulo && (
              <h1 style={{ fontSize: '1.55rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                {titulo}
              </h1>
            )}
            {subtitulo && (
              <p style={{ fontSize: '0.92rem', color: '#64748b', margin: '0.35rem 0 0' }}>
                {subtitulo}
              </p>
            )}
          </div>
        )}
        {children}
      </main>

      <AlertaToast toasts={toasts} onClose={cerrarToast} />
    </div>
  );
}
