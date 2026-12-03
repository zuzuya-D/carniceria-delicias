'use client';
import { useState } from 'react';
import { Icono } from '@/components/Icono';
import { Titulo } from '@/components/Shell';
import { soles } from '@/lib/format';
import { useProductos } from '@/lib/hooks';
import { comprimirImagen, MAX_MB } from '@/lib/imagen';
import { useAuth } from '@/lib/providers';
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
const errorPrecios = (menor: string, mayor: string) =>
  errorPrecio(menor, 'El precio por menor') ?? errorPrecio(mayor, 'El precio por mayor') ??
  (aNumero(mayor) > aNumero(menor) ? 'El precio por mayor no puede ser más alto que el precio por menor.' : null);

/** Botón accesible que abre el selector de archivos de imagen. */
function BotonFoto({ id, texto, disabled, onArchivo }: { id: string; texto: string; disabled?: boolean; onArchivo: (f: File) => void }) {
  return (
    <>
      <input id={id} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={disabled}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onArchivo(f); }} />
      <label htmlFor={id} tabIndex={0} className={`dk-btn-ghost cursor-pointer ${disabled ? 'opacity-50' : ''}`}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.getElementById(id)?.click(); } }}>
        <Icono nombre="imagen" className="h-4 w-4" />{texto}
      </label>
    </>
  );
}

/* ------------------------------ Nuevo producto ------------------------------ */
function NuevoProducto({ onCerrar }: { onCerrar: () => void }) {
  const { productos, categorias, agregar } = useProductos();
  const [f, setF] = useState({ nombre: '', categoria: '', menor: '', mayor: '' });
  const [foto, setFoto] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [procesando, setProcesando] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => { setF({ ...f, [k]: e.target.value }); setMsg(null); };

  const elegirFoto = async (archivo: File) => {
    setProcesando(true);
    try { setFoto(await comprimirImagen(archivo)); setMsg(null); }
    catch (x) { setMsg({ ok: false, t: x instanceof Error ? x.message : 'No se pudo cargar la imagen.' }); }
    finally { setProcesando(false); }
  };

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (procesando) return;
    const nombre = f.nombre.trim().replace(/\s+/g, ' '); const categoria = f.categoria.trim().replace(/\s+/g, ' ');
    const err =
      (nombre.length < 3 ? 'Escribe el nombre del corte (mínimo 3 letras).' : null) ??
      (nombre.length > 100 ? 'El nombre no puede pasar de 100 caracteres.' : null) ??
      (productos.some((p) => p.nombre_corte.toLowerCase() === nombre.toLowerCase()) ? `Ya existe un producto llamado "${nombre}".` : null) ??
      (!categoria ? 'Elige o escribe una categoría.' : null) ??
      (categoria.length > 50 ? 'La categoría no puede pasar de 50 caracteres.' : null) ??
      errorPrecios(f.menor, f.mayor);
    if (err) return setMsg({ ok: false, t: err });
    const cat = categorias.find((c) => c.toLowerCase() === categoria.toLowerCase()) ?? categoria;
    setProcesando(true);
    const errServidor = await agregar({ nombre_corte: nombre, categoria: cat, precio_menor_kg: aNumero(f.menor), precio_mayor_kg: aNumero(f.mayor) }, foto);
    setProcesando(false);
    if (errServidor?.startsWith('El producto se creó')) { setF({ nombre: '', categoria: '', menor: '', mayor: '' }); setFoto(null); return setMsg({ ok: false, t: errServidor }); }
    if (errServidor) return setMsg({ ok: false, t: errServidor });
    setF({ nombre: '', categoria: '', menor: '', mayor: '' }); setFoto(null);
    setMsg({ ok: true, t: `"${nombre}" agregado a la tienda con stock 0 kg en ambos locales. Añade stock en Inventario.` });
  };

  return (
    <form onSubmit={crear} className="dk-card mb-4" noValidate aria-labelledby="t-nuevo">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="t-nuevo" className="font-semibold">Nuevo producto</h2>
        <button type="button" onClick={onCerrar} aria-label="Cerrar formulario de nuevo producto" className="rounded p-1 text-neutral-300 hover:bg-ink-3"><Icono nombre="cerrar" /></button>
      </div>
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="relative grid h-32 w-full shrink-0 place-items-center overflow-hidden rounded-lg bg-gradient-to-br from-red-700 to-red-900 lg:w-44">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {foto ? <img src={foto} alt="Vista previa de la foto" className="h-full w-full object-cover" /> : <span className="text-xs text-red-100">Sin foto</span>}
        </div>
        <div className="grid flex-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="dk-label">Nombre del corte<input className="dk-input mt-1" value={f.nombre} onChange={set('nombre')} maxLength={100} placeholder="Ej. Asado de tira" /></label>
          <label className="dk-label">Categoría<input className="dk-input mt-1" value={f.categoria} onChange={set('categoria')} list="lista-categorias" maxLength={50} placeholder="Elige o escribe una" />
            <datalist id="lista-categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist></label>
          <label className="dk-label">Precio por menor (S/ por kg)<input className="dk-input mt-1" inputMode="decimal" value={f.menor} onChange={set('menor')} placeholder="0.00" /></label>
          <label className="dk-label">Precio por mayor (S/ por kg)<input className="dk-input mt-1" inputMode="decimal" value={f.mayor} onChange={set('mayor')} placeholder="0.00" /></label>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-4">
            <BotonFoto id="foto-nuevo" texto={procesando ? 'Procesando…' : foto ? 'Cambiar foto' : 'Subir foto (opcional)'} disabled={procesando} onArchivo={elegirFoto} />
            {foto && <button type="button" className="dk-btn-ghost" onClick={() => setFoto(null)}>Quitar foto</button>}
            <button type="submit" className="dk-btn ml-auto" disabled={procesando}><Icono nombre="mas" className="h-4 w-4" />Agregar producto</button>
          </div>
        </div>
      </div>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.t}</p>}
    </form>
  );
}

