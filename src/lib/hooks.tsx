'use client';
// Acceso a datos del frontend. Todo se lee de Supabase a través de /api (ver src/lib/store.ts y src/lib/api.ts).
// Las funciones que cambian datos devuelven una promesa con el mensaje de error (o null si salió bien).
import { useCallback, useMemo } from 'react';
import { api, mensajeDe } from './api';
import { CATEGORIAS } from './data';
import { kg } from './format';
import { cargarPanel, cargarPublico, CONFIG_INICIAL, parchar, refrescar, useStore, type Config } from './store';
import type { DetalleVenta, MedioPago, PedidoWeb, Producto, TipoEntrega, TipoVenta, Trabajador, TrabajadorFila, Venta } from './types';
import { redondear2 } from './validacion';

export { CONFIG_INICIAL };
export type { Config };

/** Ejecuta una llamada a la API y devuelve el mensaje de error, o null si salió bien. */
async function intentar(fn: () => Promise<unknown>, recargar: 'publico' | 'todo' | 'nada' = 'todo'): Promise<string | null> {
  try { await fn(); } catch (e) { void refrescar(); return mensajeDe(e); }
  if (recargar === 'publico') await cargarPublico(); else if (recargar === 'todo') await refrescar();
  return null;
}

/** Ventas y su detalle (GET /api/panel). Registrar una venta descuenta el stock en el servidor. */
export function useVentas() {
  const s = useStore();
  const registrar = useCallback(async (v: { id_local: number; medio_pago: MedioPago; tipo_entrega: TipoEntrega; tipo_venta: TipoVenta }, items: { id_producto: number; cantidad_kg: number }[]) => {
    const r = await api.registrarVenta({ ...v, detalles: items.map((i) => ({ id_producto: i.id_producto, cantidad_kg: i.cantidad_kg })) });
    await refrescar();
    return r.id_venta;
  }, []);
  return { ventas: s.ventas as Venta[], detalles: s.detalles as DetalleVenta[], registrar, listo: s.panelListo };
}

/** Stock por local y producto (tabla stock_inventario). */
export function useStock() {
  const s = useStore();
  const stock = s.stock;
  const stockDe = useCallback((id_local: number, id_producto: number) =>
    stock.find((x) => x.id_local === id_local && x.id_producto === id_producto)?.stock_kilos ?? 0, [stock]);
  /** Suma (o resta, con kilos negativos) en un local. Se ve al instante y se confirma en el servidor. */
  const mover = useCallback(async (id_local: number, cambios: { id_producto: number; kilos: number }[]): Promise<string | null> => {
    parchar((e) => ({ stock: e.stock.map((x) => {
      if (x.id_local !== id_local) return x;
      const d = cambios.filter((c) => c.id_producto === x.id_producto).reduce((a, c) => a + c.kilos, 0);
      return d ? { ...x, stock_kilos: redondear2(x.stock_kilos + d) } : x;
    }) }));
    return intentar(() => api.moverStock(id_local, cambios), 'publico');
  }, []);
  /** Devuelve un mensaje si alguna línea supera el stock del local. */
  const faltante = useCallback((id_local: number, lineas: { id_producto: number; kg: number }[]) => {
    for (const l of lineas) {
      const disp = stockDe(id_local, l.id_producto);
      if (l.kg > disp) {
        const p = s.productos.find((x) => x.id_producto === l.id_producto);
        return `Stock insuficiente de ${p?.nombre_corte ?? 'producto'}: pides ${kg(l.kg)} y en el local hay ${kg(Math.max(0, disp))}.`;
      }
    }
    return null;
  }, [stockDe, s.productos]);
  return { stock, stockDe, mover, faltante, listo: s.publicoListo };
}

