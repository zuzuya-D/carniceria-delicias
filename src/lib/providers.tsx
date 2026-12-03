'use client';
import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { hashClave } from './crypto';
import { CLAVE_DEMO, HASH_DEMO, productos } from './data';
import { deBaja, useClientes, useTrabajadores } from './hooks';
import { COOKIE_ROL, RUTA_INICIO } from './permissions';
import { usePersisted } from './storage';
import type { Cliente, Producto, Trabajador } from './types';
import { soloDigitos, validarClave, validarCorreo, validarDni, validarRuc, validarTelefono } from './validacion';

/* ------------------------------ Sesión (demo) ------------------------------
   Sin backend: trabajadores entran con su usuario y clientes con su correo o
   DNI/RUC. En la etapa de backend esto pasa a POST /api/auth/login (JWT + bcrypt)
   y la sesión guardará solo el token. */
export type Sesion = { tipo: 'trabajador'; trabajador: Trabajador } | { tipo: 'cliente'; cliente: Cliente } | null;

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

/** Escribe o borra la cookie del rol (12 h). */
function fijarCookieRol(rol: Trabajador['rol'] | null) {
  document.cookie = rol
    ? `${COOKIE_ROL}=${rol}; path=/; max-age=43200; SameSite=Lax`
    : `${COOKIE_ROL}=; path=/; max-age=0; SameSite=Lax`;
}

/** Quita el password_hash antes de guardar la sesión. */
function sinHash<T extends { password_hash: string }>(x: T): Omit<T, 'password_hash'> {
  const { password_hash: _omitido, ...resto } = x; // eslint-disable-line @typescript-eslint/no-unused-vars
  return resto;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [sesion, setSesion, listo] = usePersisted<Sesion>('delicias.sesion', null);
  const [clientes, setClientes] = useClientes();
  const [trabajadores] = useTrabajadores();
  const [carrito, setCarrito] = usePersisted<LineaCarrito[]>('delicias.carrito', []);

  // La sesión del personal vive mientras exista la cookie (12 h, la lee src/middleware.ts).
  // Si caducó o se borró, se cierra la sesión guardada: hay que volver a iniciar sesión.
  useEffect(() => {
    if (!listo) return;
    if (sesion?.tipo === 'trabajador') {
      if (!document.cookie.split('; ').some((c) => c.startsWith(`${COOKIE_ROL}=`))) setSesion(null);
      // Dado de baja o eliminado por el administrador: se cierra su sesión
      const actual = trabajadores.find((x) => x.id_trabajador === sesion.trabajador.id_trabajador);
      if (!actual || deBaja(actual)) { fijarCookieRol(null); setSesion(null); }
    } else fijarCookieRol(null);
  }, [sesion, listo, setSesion, trabajadores]);

  const entrar = useCallback(async (id: string, clave: string): Promise<Resultado> => {
    const ident = id.trim().toLowerCase();
    if (!ident || !clave) return { error: 'Ingresa tu correo, DNI/RUC o usuario, y tu contraseña.' };
    const hash = await hashClave(clave);
    const t = trabajadores.find((x) => x.usuario.toLowerCase() === ident);
    if (t) {
      if (deBaja(t)) return { error: 'Este usuario fue dado de baja. Consulta con el administrador.' };
      const ok = hash === t.password_hash || (t.password_hash === HASH_DEMO && clave === CLAVE_DEMO);
      if (!ok) return { error: 'Usuario o contraseña incorrectos.' };
      fijarCookieRol(t.rol); // antes de navegar al panel
      setSesion({ tipo: 'trabajador', trabajador: sinHash(t) });
      return { ruta: RUTA_INICIO[t.rol] };
    }
    const c = clientes.find((x) => x.correo.toLowerCase() === ident || x.documento === soloDigitos(ident));
    if (!c || c.password_hash !== hash) return { error: 'Correo/documento o contraseña incorrectos. Si no tienes cuenta, regístrate.' };
    fijarCookieRol(null);
    setSesion({ tipo: 'cliente', cliente: sinHash(c) });
    return { ruta: '/' };
  }, [clientes, trabajadores, setSesion]);

  const registrar = useCallback(async (d: DatosRegistro): Promise<Resultado> => {
    const doc = soloDigitos(d.documento);
    const error =
      (!d.nombre.trim() ? (d.tipo === 'Minorista' ? 'Ingresa tu nombre completo.' : 'Ingresa la razón social del negocio.') : null) ??
      (d.tipo === 'Minorista' ? validarDni(doc) : validarRuc(doc)) ??
      validarCorreo(d.correo) ??
      validarTelefono(d.telefono) ??
      validarClave(d.clave) ??
      (d.clave !== d.clave2 ? 'Las contraseñas no coinciden.' : null) ??
      (clientes.some((x) => x.documento === doc) ? `Ya existe una cuenta con ese ${d.tipo === 'Minorista' ? 'DNI' : 'RUC'}.` : null) ??
      (clientes.some((x) => x.correo.toLowerCase() === d.correo.trim().toLowerCase()) ? 'Ya existe una cuenta con ese correo.' : null);
    if (error) return { error };
    const cliente: Cliente = {
      tipo: d.tipo, nombre: d.nombre.trim(), documento: doc, correo: d.correo.trim().toLowerCase(),
      telefono: soloDigitos(d.telefono), direccion: d.direccion?.trim() || undefined,
    };
    const password_hash = await hashClave(d.clave);
    setClientes((p) => [...p, { ...cliente, password_hash }]);
    fijarCookieRol(null);
    setSesion({ tipo: 'cliente', cliente });
    return { ruta: '/' };
  }, [clientes, setClientes, setSesion]);

  const salir = useCallback(() => { fijarCookieRol(null); setSesion(null); }, [setSesion]);
  const auth = useMemo(() => ({ sesion, listo, entrar, registrar, salir }), [sesion, listo, entrar, registrar, salir]);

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
export const productoPorId = (id: number) => productos.find((p) => p.id_producto === id);
