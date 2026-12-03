'use client';
import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { api, mensajeDe, type SesionApi } from './api';
import { cargarPanel, cargarPublico, parchar, useStore } from './store';
import { usePersisted } from './storage';
import type { Cliente, Producto } from './types';

/* ------------------------------ Sesión ------------------------------------
   El personal entra con su usuario y los clientes con su correo o DNI/RUC.
   El servidor valida la contraseña (bcrypt) y guarda la sesión en una cookie
   httpOnly firmada (JWT, 12 h): el navegador nunca guarda contraseñas ni tokens. */
export type Sesion = SesionApi | null;

export interface DatosRegistro extends Cliente { clave: string; clave2: string }
type Resultado = { error: string } | { ruta: string };

interface AuthCtx {
  sesion: Sesion; listo: boolean;
  entrar: (identificador: string, clave: string) => Promise<Resultado>;
  registrar: (d: DatosRegistro) => Promise<Resultado>;
  salir: () => void;
}
const Auth = createContext<AuthCtx | null>(null);
export const useAuth = () => { const c = useContext(Auth); if (!c) throw new Error('Falta <Providers>'); return c; };

export function Providers({ children }: { children: React.ReactNode }) {
  const { sesion, sesionLista } = useStore();
  const [carrito, setCarrito] = usePersisted<LineaCarrito[]>('delicias.carrito', []);

  // Al abrir el sitio: catálogo público y sesión actual (si la cookie sigue vigente)
  useEffect(() => {
    void cargarPublico();
    api.me().then((r) => parchar({ sesion: r.sesion, sesionLista: true })).catch(() => parchar({ sesionLista: true }));
  }, []);

  // El personal recibe ventas, pedidos y reportes; se actualizan solos cada 30 s y al volver a la pestaña
  const esPersonal = sesion?.tipo === 'trabajador';
  useEffect(() => {
    if (!esPersonal) { parchar({ panelListo: false }); return; }
    void cargarPanel();
    const t = setInterval(() => { if (document.visibilityState === 'visible') { void cargarPanel(); void cargarPublico(); } }, 30_000);
    const v = () => { if (document.visibilityState === 'visible') { void cargarPanel(); void cargarPublico(); } };
    document.addEventListener('visibilitychange', v);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); };
  }, [esPersonal]);

  const entrar = useCallback(async (id: string, clave: string): Promise<Resultado> => {
    if (!id.trim() || !clave) return { error: 'Ingresa tu correo, DNI/RUC o usuario, y tu contraseña.' };
    try {
      const r = await api.login(id, clave);
      parchar({ sesion: r.sesion });
      return { ruta: r.ruta };
    } catch (e) { return { error: mensajeDe(e) }; }
  }, []);

  const registrar = useCallback(async (d: DatosRegistro): Promise<Resultado> => {
    try {
      const r = await api.registro(d);
      parchar({ sesion: r.sesion });
      return { ruta: r.ruta };
    } catch (e) { return { error: mensajeDe(e) }; }
  }, []);

  const salir = useCallback(() => {
    parchar({ sesion: null, panelListo: false, ventas: [], detalles: [], pedidos: [], trabajadores: [], compras: [], camal: [] });
    void api.logout().catch(() => undefined);
  }, []);
  const auth = useMemo(() => ({ sesion, listo: sesionLista, entrar, registrar, salir }), [sesion, sesionLista, entrar, registrar, salir]);

  const cart = useMemo<CartCtx>(() => ({
    lineas: carrito,
    agregar: (p, kg = 1) => setCarrito((prev) => {
      const e = prev.find((l) => l.id_producto === p.id_producto);
      return e ? prev.map((l) => (l === e ? { ...l, kg: l.kg + kg } : l)) : [...prev, { id_producto: p.id_producto, kg }];
    }),
    cambiar: (id, kg) => setCarrito((prev) => prev.map((l) => (l.id_producto === id ? { ...l, kg: Math.max(0.5, Math.round(kg * 2) / 2) } : l))),
    quitar: (id) => setCarrito((prev) => prev.filter((l) => l.id_producto !== id)),
    vaciar: () => setCarrito([]),
  }), [carrito, setCarrito]);

  return <Auth.Provider value={auth}><Cart.Provider value={cart}>{children}</Cart.Provider></Auth.Provider>;
}

/* -------------------------------- Carrito -------------------------------- */
export interface LineaCarrito { id_producto: number; kg: number }
interface CartCtx {
  lineas: LineaCarrito[];
  agregar: (p: Producto, kg?: number) => void;
  cambiar: (id: number, kg: number) => void;
  quitar: (id: number) => void;
  vaciar: () => void;
}
const Cart = createContext<CartCtx | null>(null);
export const useCart = () => { const c = useContext(Cart); if (!c) throw new Error('Falta <Providers>'); return c; };

/** Precio según el tipo de cliente: mayorista usa precio_mayor_kg, el resto precio_menor_kg. */
export const esMayorista = (sesion: Sesion) => sesion?.tipo === 'cliente' && sesion.cliente.tipo === 'Mayorista';
export const precioPara = (p: Producto, sesion: Sesion) => (esMayorista(sesion) ? p.precio_mayor_kg : p.precio_menor_kg);
