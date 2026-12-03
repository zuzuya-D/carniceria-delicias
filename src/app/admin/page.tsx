'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AreaChart, BarraH } from '@/components/Charts';
import { BotonExcel, SelectorPeriodo } from '@/components/Periodo';
import { Titulo, Vacio } from '@/components/Shell';
import { StatCard } from '@/components/StatCard';
import { HOY, locales, STOCK_BAJO_KG } from '@/lib/data';
import { descargarExcel } from '@/lib/excel';
import { hojaResumenEmpleados, hojaVentas, nombreArchivo, resumenPorEmpleado } from '@/lib/exportar';
import { diaClave, fechaCorta, kg, soles } from '@/lib/format';
import { deBaja, useCompras, usePedidos, useProductos, useStock, useTrabajadores, useVentas } from '@/lib/hooks';
import { diasPeriodo, gruposPeriodo, infoPeriodo, kgPorProducto, sum, ventasPorGrupo, type Periodo } from '@/lib/stats';

export default function Panel() {
  const { ventas, detalles } = useVentas(); const [pedidos] = usePedidos(); const { stock } = useStock(); const { productos } = useProductos();
  const [trabajadores] = useTrabajadores(); const [{ compras, camal }] = useCompras();
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  const info = infoPeriodo(periodo);
  const hoy = useMemo(() => ventas.map((v) => diaClave(v.fecha_hora)).sort().at(-1) ?? HOY, [ventas]);
  const dias = useMemo(() => new Set(diasPeriodo(hoy, periodo)), [hoy, periodo]);
  const vp = useMemo(() => ventas.filter((v) => dias.has(diaClave(v.fecha_hora))), [ventas, dias]);
  const idsP = useMemo(() => new Set(vp.map((v) => v.id_venta)), [vp]);
  const detP = useMemo(() => detalles.filter((d) => idsP.has(d.id_venta)), [detalles, idsP]);
  const serie = ventasPorGrupo(vp, gruposPeriodo(hoy, periodo, true));
  const hoyVentas = ventas.filter((v) => diaClave(v.fecha_hora) === hoy);
  const ingreso = sum(vp.map((v) => v.total_pagado));
  const cp = compras.filter((c) => dias.has(c.fecha_compra));
  const egreso = sum(cp.map((c) => c.costo_total_ganado)) + sum(camal.filter((k) => cp.some((c) => c.id_compra === k.id_compra)).map((k) => k.costo_servicio_camal));
  const top = kgPorProducto(detP, productos).slice(0, 3);
  const pend = pedidos.filter((p) => p.estado === 'Pendiente' || p.estado === 'En preparación').length;
  const criticos = stock.filter((s) => s.stock_kilos < STOCK_BAJO_KG).sort((a, b) => a.stock_kilos - b.stock_kilos);
  const nombreP = (id: number) => productos.find((x) => x.id_producto === id)?.nombre_corte;
  const nombreL = (id: number) => locales.find((x) => x.id_local === id)?.nombre_local ?? '';

  const exportar = () => {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    descargarExcel(nombreArchivo('panel_de_control', info.texto.toLowerCase(), hoy), [
      { nombre: 'Resumen', filas: [['Indicador', 'Valor'], ['Período', `${info.texto} (${info.detalle} hasta ${fechaCorta(`${hoy}T12:00:00-05:00`)})`],
        ['Ventas de hoy (S/)', r2(sum(hoyVentas.map((v) => v.total_pagado)))], ['N.° ventas de hoy', hoyVentas.length],
        ['Ingreso del período (S/)', r2(ingreso)], ['N.° ventas del período', vp.length],
        ['Egreso del período: ganado + camal (S/)', r2(egreso)], ['Resultado bruto (S/)', r2(ingreso - egreso)],
        ['Pedidos web pendientes', pend], ['Productos con stock bajo', criticos.length]] },
      { nombre: periodo === 'anio' ? 'Ventas por mes' : 'Ventas por día', filas: [[periodo === 'anio' ? 'Mes' : 'Día', 'Total (S/)'], ...serie.map((g) => [g.etiqueta, g.total])] },
      { nombre: 'Productos más vendidos', filas: [['Producto', 'Kilos'], ...kgPorProducto(detP, productos).filter((t) => t.kg > 0).map((t) => [t.producto.nombre_corte, r2(t.kg)])] },
      { nombre: 'Stock crítico', filas: [['Producto', 'Local', 'Stock (kg)', 'Estado'], ...criticos.map((s) => [nombreP(s.id_producto) ?? '', nombreL(s.id_local), s.stock_kilos, s.stock_kilos <= 0 ? 'Agotado' : 'Stock bajo'])] },
      hojaResumenEmpleados(resumenPorEmpleado(vp, detP, trabajadores), deBaja),
      hojaVentas(vp, detP, trabajadores),
    ]);
  };

  return (
    <>
      <Titulo t="Panel de Control General" s={`${info.texto} · ${info.detalle} (datos de demostración)`} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SelectorPeriodo valor={periodo} onChange={setPeriodo} />
        <span className="ml-auto"><BotonExcel onClick={exportar} texto="Descargar resumen en Excel" /></span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard titulo="Ventas de hoy" valor={soles(sum(hoyVentas.map((v) => v.total_pagado)))} nota={`${hoyVentas.length} ventas`} />
        <StatCard titulo="Pedidos pendientes" valor={String(pend)} nota="web por atender" tono={pend ? 'alerta' : 'ok'} />
        <StatCard titulo="Productos con stock bajo" valor={String(criticos.length)} nota={`menos de ${STOCK_BAJO_KG} kg por local`} tono={criticos.length ? 'alerta' : 'ok'} />
        <StatCard titulo={`Ingreso (${info.detalle})`} valor={soles(ingreso)} nota={`${vp.length} ventas · egresos ${soles(egreso)}`} tono="ok" />
      </div>
      <section className="dk-card mt-4"><h2 className="mb-2 font-semibold">{periodo === 'semana' ? 'Ventas de la semana' : periodo === 'mes' ? 'Ventas del mes' : 'Ventas del año (por mes)'}</h2>
        <AreaChart puntos={serie.map((g) => ({ x: g.etiqueta, y: g.total }))} etiquetaX={(x) => x} /></section>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="dk-card space-y-3"><h2 className="font-semibold">Producto más vendido (kg, {info.detalle})</h2>
          {top.map((t) => <BarraH key={t.producto.id_producto} etiqueta={t.producto.nombre_corte} valor={t.kg} max={top[0]?.kg ?? 1} texto={kg(t.kg)} />)}</section>
        <section className="dk-card"><h2 className="mb-3 font-semibold">Estado de inventario crítico</h2>
          {criticos.length === 0 ? <Vacio>Sin alertas de stock.</Vacio> : (
            <div className="space-y-3">{criticos.slice(0, 4).map((s) => { const n = nombreP(s.id_producto); if (!n) return null;
              return <BarraH key={s.id_stock} alerta etiqueta={`${n} · ${nombreL(s.id_local).split(' - ')[0]}`} valor={s.stock_kilos} max={STOCK_BAJO_KG} texto={kg(s.stock_kilos)} />; })}</div>)}
          <Link href="/admin/inventario" className="dk-btn-ghost mt-4 w-full">Ver todo el inventario</Link></section>
      </div>
    </>
  );
}
