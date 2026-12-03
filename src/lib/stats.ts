import { diaClave } from './format';
import type { DetalleVenta, Producto, Venta } from './types';

export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export function ventasPorDia(ventas: Venta[], dias: string[]) {
  const m = new Map<string, number>();
  ventas.forEach((v) => { const k = diaClave(v.fecha_hora); m.set(k, (m.get(k) ?? 0) + v.total_pagado); });
  return dias.map((d) => ({ dia: d, total: Math.round((m.get(d) ?? 0) * 100) / 100 }));
}

export function ultimosDias(hoy: string, n: number) {
  const t = new Date(`${hoy}T12:00:00-05:00`).getTime();
  return Array.from({ length: n }, (_, i) => diaClave(new Date(t - (n - 1 - i) * 86400000).toISOString()));
}

export function kgPorProducto(detalles: DetalleVenta[], productos: Producto[]) {
  const m = new Map<number, number>();
  detalles.forEach((d) => m.set(d.id_producto, (m.get(d.id_producto) ?? 0) + d.cantidad_kg));
  return productos.map((p) => ({ producto: p, kg: m.get(p.id_producto) ?? 0 })).sort((a, b) => b.kg - a.kg);
}

export function ingresoPorCategoria(detalles: DetalleVenta[], productos: Producto[]) {
  const cat = new Map(productos.map((p) => [p.id_producto, p.categoria]));
  const m = new Map<string, number>();
  detalles.forEach((d) => { const c = cat.get(d.id_producto) ?? 'Otros'; m.set(c, (m.get(c) ?? 0) + d.cantidad_kg * d.precio_unitario_kg); });
  return [...m.entries()].map(([categoria, total]) => ({ categoria, total })).sort((a, b) => b.total - a.total);
}

/* ------------------------- Períodos: semanal, mensual, anual ------------------------- */
export type Periodo = 'semana' | 'mes' | 'anio';
export const PERIODOS: { id: Periodo; texto: string; detalle: string; dias: number }[] = [
  { id: 'semana', texto: 'Semanal', detalle: 'últimos 7 días', dias: 7 },
  { id: 'mes', texto: 'Mensual', detalle: 'últimos 30 días', dias: 30 },
  { id: 'anio', texto: 'Anual', detalle: 'últimos 12 meses', dias: 366 },
];
export const infoPeriodo = (p: Periodo) => PERIODOS.find((x) => x.id === p)!;

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
/** 'YYYY-MM' → 'nov 2026' */
export const nombreMes = (clave: string) => `${MESES[+clave.slice(5, 7) - 1]} ${clave.slice(0, 4)}`;
/** 'YYYY-MM-DD' → '21 nov' */
export const nombreDia = (clave: string) => `${+clave.slice(8, 10)} ${MESES[+clave.slice(5, 7) - 1]}`;

/**
 * Días (claves YYYY-MM-DD) que cubre el período, terminando en `hoy`.
 * Anual = los 12 meses calendario hasta hoy (desde el día 1 del mes de hace 11 meses), igual en todas las pantallas.
 */
export function diasPeriodo(hoy: string, p: Periodo) {
  if (p !== 'anio') return ultimosDias(hoy, infoPeriodo(p).dias);
  const inicio = `${ultimosMeses(hoy)[0]}-01`;
  const n = Math.round((Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${inicio}T12:00:00Z`)) / 86400000) + 1;
  return ultimosDias(hoy, n);
}

/** Los 12 meses (YYYY-MM) que terminan en el mes de `hoy`. */
export function ultimosMeses(hoy: string, n = 12) {
  const [a, m] = hoy.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(a, m - 1 - (n - 1 - i), 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; });
}

export interface Grupo { clave: string; etiqueta: string; dias: string[] }
/**
 * Agrupa el período para los gráficos:
 *  semanal → 7 días · mensual → semanas de 7 días · anual → 12 meses.
 */
export function gruposPeriodo(hoy: string, p: Periodo, porDia = false): Grupo[] {
  if (p === 'anio') {
    const dias = diasPeriodo(hoy, p);
    return ultimosMeses(hoy).map((m) => ({ clave: m, etiqueta: nombreMes(m).slice(0, 3), dias: dias.filter((d) => d.startsWith(m)) }));
  }
  const dias = diasPeriodo(hoy, p);
  if (p === 'semana' || porDia) return dias.map((d) => ({ clave: d, etiqueta: p === 'semana' ? nombreDia(d) : d.slice(8), dias: [d] }));
  const grupos: Grupo[] = [];
  for (let fin = dias.length; fin > 0; fin -= 7) {
    const tramo = dias.slice(Math.max(0, fin - 7), fin);
    grupos.unshift({ clave: tramo[0], etiqueta: `${nombreDia(tramo[0])}–${nombreDia(tramo.at(-1)!)}`, dias: tramo });
  }
  return grupos;
}

/** Total vendido por grupo. */
export function ventasPorGrupo(ventas: Venta[], grupos: Grupo[]) {
  const m = new Map<string, number>();
  ventas.forEach((v) => { const k = diaClave(v.fecha_hora); m.set(k, (m.get(k) ?? 0) + v.total_pagado); });
  return grupos.map((g) => ({ ...g, total: Math.round(sum(g.dias.map((d) => m.get(d) ?? 0)) * 100) / 100 }));
}
