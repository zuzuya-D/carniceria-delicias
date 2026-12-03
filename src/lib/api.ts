// Cliente de la API (rutas /api de este mismo proyecto Next.js, que hablan con Supabase).
// La sesión viaja en una cookie httpOnly: el navegador nunca ve el token ni las contraseñas.
import type { Cliente, DetalleVenta, MedioPago, PedidoWeb, Producto, Rol, StockInventario, TipoEntrega, TipoVenta, Trabajador, TrabajadorFila } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function pedir<T>(ruta: string, init: RequestInit & { cuerpo?: unknown } = {}): Promise<T> {
  const { cuerpo, ...resto } = init;
  let res: Response;
  try {
    res = await fetch(ruta, {
      cache: 'no-store', ...resto,
      headers: { ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...resto.headers },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    });
  } catch { throw new ApiError(0, 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.'); }
  if (!res.ok) {
    const c = (await res.json().catch(() => null)) as { mensaje?: string } | null;
    throw new ApiError(res.status, c?.mensaje ?? `Error ${res.status}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** Convierte un error de la API en un mensaje para mostrar. */
export const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error inesperado.');

export type SesionApi = { tipo: 'trabajador'; trabajador: Trabajador } | { tipo: 'cliente'; cliente: Cliente };
export interface DatosPublicos {
  locales: { id_local: number; nombre_local: string; direccion: string }[]; productos: Producto[]; fotos: Record<number, string>;
  stock: StockInventario[]; config: { ventaOnline: boolean; delivery: boolean; yape: boolean; efectivo: boolean; tiempoMax: number };
}
export interface DatosPanel {
  ventas: import('./types').Venta[]; detalles: DetalleVenta[]; trabajadores: TrabajadorFila[]; pedidos: PedidoWeb[];
  compras: import('./types').CompraGanado[]; camal: import('./types').ProcesoCamal[];
}

export const api = {
  me: () => pedir<{ sesion: SesionApi | null }>('/api/auth/me'),
  login: (identificador: string, clave: string) => pedir<{ sesion: SesionApi; ruta: string }>('/api/auth/login', { method: 'POST', cuerpo: { identificador, clave } }),
  registro: (d: unknown) => pedir<{ sesion: SesionApi; ruta: string }>('/api/auth/registro', { method: 'POST', cuerpo: d }),
  logout: () => pedir<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  publico: () => pedir<DatosPublicos>('/api/publico'),
  panel: () => pedir<DatosPanel>('/api/panel'),
  registrarVenta: (b: { id_local: number; medio_pago: MedioPago; tipo_entrega: TipoEntrega; tipo_venta: TipoVenta; detalles: { id_producto: number; cantidad_kg: number }[] }) =>
    pedir<{ id_venta: number; total: number }>('/api/ventas', { method: 'POST', cuerpo: b }),
  moverStock: (id_local: number, cambios: { id_producto: number; kilos: number }[]) =>
    pedir<StockInventario[]>('/api/stock', { method: 'PATCH', cuerpo: { id_local, cambios } }),
  crearProducto: (p: Omit<Producto, 'id_producto'>) => pedir<Producto>('/api/productos', { method: 'POST', cuerpo: p }),
  precios: (id: number, precio_mayor_kg: number, precio_menor_kg: number) => pedir<void>(`/api/productos/${id}`, { method: 'PATCH', cuerpo: { precio_mayor_kg, precio_menor_kg } }),
  eliminarProducto: (id: number) => pedir<void>(`/api/productos/${id}`, { method: 'DELETE' }),
  foto: (id: number, foto: string | null) => pedir<void>(`/api/productos/${id}/foto`, { method: 'PUT', cuerpo: { foto } }),
  crearCompra: (d: { fecha: string; cabezas: number; costo: number; camal: number; kilos: number }) => pedir<unknown>('/api/compras', { method: 'POST', cuerpo: d }),
  crearTrabajador: (d: { nombres: string; telefono: string; usuario: string; clave: string; rol: Rol; id_local: number }) => pedir<TrabajadorFila>('/api/trabajadores', { method: 'POST', cuerpo: d }),
  accionTrabajador: (id: string, accion: 'baja' | 'reactivar' | 'eliminar', clave?: string) => pedir<void>(`/api/trabajadores/${id}`, { method: 'POST', cuerpo: { accion, clave } }),
  crearPedido: (b: { id_local: number; tipo_entrega: TipoEntrega; direccion?: string; medio_pago: MedioPago; items: { id_producto: number; cantidad_kg: number }[] }) =>
    pedir<PedidoWeb>('/api/pedidos', { method: 'POST', cuerpo: b }),
  avanzarPedido: (id: string) => pedir<PedidoWeb>(`/api/pedidos/${encodeURIComponent(id)}/avanzar`, { method: 'POST' }),
  guardarConfig: (c: unknown) => pedir<unknown>('/api/configuracion', { method: 'PUT', cuerpo: c }),
};
