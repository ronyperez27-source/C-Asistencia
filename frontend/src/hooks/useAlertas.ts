import { useCallback, useEffect, useRef, useState } from 'react';

import { API_BASE_URL } from '../config/api';

export interface AlertaAusencia {
  id: number;
  empleado_id: number;
  empleado_nombre: string;
  empleado_dni: string;
  turno_id: number;
  turno_nombre: string;
  hora_inicio: string;
  hora_fin: string;
  fecha: string;
  mensaje: string;
  estado: 'Pendiente' | 'Ingreso registrado' | string;
  leida: boolean;
  creado_en: string | null;
  actualizado_en: string | null;
}

export interface AlertaToast {
  id: string;
  alerta: AlertaAusencia;
}

interface RespuestaAlertas {
  total: number;
  pendientes: number;
  no_leidas: number;
  items: AlertaAusencia[];
}

const INTERVALO_MS = 5000;
const TIMEOUT_MS = 8000;
const CLAVE_VISTAS = 'cah55_alertas_vistas';

function obtenerToken(): string | null {
  return localStorage.getItem('token_admin') || localStorage.getItem('token');
}

function leerVistas(): Set<number> {
  try {
    const crudo = sessionStorage.getItem(CLAVE_VISTAS);
    if (!crudo) return new Set();

    const ids: unknown = JSON.parse(crudo);
    if (!Array.isArray(ids)) return new Set();

    return new Set(ids.filter((id): id is number => typeof id === 'number'));
  } catch {
    return new Set();
  }
}

function guardarVistas(ids: Set<number>) {
  try {
    const lista = Array.from(ids).slice(-500);
    sessionStorage.setItem(CLAVE_VISTAS, JSON.stringify(lista));
  } catch {
    // sessionStorage puede no estar disponible; el hook sigue funcionando.
  }
}

export function useAlertas() {
  const [alertas, setAlertas] = useState<AlertaAusencia[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorConexion, setErrorConexion] = useState(false);
  const [toasts, setToasts] = useState<AlertaToast[]>([]);

  const vistasRef = useRef<Set<number>>(leerVistas());
  const primeraCargaRef = useRef(true);
  const enVueloRef = useRef(false);
  const montadoRef = useRef(true);
  const generacionRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const cargar = useCallback(async () => {
    if (enVueloRef.current) return;

    enVueloRef.current = true;
    const generacion = ++generacionRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    const temporizador = window.setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const token = obtenerToken();
      const respuesta = await fetch(
        `${API_BASE_URL}/alertas/?solo_hoy=true&verificar=true`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
          cache: 'no-store',
        },
      );

      if (!respuesta.ok) {
        throw new Error(`HTTP ${respuesta.status}`);
      }

      const data = (await respuesta.json()) as RespuestaAlertas;
      if (!montadoRef.current || generacion !== generacionRef.current) return;

      const items = Array.isArray(data.items) ? data.items : [];

      setAlertas(items);
      setErrorConexion(false);
      setCargando(false);

      const nuevas = items.filter((alerta) => !vistasRef.current.has(alerta.id));

      if (!primeraCargaRef.current && nuevas.length > 0) {
        setToasts((previos) => {
          const idsPrevios = new Set(previos.map((toast) => toast.alerta.id));
          const agregados = nuevas
            .filter((alerta) => !idsPrevios.has(alerta.id))
            .map((alerta) => ({
              id: `${alerta.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
              alerta,
            }));

          return [...previos, ...agregados].slice(-4);
        });
      }

      for (const alerta of items) {
        vistasRef.current.add(alerta.id);
      }
      primeraCargaRef.current = false;
      guardarVistas(vistasRef.current);
    } catch {
      if (!montadoRef.current || generacion !== generacionRef.current) return;

      // Se conserva la última lista válida y se reintenta en el siguiente ciclo.
      setErrorConexion(true);
      setCargando(false);
    } finally {
      window.clearTimeout(temporizador);

      if (generacion === generacionRef.current) {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        enVueloRef.current = false;
      }
    }
  }, []);

  useEffect(() => {
    montadoRef.current = true;

    void cargar();
    const intervalo = window.setInterval(() => {
      void cargar();
    }, INTERVALO_MS);

    const alVolverALaPestana = () => {
      if (document.visibilityState === 'visible') {
        void cargar();
      }
    };
    const alRecuperarConexion = () => {
      void cargar();
    };

    document.addEventListener('visibilitychange', alVolverALaPestana);
    window.addEventListener('online', alRecuperarConexion);

    return () => {
      montadoRef.current = false;
      generacionRef.current += 1;
      enVueloRef.current = false;
      window.clearInterval(intervalo);
      document.removeEventListener('visibilitychange', alVolverALaPestana);
      window.removeEventListener('online', alRecuperarConexion);
      abortRef.current?.abort();
    };
  }, [cargar]);

  const marcarLeida = useCallback(
    async (id: number) => {
      setAlertas((previas) =>
        previas.map((alerta) =>
          alerta.id === id ? { ...alerta, leida: true } : alerta,
        ),
      );

      try {
        const token = obtenerToken();
        const respuesta = await fetch(`${API_BASE_URL}/alertas/${id}/leer`, {
          method: 'PATCH',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (!respuesta.ok) {
          throw new Error(`HTTP ${respuesta.status}`);
        }
      } catch {
        // Si el PATCH falla, se recupera el estado real del servidor.
        void cargar();
      }
    },
    [cargar],
  );

  const marcarTodasLeidas = useCallback(async () => {
    setAlertas((previas) =>
      previas.map((alerta) => ({ ...alerta, leida: true })),
    );

    try {
      const token = obtenerToken();
      const respuesta = await fetch(
        `${API_BASE_URL}/alertas/leer-todas?solo_hoy=true`,
        {
          method: 'PATCH',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      );

      if (!respuesta.ok) {
        throw new Error(`HTTP ${respuesta.status}`);
      }
    } catch {
      void cargar();
    }
  }, [cargar]);

  const cerrarToast = useCallback((id: string) => {
    setToasts((previos) => previos.filter((toast) => toast.id !== id));
  }, []);

  const pendientes = alertas.filter(
    (alerta) => alerta.estado === 'Pendiente',
  ).length;
  const noLeidas = alertas.filter((alerta) => !alerta.leida).length;

  return {
    alertas,
    pendientes,
    noLeidas,
    cargando,
    errorConexion,
    recargar: cargar,
    marcarLeida,
    marcarTodasLeidas,
    toasts,
    cerrarToast,
  };
}