/* ------------------------------ Fila de producto ------------------------------ */
function FilaProducto({ p, foto, esAdmin, onEliminado }: { p: Producto; foto?: string; esAdmin: boolean; onEliminado: (m: string) => void }) {
  const { actualizarPrecios, ponerFoto, eliminar } = useProductos();
  const [menor, setMenor] = useState(p.precio_menor_kg.toFixed(2));
  const [mayor, setMayor] = useState(p.precio_mayor_kg.toFixed(2));
  const [msg, setMsg] = useState<Msg>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const cambiado = aNumero(menor) !== p.precio_menor_kg || aNumero(mayor) !== p.precio_mayor_kg;

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = errorPrecios(menor, mayor);
    if (err) return setMsg({ ok: false, t: err });
    const errSrv = await actualizarPrecios(p.id_producto, aNumero(mayor), aNumero(menor));
    if (errSrv) return setMsg({ ok: false, t: errSrv });
    setMenor(aNumero(menor).toFixed(2)); setMayor(aNumero(mayor).toFixed(2));
    setMsg({ ok: true, t: `Precios guardados: ${soles(aNumero(menor))} por menor y ${soles(aNumero(mayor))} por mayor.` });
  };
  const subir = async (archivo: File) => {
    setSubiendo(true); setMsg(null);
    try {
      const err = await ponerFoto(p.id_producto, await comprimirImagen(archivo));
      setMsg(err ? { ok: false, t: err } : { ok: true, t: 'Foto actualizada. Ya se ve en la tienda.' });
    } catch (x) {
      setMsg({ ok: false, t: x instanceof Error ? x.message : 'No se pudo cargar la imagen.' });
    } finally { setSubiendo(false); }
  };
  const borrar = async () => {
    const err = await eliminar(p.id_producto);
    setConfirmar(false);
    if (err) setMsg({ ok: false, t: err }); else onEliminado(`"${p.nombre_corte}" fue eliminado de la tienda y del inventario.`);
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
          <BotonFoto id={`foto-${p.id_producto}`} texto={subiendo ? 'Procesando…' : foto ? 'Cambiar foto' : 'Subir foto'} disabled={subiendo} onArchivo={subir} />
          {foto && <button type="button" className="dk-btn-ghost" onClick={async () => { const e = await ponerFoto(p.id_producto, null); setMsg(e ? { ok: false, t: e } : { ok: true, t: 'Foto quitada.' }); }}>Quitar foto</button>}
          <span className="text-xs text-neutral-400">JPG, PNG o WEBP · hasta {MAX_MB} MB</span>
          {esAdmin && (confirmar ? (
            <span className="ml-auto flex items-center gap-2" role="group" aria-label={`Confirmar eliminación de ${p.nombre_corte}`}>
              <span className="text-sm text-red-300">¿Eliminar este producto?</span>
              <button type="button" className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700" onClick={borrar} autoFocus>Sí, eliminar</button>
              <button type="button" className="dk-btn-ghost" onClick={() => setConfirmar(false)}>Cancelar</button>
            </span>
          ) : (
            <button type="button" className="ml-auto inline-flex items-center gap-2 rounded-lg border border-red-500/40 px-3 py-2 text-sm font-medium text-red-300 hover:bg-red-500/10"
              onClick={() => { setConfirmar(true); setMsg(null); }} aria-label={`Eliminar ${p.nombre_corte}`}>
              <Icono nombre="basura" className="h-4 w-4" />Eliminar
            </button>
          ))}
        </div>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-2 text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.t}</p>}
      </div>
    </li>
  );
}

export default function Productos() {
  const { sesion } = useAuth();
  const esAdmin = sesion?.tipo === 'trabajador' && sesion.trabajador.rol === 'administrador';
  const { productos, categorias, fotos, listo } = useProductos();
  const [cat, setCat] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const [aviso, setAviso] = useState('');
  const lista = productos.filter((p) => !cat || p.categoria === cat);
  return (
    <>
      <Titulo t="Productos y Precios" s="Tabla producto · los cambios se ven al instante en la tienda y en la venta rápida" />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="dk-label">Categoría<select className="dk-input mt-1 !w-auto" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Todas</option>{categorias.map((c) => <option key={c}>{c}</option>)}</select></label>
        <p className="text-xs text-neutral-400">{productos.length} productos · las ventas ya registradas conservan su precio.{!esAdmin && ' Solo el administrador puede eliminar productos.'}</p>
        {!nuevo && <button type="button" className="dk-btn ml-auto" onClick={() => setNuevo(true)}><Icono nombre="mas" className="h-4 w-4" />Nuevo producto</button>}
      </div>
      {nuevo && <NuevoProducto onCerrar={() => setNuevo(false)} />}
      {aviso && <p role="status" className="mb-3 rounded bg-emerald-500/10 p-2 text-sm text-emerald-300">{aviso}</p>}
      {listo && <ul className="space-y-3">{lista.map((p) => (
        <FilaProducto key={p.id_producto} p={p} foto={fotos[p.id_producto]} esAdmin={esAdmin} onEliminado={setAviso} />))}</ul>}
    </>
  );
}
