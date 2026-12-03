// Arma las hojas de Excel que se descargan desde el panel.
import { locales } from './data';
import type { Hoja } from './excel';
import { fechaCorta, hora } from './format';
import { sum } from './stats';
import type { DetalleVenta, Producto, Trabajador, Venta } from './types';

const r2 = (n: number) => Math.round(n * 100) / 100;
const nombreLocal = (id: number) => locales.find((l) => l.id_local === id)?.nombre_local ?? `Local ${id}`;

/** Hoja "Ventas": una fila por venta (tabla venta + kilos y vendedor). */
export function hojaVentas(ventas: Venta[], detalles: DetalleVenta[], trabajadores: Trabajador[]): Hoja {
  const kilos = new Map<number, number>();
  detalles.forEach((d) => kilos.set(d.id_venta, (kilos.get(d.id_venta) ?? 0) + d.cantidad_kg));
  const filas = [...ventas].sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora)).map((v) => [
    `V-${String(v.id_venta).padStart(4, '0')}`, fechaCorta(v.fecha_hora), hora(v.fecha_hora), nombreLocal(v.id_local),
    trabajadores.find((t) => t.id_trabajador === v.id_trabajador)?.nombres ?? 'Trabajador eliminado',
    v.tipo_venta, v.tipo_entrega, v.medio_pago, r2(kilos.get(v.id_venta) ?? 0), r2(v.total_pagado),
  ]);
  return {
    nombre: 'Ventas',
    filas: [['N.° venta', 'Fecha', 'Hora', 'Local', 'Vendedor', 'Tipo de venta', 'Entrega', 'Medio de pago', 'Kilos', 'Total (S/)'], ...filas,
      ['', '', '', '', '', '', '', 'TOTAL', r2(sum(filas.map((f) => f[8] as number))), r2(sum(filas.map((f) => f[9] as number)))]],
  };
}

/** Hoja "Detalle": una fila por producto vendido (tabla detalle_venta). */
export function hojaDetalle(ventas: Venta[], detalles: DetalleVenta[], productos: Producto[]): Hoja {
  const porId = new Map(ventas.map((v) => [v.id_venta, v]));
  const filas = detalles.filter((d) => porId.has(d.id_venta)).map((d) => {
    const v = porId.get(d.id_venta)!; const p = productos.find((x) => x.id_producto === d.id_producto);
    return [`V-${String(d.id_venta).padStart(4, '0')}`, fechaCorta(v.fecha_hora), p?.nombre_corte ?? `Producto ${d.id_producto}`, p?.categoria ?? '',
      r2(d.cantidad_kg), r2(d.precio_unitario_kg), r2(d.cantidad_kg * d.precio_unitario_kg)];
  });
  return { nombre: 'Detalle', filas: [['N.° venta', 'Fecha', 'Producto', 'Categoría', 'Kilos', 'Precio por kg (S/)', 'Subtotal (S/)'], ...filas] };
}

export interface ResumenEmpleado<T extends Trabajador = Trabajador> { t: T; ventas: number; total: number; kilos: number; ticket: number; ultima?: string }

/** Totales por trabajador en las ventas dadas. */
export function resumenPorEmpleado<T extends Trabajador>(ventas: Venta[], detalles: DetalleVenta[], trabajadores: T[]): ResumenEmpleado<T>[] {
  const ids = new Map<string, Venta[]>();
  ventas.forEach((v) => ids.set(v.id_trabajador, [...(ids.get(v.id_trabajador) ?? []), v]));
  const kilosVenta = new Map<number, number>();
  detalles.forEach((d) => kilosVenta.set(d.id_venta, (kilosVenta.get(d.id_venta) ?? 0) + d.cantidad_kg));
  return trabajadores.map((t) => {
    const vs = ids.get(t.id_trabajador) ?? []; const total = sum(vs.map((v) => v.total_pagado));
    return { t, ventas: vs.length, total: r2(total), kilos: r2(sum(vs.map((v) => kilosVenta.get(v.id_venta) ?? 0))),
      ticket: vs.length ? r2(total / vs.length) : 0, ultima: vs.map((v) => v.fecha_hora).sort().at(-1) };
  }).sort((a, b) => b.total - a.total);
}

/** Hoja "Ventas por empleado". */
export function hojaResumenEmpleados<T extends Trabajador>(resumen: ResumenEmpleado<T>[], baja: (t: T) => boolean): Hoja {
  return {
    nombre: 'Ventas por empleado',
    filas: [['Trabajador', 'Usuario', 'Rol', 'Local', 'Estado', 'N.° ventas', 'Kilos vendidos', 'Total vendido (S/)', 'Ticket promedio (S/)', 'Última venta'],
      ...resumen.map((r) => [r.t.nombres, r.t.usuario, r.t.rol, nombreLocal(r.t.id_local), baja(r.t) ? 'De baja' : 'Activo',
        r.ventas, r.kilos, r.total, r.ticket, r.ultima ? fechaCorta(r.ultima) : '—'])],
  };
}

/** Hoja "Empleados": lista del personal (sin contraseñas). */
export function hojaEmpleados<T extends Trabajador>(trabajadores: T[], baja: (t: T) => boolean): Hoja {
  return {
    nombre: 'Empleados',
    filas: [['Nombres', 'Usuario', 'Rol', 'Local', 'Teléfono', 'Estado'],
      ...trabajadores.map((t) => [t.nombres, t.usuario, t.rol, nombreLocal(t.id_local), t.telefono, baja(t) ? 'De baja' : 'Activo'])],
  };
}

/** Nombre de archivo con fecha: ventas_semanal_2026-11-21.xlsx */
export const nombreArchivo = (base: string, periodo: string, hoy: string) => `${base}_${periodo}_${hoy}.xlsx`;
