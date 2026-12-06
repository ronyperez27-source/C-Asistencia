import { useEffect, type ReactNode } from 'react';
import { LoginPage } from './pages/LoginPage';
import MarcajeKiosco from './pages/MarcajeKiosco';
import AdminTurnosPage from './pages/AdminTurnosPage';
import AdminEmpleadosPage from './pages/AdminEmpleadosPage';
import AdminAsistenciasPage from './pages/AdminAsistenciasPage';
import AdminPlanillaPage from './pages/AdminPlanillaPage';
import { AdminNavbar } from './components/AdminNavbar';

function RutaProtegida({ children }: { children: ReactNode }) {
  const autenticado = Boolean(
    localStorage.getItem('token_admin') || localStorage.getItem('token')
  );

  useEffect(() => {
    if (!autenticado) {
      window.location.replace('/');
    }
  }, [autenticado]);

  if (!autenticado) return null;
  return (
    <>
      <AdminNavbar />
      {children}
    </>
  );
}

function App() {
  const rutaActual = window.location.pathname;

  if (rutaActual === '/marcaje') {
    return <MarcajeKiosco />;
  }

  if (rutaActual === '/admin/turnos') {
    return (
      <RutaProtegida>
        <AdminTurnosPage />
      </RutaProtegida>
    );
  }

  if (rutaActual === '/admin/empleados') {
    return (
      <RutaProtegida>
        <AdminEmpleadosPage />
      </RutaProtegida>
    );
  }

  if (rutaActual === '/admin/asistencias') {
    return (
      <RutaProtegida>
        <AdminAsistenciasPage />
      </RutaProtegida>
    );
  }

  if (rutaActual === '/admin/planilla') {
    return (
      <RutaProtegida>
        <AdminPlanillaPage />
      </RutaProtegida>
    );
  }

  return <LoginPage />;
}

export default App;