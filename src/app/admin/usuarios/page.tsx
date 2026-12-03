'use client';
import { useMemo, useState } from 'react';
import { Icono } from '@/components/Icono';
import { BotonExcel, SelectorPeriodo } from '@/components/Periodo';
import { Titulo } from '@/components/Shell';
import { hashClave } from '@/lib/crypto';
import { locales } from '@/lib/data';
import { descargarExcel } from '@/lib/excel';
import { hojaDetalle, hojaEmpleados, hojaResumenEmpleados, hojaVentas, nombreArchivo, resumenPorEmpleado } from '@/lib/exportar';
import { diaClave, fechaCorta, kg, soles } from '@/lib/format';
import { deBaja, useProductos, useTrabajadores, useVentas } from '@/lib/hooks';
import { MODULOS, PERMISOS, type Modulo } from '@/lib/permissions';
import { useAuth } from '@/lib/providers';
import { diasPeriodo, infoPeriodo, type Periodo } from '@/lib/stats';
import type { Rol, TrabajadorFila } from '@/lib/types';
import { soloDigitos, validarClave, validarTelefono } from '@/lib/validacion';

const ROLES: Rol[] = ['administrador', 'vendedor', 'operario'];
const NOMBRE_MODULO: Record<Modulo, string> = { panel: 'Panel de control', ventas: 'Ventas', pedidos: 'Pedidos', inventario: 'Inventario', productos: 'Productos y precios', compras: 'Compras', reportes: 'Reportes', usuarios: 'Usuarios y permisos', configuracion: 'Configuración' };
const VACIO = { nombres: '', telefono: '', usuario: '', clave: '', rol: 'vendedor' as Rol, id_local: 1 };
const nombreLocal = (id: number) => locales.find((l) => l.id_local === id)?.nombre_local.split(' - ')[0] ?? '';
type Msg = { ok: boolean; t: string } | null;
type Accion = { id: string; tipo: 'baja' | 'eliminar' | 'reactivar' } | null;

