'use client';
import { useMemo, useState } from 'react';
import { BarrasAgrupadas, Dona } from '@/components/Charts';
import { BotonExcel, SelectorPeriodo } from '@/components/Periodo';
import { Titulo } from '@/components/Shell';
import { StatCard } from '@/components/StatCard';
import { HOY, locales } from '@/lib/data';
import { descargarExcel } from '@/lib/excel';
import { hojaDetalle, hojaResumenEmpleados, hojaVentas, nombreArchivo, resumenPorEmpleado } from '@/lib/exportar';
import { diaClave, fechaCorta, kg, soles } from '@/lib/format';
import { deBaja, useCompras, useProductos, useTrabajadores, useVentas } from '@/lib/hooks';
import { gruposPeriodo, infoPeriodo, sum, type Periodo } from '@/lib/stats';

const r2 = (n: number) => Math.round(n * 100) / 100;

export default function Reportes() {
  const { ventas, detalles } = useVentas(); const { productos } = useProductos(); const [{ compras, camal }] = useCompras();
  const [trabajadores] = useTrabajadores();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const info = infoPeriodo(periodo);
  const hoy = useMemo(() => ventas.map((v) => diaClave(v.fecha_hora)).sort().at(-1) ?? HOY, [ventas]);
  const titulo = periodo === 'semana' ? 'por día' : periodo === 'mes' ? 'por semana' : 'por mes';

  // Ingresos (ventas) y egresos (compra de ganado + servicio de camal) por grupo del período
  const grupos = useMemo(() => {
    const porDia = new Map<string, number>();
    ventas.forEach((v) => { const k = diaClave(v.fecha_hora); porDia.set(k, (porDia.get(k) ?? 0) + v.total_pagado); });
    const egresoDia = new Map<string, number>();
    compras.forEach((c) => {
      const cam = sum(camal.filter((k) => k.id_compra === c.id_compra).map((k) => k.costo_servicio_camal));
      egresoDia.set(c.fecha_compra, (egresoDia.get(c.fecha_compra) ?? 0) + c.costo_total_ganado + cam);
    });
    return gruposPeriodo(hoy, periodo).map((g) => ({
      ...g, a: r2(sum(g.dias.map((d) => porDia.get(d) ?? 0))), b: r2(sum(g.dias.map((d) => egresoDia.get(d) ?? 0))),
    }));
  }, [ventas, compras, camal, hoy, periodo]);

  const dias = useMemo(() => new Set(grupos.flatMap((g) => g.dias)), [grupos]);
  const vp = useMemo(() => ventas.filter((v) => dias.has(diaClave(v.fecha_hora))), [ventas, dias]);
  const ids = useMemo(() => new Set(vp.map((v) => v.id_venta)), [vp]);
  const det = useMemo(() => detalles.filter((d) => ids.has(d.id_venta)), [detalles, ids]);
  const ing = sum(grupos.map((g) => g.a)), egr = sum(grupos.map((g) => g.b));
  const pagos = ['Efectivo', 'Yape'].map((m) => ({ nombre: m, valor: sum(vp.filter((v) => v.medio_pago === m).map((v) => v.total_pagado)) }));
  const porLocal = locales.map((l) => ({ nombre: l.nombre_local.split(' - ')[1] ?? l.nombre_local, valor: sum(vp.filter((v) => v.id_local === l.id_local).map((v) => v.total_pagado)) }));
  const cp = compras.filter((c) => dias.has(c.fecha_compra));
  const kilosCamal = sum(camal.filter((k) => cp.some((c) => c.id_compra === k.id_compra)).map((k) => k.kilos_obtencion_total));

  const exportar = () => descargarExcel(nombreArchivo('reporte', info.texto.toLowerCase(), hoy), [
    { nombre: 'Resumen', filas: [['Indicador', 'Valor'],
      ['Período', `${info.texto} (${info.detalle} hasta ${fechaCorta(`${hoy}T12:00:00-05:00`)})`],
      ['Ingresos (S/)', r2(ing)], ['Egresos: ganado + camal (S/)', r2(egr)], ['Margen bruto (S/)', r2(ing - egr)],
      ['Margen bruto (%)', ing ? r2(((ing - egr) / ing) * 100) : 0], ['N.° de ventas', vp.length], ['Kilos vendidos', r2(sum(det.map((d) => d.cantidad_kg)))],
      ['Cabezas de ganado compradas', sum(cp.map((c) => c.cantidad_cabezas))], ['Kilos obtenidos en camal', r2(kilosCamal)],
      ...pagos.map((p) => [`Cobrado con ${p.nombre} (S/)`, r2(p.valor)]), ...porLocal.map((l) => [`Ventas ${l.nombre} (S/)`, r2(l.valor)])] },
    { nombre: `Ingresos vs egresos ${titulo}`, filas: [['Período', 'Ingresos (S/)', 'Egresos (S/)', 'Margen (S/)'], ...grupos.map((g) => [g.etiqueta, g.a, g.b, r2(g.a - g.b)])] },
    hojaResumenEmpleados(resumenPorEmpleado(vp, det, trabajadores), deBaja),
    { nombre: 'Compras de ganado', filas: [['N.° compra', 'Fecha', 'Cabezas', 'Costo ganado (S/)', 'Costo camal (S/)', 'Kilos obtenidos', 'Costo por kilo (S/)'],
      ...cp.map((c) => { const k = camal.find((x) => x.id_compra === c.id_compra);
        return [`C-${c.id_compra}`, fechaCorta(`${c.fecha_compra}T12:00:00-05:00`), c.cantidad_cabezas, c.costo_total_ganado, k?.costo_servicio_camal ?? 0, k?.kilos_obtencion_total ?? 0,
          k ? r2((c.costo_total_ganado + k.costo_servicio_camal) / k.kilos_obtencion_total) : 0]; })] },
    hojaVentas(vp, det, trabajadores), hojaDetalle(vp, det, productos),
  ]);

  return (
    <>
      <Titulo t="Reportes y Analítica" s={`${info.texto} · ${info.detalle} · el margen es bruto (ingresos menos compra de ganado y camal)`} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SelectorPeriodo valor={periodo} onChange={setPeriodo} />
        <span className="ml-auto"><BotonExcel onClick={exportar} texto="Descargar reporte en Excel" /></span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard titulo="Ingresos" valor={soles(ing)} tono="ok" nota={`${vp.length} ventas`} />
        <StatCard titulo="Egresos (ganado + camal)" valor={soles(egr)} nota={`${cp.length} compras de ganado`} />
        <StatCard titulo="Margen bruto" valor={ing ? `${(((ing - egr) / ing) * 100).toFixed(1)} %` : '—'} nota={soles(ing - egr)} tono={ing - egr >= 0 ? 'ok' : 'alerta'} />
        <StatCard titulo="Kilos vendidos" valor={kg(sum(det.map((d) => d.cantidad_kg)))} nota={`${kg(kilosCamal)} obtenidos en camal`} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_320px]">
        <section className="dk-card"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Ingresos vs. egresos {titulo}</h2>
          <span className="flex gap-3 text-xs text-neutral-300"><span><i className="mr-1 inline-block h-2 w-2 bg-red-600" />Ingresos</span><span><i className="mr-1 inline-block h-2 w-2 bg-neutral-400" />Egresos</span></span></div>
          <BarrasAgrupadas grupos={grupos.map((g) => ({ etiqueta: g.etiqueta, a: g.a, b: g.b }))} /></section>
        <div className="space-y-4">
          <section className="dk-card"><h2 className="mb-3 font-semibold">Ventas por medio de pago</h2><Dona partes={pagos} /></section>
          <section className="dk-card"><h2 className="mb-3 font-semibold">Ventas por local</h2><Dona partes={porLocal} /></section>
        </div>
      </div>
      <p className="mt-3 text-xs text-neutral-400">El Excel incluye: resumen, ingresos vs egresos, ventas por empleado, compras de ganado, todas las ventas y su detalle.</p>
    </>
  );
}
