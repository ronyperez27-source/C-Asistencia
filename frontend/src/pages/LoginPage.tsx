import { useCallback, useEffect, useRef, useState } from 'react';
import './LoginPage.css';
import { API_BASE_URL } from '../config/api';

const Iconos = {
  Reloj: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  CheckCirculo: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  Usuarios: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  Documento: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  ),
  Candado: ({ size = 15 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  ),
  Escudo: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <polyline points="9 12 11 14 15 10" />
    </svg>
  ),
  Usuario: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  ),
  Recargar: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
    </svg>
  ),
  Camara: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  ),
};

export function LoginPage() {
  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [mostrarPass, setMostrarPass] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const API_URL = API_BASE_URL.replace(/\/api\/v1$/, '');

  const dibujarCaptchaEnCanvas = useCallback((texto: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = i % 2 === 0 ? '#cbd5e1' : '#94a3b8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.stroke();
    }

    const fontSize = texto.length > 8 ? 14 : 18;
    ctx.font = `bold ${fontSize}px Georgia, serif`;
    ctx.fillStyle = '#1e293b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(texto, canvas.width / 2, canvas.height / 2);
  }, []);

  const cargarCaptcha = useCallback(async () => {
    setCaptchaInput('');
    try {
      const res = await fetch(`${API_URL}/api/v1/auth/captcha`);
      if (res.ok) {
        const data: { pregunta: string; captcha_token: string } = await res.json();
        setCaptchaToken(data.captcha_token);
        dibujarCaptchaEnCanvas(data.pregunta);
      } else {
        dibujarCaptchaEnCanvas('Error');
      }
    } catch {
      dibujarCaptchaEnCanvas('Sin red');
    }
  }, [API_URL, dibujarCaptchaEnCanvas]);

  useEffect(() => {
    cargarCaptcha();
  }, [cargarCaptcha]);

  const manejarLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCargando(true);

    try {
      const res = await fetch(`${API_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usuario.trim(),
          password: contrasena,
          captcha_token: captchaToken,
          captcha_answer: captchaInput.trim(),
        }),
      });

      const data = await res.json();

      if (res.ok && data.access_token) {
        localStorage.setItem('token', data.access_token);
        localStorage.setItem('token_admin', data.access_token);
        window.location.href = '/admin/asistencias';
        return;
      }

      setError(data.detail || 'Usuario, contraseña o respuesta CAPTCHA incorrectos.');
      cargarCaptcha();
    } catch {
      setError('No se pudo conectar con el servidor de autenticación.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="login-wrapper">
      {/* COLUMNA IZQUIERDA */}
      <section className="login-left">
        <div className="login-left-content">
          <div className="brand-logo">
            <img
              src="/logo-huamanguino.png"
              alt="Grifo El Huamanguino"
              className="brand-img"
            />
          </div>

          <div className="eyebrow">
            <span className="eyebrow-line" />
            <span>EESS &nbsp;/&nbsp; CONTROL OPERATIVO</span>
          </div>

          <h1 className="main-title">
            Sistema de Gestión de Asistencia y Planillas
          </h1>

          <p className="main-subtitle">
            Plataforma administrativa para el control de turnos, validación de puntualidad, gestión de personal y cálculo automatizado de planillas de la estación de servicio.
          </p>

          <div className="features-grid">
            <div className="feature-item">
              <span className="feature-icon"><Iconos.Reloj /></span>
              <span>Control de turnos</span>
            </div>
            <div className="feature-item">
              <span className="feature-icon"><Iconos.CheckCirculo /></span>
              <span>Validación de puntualidad</span>
            </div>
            <div className="feature-item">
              <span className="feature-icon"><Iconos.Usuarios /></span>
              <span>Gestión de personal</span>
            </div>
            <div className="feature-item">
              <span className="feature-icon"><Iconos.Documento /></span>
              <span>Cálculo de planillas</span>
            </div>
          </div>

          <hr className="left-divider" />

          <div className="restricted-note">
            <span className="lock-small"><Iconos.Candado size={15} /></span>
            <span>Acceso restringido exclusivamente a personal administrativo autorizado.</span>
          </div>
        </div>

        <footer className="left-footer">
          <span>EL HUAMANGUINO</span>
          <span>Estación de servicios</span>
        </footer>
      </section>

      {/* COLUMNA DERECHA */}
      <section className="login-right">
        {/* Cabecera de marca exclusiva para móvil/tablet (la columna
            descriptiva izquierda se oculta por debajo de 1024px). */}
        <header className="login-mobile-brand">
          <span className="mobile-brand-badge">
            <img
              src="/logo-huamanguino.png"
              alt="Grifo El Huamanguino"
              className="mobile-brand-img"
            />
          </span>
          <div className="mobile-brand-text">
            <strong className="mobile-brand-name">Grifo El Huamanguino</strong>
            <span className="mobile-brand-sub">
              Asistencia, turnos y planillas
            </span>
          </div>
        </header>

        <div className="right-cards-container">
          <div className="login-card">
            <div className="card-top-badge">
              <div className="shield-box"><Iconos.Escudo /></div>
              <div>
                <div className="badge-label">PANEL ADMINISTRATIVO</div>
                <div className="badge-sub">Acceso de administradora</div>
              </div>
            </div>

            <h2 className="card-title">Iniciar sesión</h2>
            <p className="card-subtitle">Ingresa tus credenciales de Administradora</p>

            {error && <div className="login-error-box">{error}</div>}

            <form onSubmit={manejarLogin} className="login-form">
              <div className="form-group">
                <label>Usuario</label>
                <div className="input-with-icon">
                  <span className="field-icon"><Iconos.Usuario /></span>
                  <input
                    type="text"
                    placeholder="admin"
                    value={usuario}
                    onChange={(e) => setUsuario(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Contraseña</label>
                <div className="input-with-icon">
                  <span className="field-icon"><Iconos.Candado size={16} /></span>
                  <input
                    type={mostrarPass ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={contrasena}
                    onChange={(e) => setContrasena(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="toggle-pass-btn"
                    onClick={() => setMostrarPass(!mostrarPass)}
                  >
                    {mostrarPass ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label>Verificación de Seguridad (CAPTCHA)</label>
                <div className="captcha-row">
                  <div className="captcha-visual">
                    <canvas ref={canvasRef} width={145} height={42} />
                    <button
                      type="button"
                      className="reload-captcha-btn"
                      onClick={cargarCaptcha}
                      title="Generar nuevo código"
                    >
                      <Iconos.Recargar />
                    </button>
                  </div>
                  <input
                    type="text"
                    className="captcha-input"
                    placeholder="RESPUESTA"
                    maxLength={12}
                    value={captchaInput}
                    onChange={(e) => setCaptchaInput(e.target.value)}
                    required
                  />
                </div>
              </div>

              <button type="submit" className="btn-submit-panel" disabled={cargando}>
                {cargando ? 'Verificando...' : 'Ingresar al Panel →'}
              </button>

              <div className="secure-footer-note">
                <Iconos.Candado size={13} />
                <span>Acceso seguro y protegido</span>
              </div>
            </form>
          </div>

          <a href="/marcaje" className="kiosk-direct-card">
            <div className="kiosk-card-icon"><Iconos.Camara /></div>
            <div className="kiosk-card-text">
              <strong>¿Vas a registrar tu asistencia?</strong>
              <span>Accede directamente, sin ingresar al panel.</span>
              <span className="kiosk-link-orange">Ir a la Estación de Marcaje</span>
            </div>
            <span className="kiosk-arrow">→</span>
          </a>
        </div>

        <footer className="right-footer">
          Sistema de asistencia y planillas - El Huamanguino
        </footer>
      </section>
    </div>
  );
}

export default LoginPage;