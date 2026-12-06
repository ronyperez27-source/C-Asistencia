import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { API_BASE_URL } from '../config/api';
import './MarcajeKiosco.css';

type TipoMarcaje = 'ENTRADA' | 'SALIDA';

const IconosKiosco = {
  Camara: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  ),
  Ingreso: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      <polyline points="10 17 15 12 10 7" />
      <line x1="15" y1="12" x2="3" y2="12" />
    </svg>
  ),
  Salida: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
  Volver: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  ),
  Check: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  Alerta: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  ),
  Escaner: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      <line x1="7" y1="12" x2="17" y2="12" />
    </svg>
  ),
};

const API_MARCAJE_URL = import.meta.env.VITE_API_URL
  ? API_BASE_URL
  : `http://${window.location.hostname}:8000/api/v1`;

export default function MarcajeKiosco() {
  const [ahora, setAhora] = useState<Date>(() => new Date());
  const [modoActivo, setModoActivo] = useState<TipoMarcaje>('ENTRADA');
  const [camaraAbierta, setCamaraAbierta] = useState<TipoMarcaje | null>(null);
  const [dniManual, setDniManual] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [procesando, setProcesando] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const bufferEscaner = useRef<string>('');
  const ultimaTeclaRef = useRef<number>(0);

  // Reloj en tiempo real actualizado cada segundo
  useEffect(() => {
    const intervalo = setInterval(() => {
      setAhora(new Date());
    }, 1000);
    return () => clearInterval(intervalo);
  }, []);

  const horaFormateada = ahora.toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const fechaFormateada = ahora.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const registrarMarcaje = async (codigo: string, tipo: TipoMarcaje) => {
    const limpio = codigo.trim();
    if (!limpio || procesando) return;

    setProcesando(true);
    setMensaje(null);

    try {
      const res = await fetch(`${API_MARCAJE_URL}/asistencia/marcar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigo_qr: limpio,
          tipo_evento: tipo,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setMensaje({
          tipo: 'ok',
          texto: `${data.empleado_nombres} (${data.cargo}) — ${data.mensaje}`,
        });
        setDniManual('');
      } else if (res.status === 429) {
        setMensaje({
          tipo: 'error',
          texto: 'Demasiados intentos seguidos. Por favor espera unos segundos antes de volver a marcar.',
        });
      } else if (res.status === 403) {
        setMensaje({
          tipo: 'error',
          texto: 'Tu usuario se encuentra inactivo. Consulta con Administración.',
        });
      } else {
        setMensaje({
          tipo: 'error',
          texto: data.detail || 'No se pudo registrar el marcaje',
        });
      }
    } catch {
      setMensaje({
        tipo: 'error',
        texto: 'Error de conexión con el servidor de asistencia',
      });
    } finally {
      setProcesando(false);
    }
  };

  // Escáner físico USB (Código de Barras o QR)
  useEffect(() => {
    const manejarTecla = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;

      const t = Date.now();
      if (t - ultimaTeclaRef.current > 100) {
        bufferEscaner.current = '';
      }
      ultimaTeclaRef.current = t;

      if (e.key === 'Enter') {
        if (bufferEscaner.current.length >= 4) {
          registrarMarcaje(bufferEscaner.current, modoActivo);
        }
        bufferEscaner.current = '';
      } else if (e.key.length === 1) {
        bufferEscaner.current += e.key;
      }
    };

    window.addEventListener('keydown', manejarTecla);
    return () => window.removeEventListener('keydown', manejarTecla);
  }, [modoActivo, procesando]);

  // Cámara móvil/web para QR y Códigos de Barras
  useEffect(() => {
    if (!camaraAbierta) return;

    const html5QrCode = new Html5Qrcode('lector-qr-camara', {
      formatsToSupport: [
        Html5QrcodeSupportedFormats.QR_CODE,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.CODE_39,
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.ITF,
      ],
      verbose: false,
    });
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        {
          fps: 12,
          qrbox: { width: 280, height: 150 },
        },
        (textoDecodificado) => {
          const tipoActual = camaraAbierta;
          cerrarCamara();
          registrarMarcaje(textoDecodificado, tipoActual);
        },
        () => {}
      )
      .catch(() => {
        setMensaje({
          tipo: 'error',
          texto: 'No se pudo abrir la cámara. Verifica los permisos o utiliza una conexión segura (HTTPS).',
        });
        setCamaraAbierta(null);
      });

    return () => {
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [camaraAbierta]);

  const cerrarCamara = async () => {
    if (scannerRef.current?.isScanning) {
      await scannerRef.current.stop().catch(() => {});
    }
    setCamaraAbierta(null);
  };

  const abrirCamaraPara = async (tipo: TipoMarcaje) => {
    setModoActivo(tipo);
    if (camaraAbierta) {
      await cerrarCamara();
    }
    setCamaraAbierta(tipo);
  };

  return (
    <div className="kiosco-page">
      {/* BARRA SUPERIOR CORPORATIVA */}
      <header className="kiosco-topbar">
        <div className="kiosco-brand">
          <img
            src="/logo-huamanguino.png"
            alt="El Huamanguino"
            className="kiosco-logo"
          />
          <div className="kiosco-brand-divider" />
          <div>
            <span className="kiosco-eyebrow">EESS • CONTROL DE ASISTENCIA</span>
            <h1>Estación de Marcaje</h1>
          </div>
        </div>

        <a href="/" className="btn-admin-volver">
          <IconosKiosco.Volver />
          <span>Panel Administrativo</span>
        </a>
      </header>

      <main className="kiosco-main">
        {/* RELOJ DIGITAL EN TIEMPO REAL */}
        <section className="reloj-card">
          <div className="reloj-estado-lector">
            <IconosKiosco.Escaner />
            <span>
              Lector USB activo para:{' '}
              <strong className={modoActivo === 'ENTRADA' ? 'txt-verde' : 'txt-naranja'}>
                {modoActivo}
              </strong>
            </span>
          </div>
          <div className="reloj-hora">{horaFormateada}</div>
          <div className="reloj-fecha">{fechaFormateada}</div>
        </section>

        {/* ALERTA DE CONFIRMACIÓN O ERROR */}
        {mensaje && (
          <div className={`kiosco-alerta ${mensaje.tipo === 'ok' ? 'alerta-ok' : 'alerta-error'}`}>
            {mensaje.tipo === 'ok' ? <IconosKiosco.Check /> : <IconosKiosco.Alerta />}
            <span>{mensaje.texto}</span>
          </div>
        )}

        {/* MODAL DE CÁMARA */}
        {camaraAbierta && (
          <div className="camara-modal">
            <div className="camara-box">
              <div className="camara-header">
                <h3>
                  Escaneando para{' '}
                  <span className={camaraAbierta === 'ENTRADA' ? 'txt-verde' : 'txt-naranja'}>
                    {camaraAbierta}
                  </span>
                </h3>
                <p>Centra el código QR o código de barras en horizontal</p>
              </div>
              <div id="lector-qr-camara" className="visor-qr" />
              <button type="button" onClick={cerrarCamara} className="btn-cerrar-camara">
                Cancelar y Cerrar Cámara
              </button>
            </div>
          </div>
        )}

        {/* PANELES SEPARADOS: ENTRADA Y SALIDA */}
        <div className="kiosco-grid">
          {/* PANEL ENTRADA */}
          <section
            className={`panel-marcaje ${modoActivo === 'ENTRADA' ? 'activo-entrada' : ''}`}
            onClick={() => setModoActivo('ENTRADA')}
          >
            <div className="panel-top">
              <span className="panel-badge badge-entrada">
                <IconosKiosco.Ingreso /> INGRESO DE TURNO
              </span>
              {modoActivo === 'ENTRADA' && <span className="pill-activo pill-verde">Modo Activo</span>}
            </div>

            <h2>Registrar Entrada</h2>
            <p>Escanea tu fotocheck (QR o código de barras) o ingresa tu DNI al iniciar tu jornada.</p>

            <button
              type="button"
              className="btn-camara btn-camara-entrada"
              onClick={(e) => {
                e.stopPropagation();
                abrirCamaraPara('ENTRADA');
              }}
            >
              <IconosKiosco.Camara />
              <span>Escanear Entrada con Cámara</span>
            </button>

            <div className="separador-o">
              <span>o ingreso manual por DNI</span>
            </div>

            <div className="ingreso-manual">
              <input
                type="text"
                inputMode="numeric"
                maxLength={12}
                placeholder="Número de DNI"
                value={modoActivo === 'ENTRADA' ? dniManual : ''}
                onFocus={() => setModoActivo('ENTRADA')}
                onChange={(e) => setDniManual(e.target.value)}
              />
              <button
                type="button"
                className="btn-manual btn-manual-entrada"
                disabled={procesando}
                onClick={() => registrarMarcaje(dniManual, 'ENTRADA')}
              >
                Marcar Entrada
              </button>
            </div>
          </section>

          {/* PANEL SALIDA */}
          <section
            className={`panel-marcaje ${modoActivo === 'SALIDA' ? 'activo-salida' : ''}`}
            onClick={() => setModoActivo('SALIDA')}
          >
            <div className="panel-top">
              <span className="panel-badge badge-salida">
                <IconosKiosco.Salida /> FIN DE TURNO
              </span>
              {modoActivo === 'SALIDA' && <span className="pill-activo pill-naranja">Modo Activo</span>}
            </div>

            <h2>Registrar Salida</h2>
            <p>Escanea tu fotocheck (QR o código de barras) o ingresa tu DNI al finalizar tu turno.</p>

            <button
              type="button"
              className="btn-camara btn-camara-salida"
              onClick={(e) => {
                e.stopPropagation();
                abrirCamaraPara('SALIDA');
              }}
            >
              <IconosKiosco.Camara />
              <span>Escanear Salida con Cámara</span>
            </button>

            <div className="separador-o">
              <span>o ingreso manual por DNI</span>
            </div>

            <div className="ingreso-manual">
              <input
                type="text"
                inputMode="numeric"
                maxLength={12}
                placeholder="Número de DNI"
                value={modoActivo === 'SALIDA' ? dniManual : ''}
                onFocus={() => setModoActivo('SALIDA')}
                onChange={(e) => setDniManual(e.target.value)}
              />
              <button
                type="button"
                className="btn-manual btn-manual-salida"
                disabled={procesando}
                onClick={() => registrarMarcaje(dniManual, 'SALIDA')}
              >
                Marcar Salida
              </button>
            </div>
          </section>
        </div>
      </main>

      <footer className="kiosco-footer">
        <span>EL HUAMANGUINO — Estación de Servicios</span>
        <span>Sistema de Asistencia y Planillas</span>
      </footer>
    </div>
  );
}