export default function Usuarios() {
  const { sesion } = useAuth(); const yo = sesion?.tipo === 'trabajador' ? sesion.trabajador.id_trabajador : '';
  const [trabajadores, setTrabajadores] = useTrabajadores();
  const { ventas, detalles } = useVentas(); const { productos } = useProductos();
  const [f, setF] = useState(VACIO); const [msg, setMsg] = useState<Msg>(null);
  const [accion, setAccion] = useState<Accion>(null); const [nuevaClave, setNuevaClave] = useState('');
  const [aviso, setAviso] = useState<Msg>(null); const [verBajas, setVerBajas] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>('mes');

  const conVentas = useMemo(() => new Set(ventas.map((v) => v.id_trabajador)), [ventas]);
  const adminsActivos = trabajadores.filter((t) => t.rol === 'administrador' && !deBaja(t)).length;
  const lista = trabajadores.filter((t) => verBajas || !deBaja(t));

  // Ventas por empleado en el período elegido
  const hoy = useMemo(() => ventas.map((v) => diaClave(v.fecha_hora)).sort().at(-1)!, [ventas]);
  const info = infoPeriodo(periodo);
  const vp = useMemo(() => { const d = new Set(diasPeriodo(hoy, periodo)); return ventas.filter((v) => d.has(diaClave(v.fecha_hora))); }, [ventas, hoy, periodo]);
  const detP = useMemo(() => { const ids = new Set(vp.map((v) => v.id_venta)); return detalles.filter((d) => ids.has(d.id_venta)); }, [vp, detalles]);
  const resumen = useMemo(() => resumenPorEmpleado(vp, detP, trabajadores), [vp, detP, trabajadores]);

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    const usuario = f.usuario.trim().toLowerCase();
    const error =
      (f.nombres.trim().length < 3 ? 'Ingresa los nombres y apellidos del trabajador.' : null) ??
      validarTelefono(f.telefono) ??
      (!/^[a-z0-9._]{3,30}$/.test(usuario) ? 'El usuario debe tener de 3 a 30 caracteres: letras minúsculas, números, punto o guion bajo.' : null) ??
      (trabajadores.some((t) => t.usuario.toLowerCase() === usuario) ? 'Ese usuario ya existe (también entre los dados de baja).' : null) ??
      validarClave(f.clave);
    if (error) return setMsg({ ok: false, t: error });
    const password_hash = await hashClave(f.clave);
    setTrabajadores((p) => [...p, {
      id_trabajador: crypto.randomUUID?.() ?? `${Date.now().toString(16)}-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}`,
      id_local: f.id_local, nombres: f.nombres.trim(), telefono: soloDigitos(f.telefono), usuario, password_hash, rol: f.rol,
    }]);
    setF(VACIO); setMsg({ ok: true, t: `Trabajador "${usuario}" creado. Ya puede iniciar sesión.` });
  };

  /** Motivo por el que no se puede dar de baja / eliminar (o null si se puede). */
  const bloqueo = (t: TrabajadorFila) =>
    t.id_trabajador === yo ? 'No puedes darte de baja ni eliminarte a ti mismo.' :
      t.rol === 'administrador' && !deBaja(t) && adminsActivos <= 1 ? 'Debe quedar al menos un administrador activo.' : null;

  const confirmar = async (t: TrabajadorFila) => {
    if (!accion) return;
    if (accion.tipo === 'reactivar') {
      const err = validarClave(nuevaClave);
      if (err) return setAviso({ ok: false, t: err });
      const password_hash = await hashClave(nuevaClave);
      setTrabajadores((p) => p.map((x) => (x.id_trabajador === t.id_trabajador ? { ...x, password_hash } : x)));
      setAviso({ ok: true, t: `${t.nombres} fue reactivado. Ya puede iniciar sesión con la nueva contraseña.` });
    } else {
      const b = bloqueo(t);
      if (b) { setAccion(null); return setAviso({ ok: false, t: b }); }
      if (accion.tipo === 'baja') {
        setTrabajadores((p) => p.map((x) => (x.id_trabajador === t.id_trabajador ? { ...x, password_hash: `!${x.password_hash.replace(/^!+/, '')}` } : x)));
        setAviso({ ok: true, t: `${t.nombres} fue dado de baja: ya no puede iniciar sesión. Sus ventas siguen en los reportes.` });
      } else {
        if (conVentas.has(t.id_trabajador)) { setAccion(null); return setAviso({ ok: false, t: `${t.nombres} tiene ventas registradas: no se puede eliminar (se perdería el historial). Usa "Dar de baja".` }); }
        setTrabajadores((p) => p.filter((x) => x.id_trabajador !== t.id_trabajador));
        setAviso({ ok: true, t: `${t.nombres} fue eliminado.` });
      }
    }
    setAccion(null); setNuevaClave('');
  };

  const excelEmpleados = () => descargarExcel(nombreArchivo('empleados', info.texto.toLowerCase(), hoy), [
    hojaEmpleados(trabajadores, deBaja),
    { ...hojaResumenEmpleados(resumen, deBaja), nombre: `Ventas por empleado (${info.texto})` },
    hojaVentas(vp, detP, trabajadores),
    hojaDetalle(vp, detP, productos),
  ]);
  const excelDe = (t: TrabajadorFila) => {
    const suyas = vp.filter((v) => v.id_trabajador === t.id_trabajador); const ids = new Set(suyas.map((v) => v.id_venta));
    const det = detP.filter((d) => ids.has(d.id_venta));
    descargarExcel(nombreArchivo(`ventas_${t.usuario}`, info.texto.toLowerCase(), hoy), [
      { ...hojaResumenEmpleados(resumenPorEmpleado(suyas, det, [t]), deBaja), nombre: 'Resumen' }, hojaVentas(suyas, det, trabajadores), hojaDetalle(suyas, det, productos),
    ]);
  };

  return (
    <>
      <Titulo t="Gestión de Usuarios y Permisos" s="Tabla trabajador · en el backend la contraseña se guardará con bcrypt" />
      {aviso && <p role={aviso.ok ? 'status' : 'alert'} className={`mb-4 rounded p-2 text-sm ${aviso.ok ? 'bg-emerald-500/10 text-emerald-300' : 'bg-red-500/10 text-red-300'}`}>{aviso.t}</p>}
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          <section className="dk-card overflow-x-auto">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Trabajadores</h2>
              <label className="flex items-center gap-2 text-xs text-neutral-300"><input type="checkbox" checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} className="accent-red-600" />Mostrar dados de baja</label>
            </div>
            <table className="w-full"><caption className="sr-only">Lista de trabajadores</caption>
              <thead><tr>{['Nombre', 'Usuario', 'Rol', 'Local', 'Teléfono', 'Estado', 'Acciones'].map((h) => <th key={h} scope="col" className="dk-th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-ink-line">{lista.map((t) => {
                const baja = deBaja(t); const abierta = accion?.id === t.id_trabajador ? accion.tipo : null; const b = bloqueo(t);
                return (
                  <tr key={t.id_trabajador} className={baja ? 'opacity-70' : undefined}>
                    <td className="dk-td">{t.nombres}{t.id_trabajador === yo && <span className="ml-1 text-xs text-neutral-400">(tú)</span>}</td>
                    <td className="dk-td font-mono text-xs">{t.usuario}</td><td className="dk-td capitalize">{t.rol}</td>
                    <td className="dk-td">{nombreLocal(t.id_local)}</td><td className="dk-td whitespace-nowrap">{t.telefono}</td>
                    <td className="dk-td"><span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${baja ? 'bg-neutral-500/20 text-neutral-300' : 'bg-emerald-500/20 text-emerald-200'}`}>{baja ? 'De baja' : 'Activo'}</span></td>
                    <td className="dk-td">
                      {abierta === 'reactivar' ? (
                        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); confirmar(t); }}>
                          <input type="password" className="dk-input !w-36" placeholder="Nueva contraseña" aria-label={`Nueva contraseña para ${t.nombres}`} value={nuevaClave} onChange={(e) => setNuevaClave(e.target.value)} autoFocus autoComplete="new-password" />
                          <button type="submit" className="dk-btn !py-1.5 text-xs">Reactivar</button>
                          <button type="button" className="dk-btn-ghost !py-1.5 text-xs" onClick={() => { setAccion(null); setNuevaClave(''); }}>Cancelar</button>
                        </form>
                      ) : abierta ? (
                        <span className="flex flex-wrap items-center gap-2" role="group" aria-label={`Confirmar acción sobre ${t.nombres}`}>
                          <span className="text-xs text-red-300">{abierta === 'baja' ? '¿Dar de baja?' : '¿Eliminar definitivamente?'}</span>
                          <button type="button" className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700" onClick={() => confirmar(t)} autoFocus>Sí</button>
                          <button type="button" className="dk-btn-ghost !py-1.5 text-xs" onClick={() => setAccion(null)}>No</button>
                        </span>
                      ) : baja ? (
                        <button type="button" className="dk-btn-ghost !py-1.5 text-xs" onClick={() => { setAccion({ id: t.id_trabajador, tipo: 'reactivar' }); setAviso(null); }}>Reactivar</button>
                      ) : (
                        <span className="flex flex-wrap gap-2">
                          <button type="button" disabled={!!b} title={b ?? undefined} className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                            onClick={() => { setAccion({ id: t.id_trabajador, tipo: 'baja' }); setAviso(null); }} aria-label={`Dar de baja a ${t.nombres}`}><Icono nombre="bloquear" className="h-3.5 w-3.5" />Dar de baja</button>
                          {!conVentas.has(t.id_trabajador) && (
                            <button type="button" disabled={!!b} title={b ?? undefined} className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                              onClick={() => { setAccion({ id: t.id_trabajador, tipo: 'eliminar' }); setAviso(null); }} aria-label={`Eliminar a ${t.nombres}`}><Icono nombre="basura" className="h-3.5 w-3.5" />Eliminar</button>)}
                        </span>
                      )}
                    </td>
                  </tr>);
              })}</tbody></table>
            <p className="mt-2 text-xs text-neutral-400"><b>Dar de baja</b>: ya no puede iniciar sesión, pero sus ventas se conservan. <b>Eliminar</b>: solo para quien nunca registró ventas.</p>
          </section>

          <section className="dk-card overflow-x-auto">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h2 className="font-semibold">Ventas por empleado</h2>
              <SelectorPeriodo valor={periodo} onChange={setPeriodo} />
              <span className="ml-auto"><BotonExcel onClick={excelEmpleados} texto="Excel: empleados y sus ventas" /></span>
            </div>
            <table className="w-full"><caption className="sr-only">Ventas por empleado, {info.detalle}</caption>
              <thead><tr>{['Trabajador', 'Local', 'N.° ventas', 'Kilos', 'Total vendido', 'Ticket promedio', 'Última venta', ''].map((h, i) => <th key={i} scope="col" className="dk-th">{h || <span className="sr-only">Descargar</span>}</th>)}</tr></thead>
              <tbody className="divide-y divide-ink-line">{resumen.map((r) => (
                <tr key={r.t.id_trabajador}>
                  <td className="dk-td">{r.t.nombres}{deBaja(r.t) && <span className="ml-1 text-xs text-neutral-400">(de baja)</span>}<span className="block text-xs capitalize text-neutral-400">{r.t.rol}</span></td>
                  <td className="dk-td">{nombreLocal(r.t.id_local)}</td><td className="dk-td">{r.ventas}</td><td className="dk-td whitespace-nowrap">{kg(r.kilos)}</td>
                  <td className="dk-td whitespace-nowrap font-semibold">{soles(r.total)}</td><td className="dk-td whitespace-nowrap">{soles(r.ticket)}</td>
                  <td className="dk-td whitespace-nowrap">{r.ultima ? fechaCorta(r.ultima) : '—'}</td>
                  <td className="dk-td">{r.ventas > 0 && <button type="button" onClick={() => excelDe(r.t)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/50 px-2.5 py-1.5 text-xs text-emerald-200 hover:bg-emerald-600/10" aria-label={`Descargar en Excel las ventas de ${r.t.nombres}`}><Icono nombre="descargar" className="h-3.5 w-3.5" />Excel</button>}</td>
                </tr>))}</tbody></table>
            <p className="mt-2 text-xs text-neutral-400">{info.texto}: {info.detalle} hasta {fechaCorta(`${hoy}T12:00:00-05:00`)}.</p>
          </section>

          <form onSubmit={crear} className="dk-card" noValidate><h2 className="mb-3 font-semibold">Nuevo trabajador</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <label className="dk-label">Nombres y apellidos<input className="dk-input mt-1" value={f.nombres} onChange={(e) => setF({ ...f, nombres: e.target.value })} autoComplete="off" /></label>
              <label className="dk-label">Teléfono (9 dígitos)<input className="dk-input mt-1" inputMode="numeric" maxLength={11} value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} /></label>
              <label className="dk-label">Usuario<input className="dk-input mt-1" value={f.usuario} onChange={(e) => setF({ ...f, usuario: e.target.value })} autoComplete="off" /></label>
              <label className="dk-label">Contraseña (mín. 6)<input className="dk-input mt-1" type="password" value={f.clave} onChange={(e) => setF({ ...f, clave: e.target.value })} autoComplete="new-password" /></label>
              <label className="dk-label">Rol<select className="dk-input mt-1" value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value as Rol })}>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
              <label className="dk-label">Local<select className="dk-input mt-1" value={f.id_local} onChange={(e) => setF({ ...f, id_local: +e.target.value })}>{locales.map((l) => <option key={l.id_local} value={l.id_local}>{l.nombre_local}</option>)}</select></label>
            </div>
            {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.t}</p>}
            <button className="dk-btn mt-3"><Icono nombre="mas" className="h-4 w-4" />Crear trabajador</button>
          </form>
        </div>
        <div className="space-y-4">
          <section className="dk-card"><h2 className="mb-2 font-semibold">Resumen de roles</h2>
            {ROLES.map((r) => <div key={r} className="flex justify-between border-b border-ink-line py-2 text-sm last:border-0"><span className="capitalize">{r}</span>
              <span className="text-neutral-300">{trabajadores.filter((t) => t.rol === r && !deBaja(t)).length} activos · {trabajadores.filter((t) => t.rol === r && deBaja(t)).length} de baja</span></div>)}</section>
          <section className="dk-card"><h2 className="mb-2 font-semibold">Jerarquía de permisos</h2>
            <table className="w-full text-sm"><caption className="sr-only">Módulos permitidos por rol</caption>
              <thead><tr><th scope="col" className="dk-th">Módulo</th>{ROLES.map((r) => <th key={r} scope="col" className="dk-th text-center capitalize" title={r}>{r.slice(0, 5)}.</th>)}</tr></thead>
              <tbody className="divide-y divide-ink-line">{MODULOS.map((m) => (<tr key={m}><th scope="row" className="dk-td text-left font-normal">{NOMBRE_MODULO[m]}</th>{ROLES.map((r) => (
                <td key={r} className="dk-td text-center">{PERMISOS[r].includes(m) ? <><Icono nombre="check" className="mx-auto h-5 w-5 text-emerald-400" /><span className="sr-only">Permitido</span></> : <><span aria-hidden>—</span><span className="sr-only">Sin acceso</span></>}</td>))}</tr>))}</tbody></table>
            <p className="mt-2 text-xs text-neutral-400">Vendedor y operario usan además el Panel Operativo (/operario). La venta rápida requiere el permiso de Ventas.</p></section>
        </div>
      </div>
    </>
  );
}
