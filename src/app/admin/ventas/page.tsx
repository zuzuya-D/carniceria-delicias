'use client';
import { useMemo, useState } from 'react';
import { AreaChart, BarraH, Dona } from '@/components/Charts';
import { BotonExcel, SelectorPeriodo } from '@/components/Periodo';
import { Titulo, Vacio } from '@/components/Shell';
import { StatCard } from '@/components/StatCard';
import { HOY, locales } from '@/lib/data';
import { descargarExcel } from '@/lib/excel';
import { hojaDetalle, hojaVentas, nombreArchivo } from '@/lib/exportar';
import { diaClave, fechaCorta, hora, kg, soles } from '@/lib/format';
import { useProductos, useTrabajadores, useVentas } from '@/lib/hooks';
import { diasPeriodo, gruposPeriodo, infoPeriodo, ingresoPorCategoria, kgPorProducto, sum, ventasPorGrupo, type Periodo } from '@/lib/stats';
import type { TipoVenta } from '@/lib/types';

export default function Ventas() {
  const { ventas, detalles } = useVentas(); const [trabajadores] = useTrabajadores(); const { productos } = useProductos();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [local, setLocal] = useState(0); const [tipo, setTipo] = useState<'' | TipoVenta>(''); const [vendedor, setVendedor] = useState('');
  const hoy = useMemo(() => ventas.map((v) => diaClave(v.fecha_hora)).sort().at(-1) ?? HOY, [ventas]);
  const dias = useMemo(() => new Set(diasPeriodo(hoy, periodo)), [hoy, periodo]);
  const sel = useMemo(() => ventas.filter((v) => dias.has(diaClave(v.fecha_hora)) && (!local || v.id_local === local)
    && (!tipo || v.tipo_venta === tipo) && (!vendedor || v.id_trabajador === vendedor)), [ventas, dias, local, tipo, vendedor]);
  const ids = useMemo(() => new Set(sel.map((v) => v.id_venta)), [sel]);
  const det = useMemo(() => detalles.filter((d) => ids.has(d.id_venta)), [detalles, ids]);
  const total = sum(sel.map((v) => v.total_pagado)); const kgs = sum(det.map((d) => d.cantidad_kg));
  const top = kgPorProducto(det, productos).slice(0, 5);
  const serie = ventasPorGrupo(sel, gruposPeriodo(hoy, periodo, true));
  const recientes = [...sel].sort((a, b) => b.fecha_hora.localeCompare(a.fecha_hora)).slice(0, 12);
  const info = infoPeriodo(periodo);
  const conVentas = trabajadores.filter((t) => ventas.some((v) => v.id_trabajador === t.id_trabajador));

  const exportar = () => descargarExcel(nombreArchivo('ventas', info.texto.toLowerCase(), hoy), [
    { nombre: 'Resumen', filas: [['Indicador', 'Valor'], ['Período', `${info.texto} (${info.detalle} hasta ${fechaCorta(`${hoy}T12:00:00-05:00`)})`],
      ['Local', locales.find((l) => l.id_local === local)?.nombre_local ?? 'Todos'], ['Tipo de venta', tipo || 'Todos'],
      ['Vendedor', trabajadores.find((t) => t.id_trabajador === vendedor)?.nombres ?? 'Todos'],
      ['N.° de ventas', sel.length], ['Total vendido (S/)', Math.round(total * 100) / 100], ['Kilos vendidos', Math.round(kgs * 100) / 100],
      ['Ticket promedio (S/)', sel.length ? Math.round((total / sel.length) * 100) / 100 : 0]] },
    { nombre: periodo === 'anio' ? 'Por mes' : 'Por día', filas: [[periodo === 'anio' ? 'Mes' : 'Día', 'Total (S/)'], ...serie.map((g) => [g.etiqueta, g.total])] },
    hojaVentas(sel, det, trabajadores), hojaDetalle(sel, det, productos),
  ]);

  return (
    <>
      <Titulo t="Análisis Detallado de Ventas" s={`${info.texto} · ${info.detalle} · datos de demostración`} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SelectorPeriodo valor={periodo} onChange={setPeriodo} />
        <select aria-label="Local" className="dk-input !w-auto" value={local} onChange={(e) => setLocal(+e.target.value)}><option value={0}>Todos los locales</option>{locales.map((l) => <option key={l.id_local} value={l.id_local}>{l.nombre_local}</option>)}</select>
        <select aria-label="Tipo de venta" className="dk-input !w-auto" value={tipo} onChange={(e) => setTipo(e.target.value as '' | TipoVenta)}><option value="">Por mayor y por menor</option><option>Por Mayor</option><option>Por Menor</option></select>
        <select aria-label="Vendedor" className="dk-input !w-auto" value={vendedor} onChange={(e) => setVendedor(e.target.value)}><option value="">Todos los vendedores</option>{conVentas.map((t) => <option key={t.id_trabajador} value={t.id_trabajador}>{t.nombres}</option>)}</select>
        <span className="ml-auto"><BotonExcel onClick={exportar} disabled={!sel.length} /></span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard titulo={`Ventas totales (${info.detalle})`} valor={soles(total)} nota={`${sel.length} ventas`} />
        <StatCard titulo="Ventas de hoy" valor={soles(sum(sel.filter((v) => diaClave(v.fecha_hora) === hoy).map((v) => v.total_pagado)))} />
        <StatCard titulo="Ticket promedio" valor={soles(sel.length ? total / sel.length : 0)} />
        <StatCard titulo="Kilos vendidos" valor={kg(kgs)} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_320px]">
        <section className="dk-card"><h2 className="mb-2 font-semibold">{periodo === 'anio' ? 'Ventas por mes' : 'Ventas por día'}</h2>
          <AreaChart puntos={serie.map((g) => ({ x: g.etiqueta, y: g.total }))} etiquetaX={(x) => x} /></section>
        <div className="space-y-4">
          <section className="dk-card"><h2 className="mb-3 font-semibold">Ventas por categoría</h2><Dona partes={ingresoPorCategoria(det, productos).map((c) => ({ nombre: c.categoria, valor: c.total }))} /></section>
          <section className="dk-card space-y-3"><h2 className="font-semibold">Top 5 productos (kg)</h2>{top.map((t) => <BarraH key={t.producto.id_producto} etiqueta={t.producto.nombre_corte} valor={t.kg} max={top[0]?.kg ?? 1} texto={kg(t.kg)} />)}</section>
        </div>
      </div>
      <section className="dk-card mt-4 overflow-x-auto"><h2 className="mb-2 font-semibold">Ventas recientes</h2>
        {recientes.length === 0 ? <Vacio>Sin ventas para este filtro.</Vacio> : (
          <table className="w-full"><thead><tr>{['N.°', 'Fecha', 'Hora', 'Local', 'Vendedor', 'Tipo', 'Pago', 'Entrega', 'Total'].map((h) => <th key={h} scope="col" className="dk-th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-ink-line">{recientes.map((v) => (<tr key={v.id_venta}>
              <td className="dk-td">V-{String(v.id_venta).padStart(4, '0')}</td><td className="dk-td">{fechaCorta(v.fecha_hora)}</td><td className="dk-td">{hora(v.fecha_hora)}</td>
              <td className="dk-td">{locales.find((l) => l.id_local === v.id_local)?.nombre_local.split(' - ')[0]}</td><td className="dk-td">{trabajadores.find((t) => t.id_trabajador === v.id_trabajador)?.nombres.split(' ')[0] ?? '—'}</td>
              <td className="dk-td">{v.tipo_venta}</td><td className="dk-td">{v.medio_pago}</td><td className="dk-td">{v.tipo_entrega}</td><td className="dk-td text-right font-semibold">{soles(v.total_pagado)}</td></tr>))}</tbody></table>)}
        <p className="mt-2 text-xs text-neutral-400">Se muestran las 12 más recientes; el Excel incluye todas las ventas del período ({sel.length}).</p>
      </section>
    </>
  );
}