/** Catálogo con precios y fotos (GET /api/publico). */
export function useProductos() {
  const s = useStore();
  const lista = s.productos;
  const porId = useCallback((id: number) => lista.find((p) => p.id_producto === id), [lista]);
  const actualizarPrecios = useCallback((id: number, mayor: number, menor: number): Promise<string | null> => {
    parchar((e) => ({ productos: e.productos.map((p) => (p.id_producto === id ? { ...p, precio_mayor_kg: redondear2(mayor), precio_menor_kg: redondear2(menor) } : p)) }));
    return intentar(() => api.precios(id, mayor, menor), 'publico');
  }, []);
  /** Guarda (o quita, con null) la foto. */
  const ponerFoto = useCallback((id: number, dataUrl: string | null) => intentar(() => api.foto(id, dataUrl), 'publico'), []);
  /** Crea el producto (con stock 0 kg en cada local) y, si hay, su foto. */
  const agregar = useCallback(async (datos: Omit<Producto, 'id_producto'>, foto?: string | null): Promise<string | null> => {
    try {
      const p = await api.crearProducto(datos);
      if (foto) { try { await api.foto(p.id_producto, foto); } catch (e) { await refrescar(); return `El producto se creó, pero la foto no se guardó: ${mensajeDe(e)}`; } }
    } catch (e) { return mensajeDe(e); }
    await refrescar();
    return null;
  }, []);
  /** Solo administrador. No se puede borrar un producto con ventas ni uno en un pedido sin entregar. */
  const eliminar = useCallback((id: number) => intentar(() => api.eliminarProducto(id), 'todo'), []);
  const categorias = useMemo(() => [...new Set([...CATEGORIAS, ...lista.map((p) => p.categoria)])], [lista]);
  return { productos: lista, categorias, fotos: s.fotos, porId, actualizarPrecios, ponerFoto, agregar, eliminar, listo: s.publicoListo };
}

/** Compras de ganado y proceso de camal (solo las ve el administrador). */
export function useCompras() {
  const s = useStore();
  const datos = useMemo(() => ({ compras: s.compras, camal: s.camal }), [s.compras, s.camal]);
  const registrar = useCallback((d: { fecha: string; cabezas: number; costo: number; camal: number; kilos: number }) => intentar(() => api.crearCompra(d), 'todo'), []);
  return [datos, registrar] as const;
}

/** Pedidos web (tabla pedido_web). */
export const usePedidos = () => { const s = useStore(); return [s.pedidos as PedidoWeb[]] as const; };
export const crearPedido = async (b: Parameters<typeof api.crearPedido>[0]): Promise<{ id: string } | { error: string }> => {
  try { const p = await api.crearPedido(b); await cargarPublico(); return { id: p.id }; } catch (e) { return { error: mensajeDe(e) }; }
};

/** Trabajador dado de baja: su password_hash empieza con "!" (no puede iniciar sesión, conserva su historial). */
export const deBaja = (t: { password_hash?: string }) => !!t.password_hash?.startsWith('!');

/** Trabajadores (sin contraseñas: el servidor solo indica si están de baja). */
export function useTrabajadores() {
  const s = useStore();
  return [s.trabajadores as TrabajadorFila[]] as const;
}
export const crearTrabajador = (d: Parameters<typeof api.crearTrabajador>[0]) => intentar(() => api.crearTrabajador(d), 'todo');
export const accionTrabajador = (id: string, accion: 'baja' | 'reactivar' | 'eliminar', clave?: string) => intentar(() => api.accionTrabajador(id, accion, clave), 'todo');

/** Configuración de la tienda (tabla configuracion). */
export function useConfig() {
  const s = useStore();
  const set = useCallback((c: Config) => { parchar({ config: c }); void intentar(() => api.guardarConfig(c), 'publico'); }, []);
  return [s.config, set] as const;
}

/**
 * Flujo de estados de un pedido web, validado en el servidor:
 *  Pendiente → En preparación: verifica y descuenta el stock del local.
 *  → Enviado (solo Delivery) → Entregado: registra la venta y su detalle con el trabajador que lo cierra.
 */
export function useFlujoPedidos(trabajador: Trabajador | null) {
  const s = useStore();
  const avanzar = useCallback(async (id: string): Promise<string | null> => {
    if (!trabajador) return 'Inicia sesión como trabajador.';
    return intentar(() => api.avanzarPedido(id), 'todo');
  }, [trabajador]);
  return { pedidos: s.pedidos as PedidoWeb[], avanzar, listo: s.panelListo };
}

export { cargarPanel };
