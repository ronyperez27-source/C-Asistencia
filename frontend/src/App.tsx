import { LoginPage } from './pages/LoginPage';
import MarcajeKiosco from './pages/MarcajeKiosco';
import AdminTurnosPage from './pages/AdminTurnosPage';

function App() {
  const rutaActual = window.location.pathname;

  if (rutaActual === '/marcaje') {
    return <MarcajeKiosco />;
  }

  if (rutaActual === '/admin/turnos') {
    return <AdminTurnosPage />;
  }

  return <LoginPage />;
}

export default App;