'use client';
import { useState } from 'react';
import { Titulo } from '@/components/Shell';
import { CATEGORIAS } from '@/lib/data';
import { soles } from '@/lib/format';
import { useProductos } from '@/lib/hooks';
import { comprimirImagen, MAX_MB } from '@/lib/imagen';
import type { Producto } from '@/lib/types';
import { aNumero } from '@/lib/validacion';

type Msg = { ok: boolean; t: string } | null;

/** Valida un precio en soles: > 0, hasta 2 decimales, máximo S/ 9,999.99. */
function errorPrecio(txt: string, etiqueta: string) {
  const n = aNumero(txt);
  if (!Number.isFinite(n) || n <= 0) return `${etiqueta} debe ser un número mayor a 0.`;
  if (Math.abs(Math.round(n * 100) - n * 100) > 1e-6) return `${etiqueta} admite como máximo 2 decimales.`;
  if (n > 9999.99) return `${etiqueta} no puede pasar de S/ 9,999.99.`;
  return null;
}

function FilaProducto({ p, foto }: { p: Producto; foto?: string }) {
  const { actualizarPrecios, ponerFoto } = useProductos();
  const [menor, setMenor] = useState(p.precio_menor_kg.toFixed(2));
  const [mayor, setMayor] = useState(p.precio_mayor_kg.toFixed(2));
  const [msg, setMsg] = useState<Msg>(null);
  const [subiendo, setSubiendo] = useState(false);
  const cambiado = aNumero(menor) !== p.precio_menor_kg || aNumero(mayor) !== p.precio_mayor_kg;
  const idFoto = `foto-${p.id_producto}`;

  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    const err = errorPrecio(menor, 'El precio por menor') ?? errorPrecio(mayor, 'El precio por mayor') ??
      (aNumero(mayor) > aNumero(menor) ? 'El precio por mayor no puede ser más alto que el precio por menor.' : null);
    if (err) return setMsg({ ok: false, t: err });
    actualizarPrecios(p.id_producto, aNumero(mayor), aNumero(menor));
    setMenor(aNumero(menor).toFixed(2)); setMayor(aNumero(mayor).toFixed(2));
    setMsg({ ok: true, t: `Precios guardados: ${soles(aNumero(menor))} por menor y ${soles(aNumero(mayor))} por mayor.` });
  };

  const subir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0]; e.target.value = '';
    if (!archivo) return;
    setSubiendo(true); setMsg(null);
    try {
      const err = ponerFoto(p.id_producto, await comprimirImagen(archivo));
      setMsg(err ? { ok: false, t: err } : { ok: true, t: 'Foto actualizada. Ya se ve en la tienda.' });
    } catch (x) {
      setMsg({ ok: false, t: x instanceof Error ? x.message : 'No se pudo cargar la imagen.' });
    } finally { setSubiendo(false); }
  };

  return (
    <li className="dk-card flex flex-col gap-4 sm:flex-row">
      <div className="relative h-32 w-full shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-red-700 to-red-900 sm:w-44">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {foto ? <img src={foto} alt={`Foto de ${p.nombre_corte}`} className="h-full w-full object-cover" />
          : <span className="grid h-full place-items-center text-xs text-red-100">Sin foto</span>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">{p.nombre_corte}</h2>
          <span className="rounded bg-ink-3 px-2 py-0.5 text-xs text-neutral-300">{p.categoria}</span>
        </div>
        <form onSubmit={guardar} className="mt-3 flex flex-wrap items-end gap-3" noValidate>
          <label className="dk-label">Precio por menor (S/ por kg)
            <input className="dk-input mt-1 !w-32" inputMode="decimal" value={menor} onChange={(e) => { setMenor(e.target.value); setMsg(null); }} /></label>
          <label className="dk-label">Precio por mayor (S/ por kg)
            <input className="dk-input mt-1 !w-32" inputMode="decimal" value={mayor} onChange={(e) => { setMayor(e.target.value); setMsg(null); }} /></label>
          <button type="submit" className="dk-btn" disabled={!cambiado}>Guardar precios</button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input id={idFoto} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={subir} disabled={subiendo} />
          <label htmlFor={idFoto} className={`dk-btn-ghost cursor-pointer ${subiendo ? 'opacity-50' : ''}`} tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.getElementById(idFoto)?.click(); } }}>
            {subiendo ? 'Procesando…' : foto ? 'Cambiar foto' : 'Subir foto'}
          </label>
          {foto && <button type="button" className="dk-btn-ghost" onClick={() => { ponerFoto(p.id_producto, null); setMsg({ ok: true, t: 'Foto quitada.' }); }}>Quitar foto</button>}
          <span className="text-xs text-neutral-400">JPG, PNG o WEBP · hasta {MAX_MB} MB</span>
        </div>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-2 text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.t}</p>}
      </div>
    </li>
  );
}

export default function Productos() {
  const { productos, fotos, listo } = useProductos();
  const [cat, setCat] = useState('');
  const lista = productos.filter((p) => !cat || p.categoria === cat);
  return (
    <>
      <Titulo t="Productos y Precios" s="Tabla producto · los cambios se ven al instante en la tienda y en la venta rápida" />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="dk-label">Categoría<select className="dk-input mt-1 !w-auto" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Todas</option>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <p className="text-xs text-neutral-400">Las ventas ya registradas conservan el precio con el que se vendieron.</p>
      </div>
      {listo && <ul className="space-y-3">{lista.map((p) => <FilaProducto key={p.id_producto} p={p} foto={fotos[p.id_producto]} />)}</ul>}
    </>
  );
}
