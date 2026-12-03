// Lógica de negocio contra PostgreSQL (Supabase). Las rutas /api son capas finas sobre estas funciones.
import bcrypt from 'bcryptjs';
import { siguienteEstado } from '../pedidos';
import { PERMISOS } from '../permissions';
import type { Claims } from './sesion';
import type { Db } from './db';
import type {
  Cliente, CompraGanado, DetalleVenta, EstadoPedido, Local, MedioPago, PedidoWeb, ProcesoCamal, Producto, Rol, StockInventario,
  TipoEntrega, TipoVenta, Trabajador, Venta,
} from '../types';
import { redondear2, soloDigitos, validarClave, validarCorreo, validarDni, validarRuc, validarTelefono } from '../validacion';

export class ErrorApi extends Error { constructor(public status: number, message: string) { super(message); } }
const falla = (status: number, m: string): never => { throw new ErrorApi(status, m); };

export interface Config { ventaOnline: boolean; delivery: boolean; yape: boolean; efectivo: boolean; tiempoMax: number }
const CONFIG_INICIAL: Config = { ventaOnline: true, delivery: true, yape: true, efectivo: true, tiempoMax: 45 };
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : String(d));
const dia = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
const kg = (n: number) => `${new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(n)} kg`;

/* ------------------------------ permisos ------------------------------ */
export function exigirPersonal(ses: Claims | null, modulo?: (typeof PERMISOS)['administrador'][number]): Claims & { rol: Rol } {
  if (!ses || ses.rol === 'cliente') return falla(401, 'Inicia sesión como personal de la carnicería.');
  if (modulo && !PERMISOS[ses.rol].includes(modulo)) return falla(403, 'No tienes permiso para esta acción.');
  return ses as Claims & { rol: Rol };
}
export const exigirAdmin = (ses: Claims | null) => {
  const s = exigirPersonal(ses);
  if (s.rol !== 'administrador') falla(403, 'Solo el administrador puede hacer esto.');
  return s;
};
/** El personal que no es administrador solo opera en su propio local. */
const exigirLocal = (s: Claims, id_local: number) => {
  if (s.rol !== 'administrador' && s.id_local !== id_local) falla(403, 'Solo puedes operar en tu propio local.');
};

/* ------------------------------- lecturas ------------------------------ */
export async function leerConfig(db: Db): Promise<Config> {
  const r = await db.query<{ datos: Config }>('SELECT datos FROM configuracion WHERE id = 1');
  return { ...CONFIG_INICIAL, ...(r.rows[0]?.datos ?? {}) };
}

export async function publico(db: Db) {
  const [locales, productos, stock, config] = await Promise.all([
    db.query<Local>('SELECT id_local, nombre_local, direccion FROM local ORDER BY id_local'),
    db.query<Producto & { foto: string | null; fl: number }>(
      'SELECT id_producto, nombre_corte, categoria, precio_mayor_kg, precio_menor_kg, (foto IS NOT NULL) AS tiene_foto, COALESCE(length(foto),0) AS fl FROM producto ORDER BY id_producto'),
    db.query<StockInventario>('SELECT id_stock, id_local, id_producto, stock_kilos FROM stock_inventario ORDER BY id_stock'),
    leerConfig(db),
  ]);
  const fotos: Record<number, string> = {};
  const lista = productos.rows.map((p) => {
    const { tiene_foto, fl, ...resto } = p as unknown as Producto & { tiene_foto: boolean; fl: number };
    if (tiene_foto) fotos[p.id_producto] = `/api/foto/${p.id_producto}?v=${fl}`;
    return resto as Producto;
  });
  return { locales: locales.rows, productos: lista, fotos, stock: stock.rows, config };
}

const filaPedido = (r: Record<string, unknown>): PedidoWeb => ({
  id: r.id as string, fecha_hora: iso(r.fecha_hora), cliente: r.cliente as string, documento: r.documento as string,
  telefono: r.telefono as string, id_local: r.id_local as number, tipo_entrega: r.tipo_entrega as TipoEntrega,
  direccion: (r.direccion as string | null) ?? undefined, medio_pago: r.medio_pago as MedioPago, tipo_venta: r.tipo_venta as TipoVenta,
  items: r.items as PedidoWeb['items'], total: r.total as number, estado: r.estado as EstadoPedido,
  id_venta: (r.id_venta as number | null) ?? undefined, stock_descontado: r.stock_descontado as boolean,
});

export async function panel(db: Db, ses: Claims | null) {
  const s = exigirPersonal(ses);
  const admin = s.rol === 'administrador';
  const [ventas, detalles, trabajadores, pedidos, compras, camal] = await Promise.all([
    db.query<Venta>('SELECT id_venta, id_local, id_trabajador, fecha_hora, medio_pago, tipo_entrega, tipo_venta, total_pagado FROM venta ORDER BY id_venta'),
    db.query<DetalleVenta>('SELECT id_detalle, id_venta, id_producto, cantidad_kg, precio_unitario_kg FROM detalle_venta ORDER BY id_detalle'),
    db.query<Trabajador & { baja: boolean }>("SELECT id_trabajador, id_local, nombres, telefono, usuario, rol, (left(password_hash,1) = '!') AS baja FROM trabajador ORDER BY nombres"),
    db.query('SELECT * FROM pedido_web ORDER BY fecha_hora DESC'),
    admin ? db.query<CompraGanado>('SELECT id_compra, fecha_compra, cantidad_cabezas, costo_total_ganado FROM compra_ganado ORDER BY id_compra') : Promise.resolve({ rows: [] }),
    admin ? db.query<ProcesoCamal>('SELECT id_camal, id_compra, costo_servicio_camal, kilos_obtencion_total FROM proceso_camal ORDER BY id_camal') : Promise.resolve({ rows: [] }),
  ]);
  return {
    ventas: ventas.rows.map((v) => ({ ...v, fecha_hora: iso(v.fecha_hora) })),
    detalles: detalles.rows,
    trabajadores: trabajadores.rows.map(({ baja, ...t }) => ({ ...t, password_hash: baja ? '!' : '' })),
    pedidos: pedidos.rows.map(filaPedido).filter((p) => admin || p.id_local === s.id_local),
    compras: (compras.rows as CompraGanado[]).map((c) => ({ ...c, fecha_compra: dia(c.fecha_compra) })),
    camal: camal.rows,
  };
}

/* --------------------------- autenticación ---------------------------- */
export type SesionApi =
  | { tipo: 'trabajador'; trabajador: Trabajador }
  | { tipo: 'cliente'; cliente: Cliente };

export async function login(db: Db, identificador: string, clave: string): Promise<{ sesion: SesionApi; claims: Claims; ruta?: never }> {
  const ident = identificador.trim().toLowerCase();
  if (!ident || !clave) return falla(400, 'Ingresa tu correo, DNI/RUC o usuario, y tu contraseña.');
  const t = (await db.query<Trabajador & { password_hash: string }>('SELECT * FROM trabajador WHERE lower(usuario) = $1', [ident])).rows[0];
  if (t) {
    if (t.password_hash.startsWith('!')) return falla(403, 'Este usuario fue dado de baja. Consulta con el administrador.');
    if (!(await bcrypt.compare(clave, t.password_hash))) return falla(401, 'Usuario o contraseña incorrectos.');
    const { password_hash: _h, ...trabajador } = t; // eslint-disable-line @typescript-eslint/no-unused-vars
    return { sesion: { tipo: 'trabajador', trabajador }, claims: { sub: t.id_trabajador, rol: t.rol, id_local: t.id_local } };
  }
  const c = (await db.query<Cliente & { id_cuenta: number; password_hash: string }>(
    'SELECT * FROM cuenta_cliente WHERE lower(correo) = $1 OR documento = $2', [ident, soloDigitos(ident)])).rows[0];
  if (!c || !(await bcrypt.compare(clave, c.password_hash))) return falla(401, 'Correo/documento o contraseña incorrectos. Si no tienes cuenta, regístrate.');
  return { sesion: { tipo: 'cliente', cliente: clienteLimpio(c) }, claims: { sub: String(c.id_cuenta), rol: 'cliente' } };
}

const clienteLimpio = (c: Cliente): Cliente => ({
  tipo: c.tipo, nombre: c.nombre, documento: c.documento, correo: c.correo, telefono: c.telefono, direccion: c.direccion ?? undefined,
});

export async function sesionActual(db: Db, ses: Claims | null): Promise<SesionApi | null> {
  if (!ses) return null;
  if (ses.rol === 'cliente') {
    const c = (await db.query<Cliente>('SELECT * FROM cuenta_cliente WHERE id_cuenta = $1', [Number(ses.sub)])).rows[0];
    return c ? { tipo: 'cliente', cliente: clienteLimpio(c) } : null;
  }
  const t = (await db.query<Trabajador & { password_hash: string }>('SELECT * FROM trabajador WHERE id_trabajador = $1', [ses.sub])).rows[0];
  if (!t || t.password_hash.startsWith('!')) return null;
  const { password_hash: _h, ...trabajador } = t; // eslint-disable-line @typescript-eslint/no-unused-vars
  return { tipo: 'trabajador', trabajador };
}

export async function registro(db: Db, d: Cliente & { clave: string; clave2: string }) {
  const doc = soloDigitos(d.documento ?? '');
  const error =
    (!d.nombre?.trim() ? (d.tipo === 'Minorista' ? 'Ingresa tu nombre completo.' : 'Ingresa la razón social del negocio.') : null) ??
    (d.tipo !== 'Minorista' && d.tipo !== 'Mayorista' ? 'Tipo de cliente no válido.' : null) ??
    (d.tipo === 'Minorista' ? validarDni(doc) : validarRuc(doc)) ??
    validarCorreo(d.correo ?? '') ?? validarTelefono(d.telefono ?? '') ?? validarClave(d.clave ?? '') ??
    (d.clave !== d.clave2 ? 'Las contraseñas no coinciden.' : null);
  if (error) return falla(400, error);
  const correo = d.correo.trim().toLowerCase();
  const dup = await db.query<{ documento: string; correo: string }>('SELECT documento, correo FROM cuenta_cliente WHERE documento = $1 OR lower(correo) = $2', [doc, correo]);
  if (dup.rows.some((x) => x.documento === doc)) return falla(409, `Ya existe una cuenta con ese ${d.tipo === 'Minorista' ? 'DNI' : 'RUC'}.`);
  if (dup.rows.length) return falla(409, 'Ya existe una cuenta con ese correo.');
  const hash = await bcrypt.hash(d.clave, 10);
  const r = await db.query<{ id_cuenta: number }>(
    'INSERT INTO cuenta_cliente (tipo, nombre, documento, correo, telefono, direccion, password_hash) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id_cuenta',
    [d.tipo, d.nombre.trim(), doc, correo, soloDigitos(d.telefono), d.direccion?.trim() || null, hash]);
  const cliente: Cliente = { tipo: d.tipo, nombre: d.nombre.trim(), documento: doc, correo, telefono: soloDigitos(d.telefono), direccion: d.direccion?.trim() || undefined };
  return { sesion: { tipo: 'cliente', cliente } as SesionApi, claims: { sub: String(r.rows[0].id_cuenta), rol: 'cliente' } as Claims };
}

/* ------------------------------ inventario ----------------------------- */
interface Linea { id_producto: number; kilos: number }

/** Suma o resta kilos en un local; no permite stock negativo. Bloquea las filas para evitar condiciones de carrera. */
async function ajustarStock(db: Db, id_local: number, cambios: Linea[]) {
  const por = new Map<number, number>();
  for (const c of cambios) por.set(c.id_producto, redondear2((por.get(c.id_producto) ?? 0) + c.kilos));
  for (const [id_producto, delta] of por) {
    const f = (await db.query<{ id_stock: number; stock_kilos: number; nombre_corte: string }>(
      `SELECT s.id_stock, s.stock_kilos, p.nombre_corte FROM stock_inventario s JOIN producto p USING (id_producto)
       WHERE s.id_local = $1 AND s.id_producto = $2 FOR UPDATE OF s`, [id_local, id_producto])).rows[0];
    if (!f) return falla(404, 'Ese producto no existe en el local.');
    const nuevo = redondear2(Number(f.stock_kilos) + delta);
    if (nuevo < 0) return falla(409, `Stock insuficiente de ${f.nombre_corte}: pides ${kg(-delta)} y en el local hay ${kg(f.stock_kilos)}.`);
    await db.query('UPDATE stock_inventario SET stock_kilos = $1 WHERE id_stock = $2', [nuevo, f.id_stock]);
  }
}

export async function moverStock(db: Db, ses: Claims | null, id_local: number, cambios: Linea[]) {
  const s = exigirPersonal(ses, 'inventario');
  exigirLocal(s, id_local);
  if (!Array.isArray(cambios) || !cambios.length) return falla(400, 'No hay cambios de stock.');
  for (const c of cambios) {
    if (!Number.isInteger(c.id_producto) || !Number.isFinite(c.kilos) || c.kilos === 0 || Math.abs(c.kilos) > 2000) return falla(400, 'Cantidad de stock no válida.');
    // Solo el administrador puede restar a mano; el personal solo añade (las salidas salen de las ventas)
    if (c.kilos < 0 && s.rol !== 'administrador') return falla(403, 'Solo el administrador puede restar stock.');
  }
  await db.tx((t) => ajustarStock(t, id_local, cambios));
  return (await db.query<StockInventario>('SELECT id_stock, id_local, id_producto, stock_kilos FROM stock_inventario ORDER BY id_stock')).rows;
}

/* -------------------------------- ventas ------------------------------- */
interface LineaIn { id_producto: number; cantidad_kg: number }
const MEDIOS: MedioPago[] = ['Efectivo', 'Yape'];
const ENTREGAS: TipoEntrega[] = ['Mostrador', 'Delivery'];
const TIPOS: TipoVenta[] = ['Por Menor', 'Por Mayor'];

function validarLineas(l: LineaIn[]) {
  if (!Array.isArray(l) || !l.length) return falla(400, 'Agrega al menos un producto.');
  for (const x of l) {
    if (!Number.isInteger(x.id_producto) || !(x.cantidad_kg > 0) || x.cantidad_kg > 5000 || Math.abs(Math.round(x.cantidad_kg * 100) - x.cantidad_kg * 100) > 1e-6) return falla(400, 'Las cantidades deben ser mayores a 0 kg, con máximo 2 decimales.');
  }
}

async function preciosDe(db: Db, lineas: LineaIn[], tipo: TipoVenta) {
  const ids = [...new Set(lineas.map((l) => l.id_producto))];
  const r = await db.query<Producto>('SELECT id_producto, nombre_corte, precio_mayor_kg, precio_menor_kg FROM producto WHERE id_producto = ANY($1::int[])', [ids]);
  const m = new Map(r.rows.map((p) => [p.id_producto, p]));
  return lineas.map((l) => {
    const p = m.get(l.id_producto) ?? falla(400, 'Un producto de la lista ya no existe.');
    return { id_producto: l.id_producto, cantidad_kg: redondear2(l.cantidad_kg), precio_unitario_kg: tipo === 'Por Mayor' ? p.precio_mayor_kg : p.precio_menor_kg };
  });
}

async function insertarVenta(db: Db, v: { id_local: number; id_trabajador: string; medio_pago: MedioPago; tipo_entrega: TipoEntrega; tipo_venta: TipoVenta }, det: { id_producto: number; cantidad_kg: number; precio_unitario_kg: number }[]) {
  const total = redondear2(det.reduce((a, d) => a + d.cantidad_kg * d.precio_unitario_kg, 0));
  const r = await db.query<{ id_venta: number }>(
    'INSERT INTO venta (id_local, id_trabajador, medio_pago, tipo_entrega, tipo_venta, total_pagado) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id_venta',
    [v.id_local, v.id_trabajador, v.medio_pago, v.tipo_entrega, v.tipo_venta, total]);
  const id_venta = r.rows[0].id_venta;
  for (const d of det) await db.query('INSERT INTO detalle_venta (id_venta, id_producto, cantidad_kg, precio_unitario_kg) VALUES ($1,$2,$3,$4)', [id_venta, d.id_producto, d.cantidad_kg, d.precio_unitario_kg]);
  return { id_venta, total };
}

/** Venta de mostrador: precios del catálogo, total calculado en el servidor y descuento de stock en la misma transacción. */
export async function registrarVenta(db: Db, ses: Claims | null, b: { id_local: number; medio_pago: MedioPago; tipo_entrega: TipoEntrega; tipo_venta: TipoVenta; detalles: LineaIn[] }) {
  const s = exigirPersonal(ses, 'ventas');
  exigirLocal(s, b.id_local);
  if (!MEDIOS.includes(b.medio_pago) || !ENTREGAS.includes(b.tipo_entrega) || !TIPOS.includes(b.tipo_venta)) return falla(400, 'Datos de la venta no válidos.');
  validarLineas(b.detalles);
  return db.tx(async (t) => {
    const det = await preciosDe(t, b.detalles, b.tipo_venta);
    await ajustarStock(t, b.id_local, det.map((d) => ({ id_producto: d.id_producto, kilos: -d.cantidad_kg })));
    return insertarVenta(t, { id_local: b.id_local, id_trabajador: s.sub, medio_pago: b.medio_pago, tipo_entrega: b.tipo_entrega, tipo_venta: b.tipo_venta }, det);
  });
}

/* ------------------------------- productos ----------------------------- */
function validarPrecios(menor: number, mayor: number) {
  const dec2 = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6;
  if (!(menor > 0) || !(mayor > 0) || menor > 9999 || mayor > 9999) return 'Los precios deben ser mayores a 0.';
  if (!dec2(menor) || !dec2(mayor)) return 'Los precios admiten como máximo 2 decimales.';
  if (mayor > menor) return 'El precio por mayor no puede ser más alto que el precio por menor.';
  return null;
}
const FOTO_MAX = 900_000;
const fotoOk = (f: string) => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f) && f.length <= FOTO_MAX;

export async function crearProducto(db: Db, ses: Claims | null, d: Omit<Producto, 'id_producto'>) {
  exigirPersonal(ses, 'productos');
  const nombre = (d.nombre_corte ?? '').trim(), cat = (d.categoria ?? '').trim();
  if (nombre.length < 2 || nombre.length > 100) return falla(400, 'Escribe el nombre del producto (2 a 100 caracteres).');
  if (!cat || cat.length > 50) return falla(400, 'Elige o escribe una categoría.');
  const e = validarPrecios(d.precio_menor_kg, d.precio_mayor_kg);
  if (e) return falla(400, e);
  if ((await db.query('SELECT 1 FROM producto WHERE lower(nombre_corte) = lower($1)', [nombre])).rows.length) return falla(409, 'Ya existe un producto con ese nombre.');
  return db.tx(async (t) => {
    const r = await t.query<Producto>('INSERT INTO producto (nombre_corte, categoria, precio_mayor_kg, precio_menor_kg) VALUES ($1,$2,$3,$4) RETURNING id_producto, nombre_corte, categoria, precio_mayor_kg, precio_menor_kg',
      [nombre, cat, redondear2(d.precio_mayor_kg), redondear2(d.precio_menor_kg)]);
    await t.query('INSERT INTO stock_inventario (id_local, id_producto, stock_kilos) SELECT id_local, $1, 0 FROM local', [r.rows[0].id_producto]);
    return r.rows[0];
  });
}

export async function actualizarPrecios(db: Db, ses: Claims | null, id: number, mayor: number, menor: number) {
  exigirPersonal(ses, 'productos');
  const e = validarPrecios(menor, mayor);
  if (e) return falla(400, e);
  const r = await db.query('UPDATE producto SET precio_mayor_kg = $1, precio_menor_kg = $2 WHERE id_producto = $3 RETURNING id_producto', [redondear2(mayor), redondear2(menor), id]);
  if (!r.rows.length) return falla(404, 'El producto no existe.');
}

export async function ponerFoto(db: Db, ses: Claims | null, id: number, foto: string | null) {
  exigirPersonal(ses, 'productos');
  if (foto !== null && !fotoOk(foto)) return falla(400, 'La foto debe ser JPG, PNG o WEBP y pesar menos de 900 KB.');
  await db.query('UPDATE producto SET foto = $1 WHERE id_producto = $2', [foto, id]);
}

export async function leerFoto(db: Db, id: number) {
  const f = (await db.query<{ foto: string | null }>('SELECT foto FROM producto WHERE id_producto = $1', [id])).rows[0]?.foto;
  if (!f) return null;
  const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(f);
  return m ? { tipo: m[1], bytes: Buffer.from(m[2], 'base64') } : null;
}

export async function eliminarProducto(db: Db, ses: Claims | null, id: number) {
  exigirAdmin(ses);
  if ((await db.query('SELECT 1 FROM detalle_venta WHERE id_producto = $1 LIMIT 1', [id])).rows.length)
    return falla(409, 'No se puede eliminar: el producto ya tiene ventas registradas y el historial de ventas lo necesita.');
  const peds = await db.query<{ items: PedidoWeb['items'] }>("SELECT items FROM pedido_web WHERE estado <> 'Entregado'");
  if (peds.rows.some((p) => p.items.some((i) => i.id_producto === id))) return falla(409, 'No se puede eliminar: está en un pedido que todavía no se entrega.');
  await db.tx(async (t) => {
    await t.query('DELETE FROM movimiento_inventario WHERE id_producto = $1', [id]);
    await t.query('DELETE FROM stock_inventario WHERE id_producto = $1', [id]);
    await t.query('DELETE FROM producto WHERE id_producto = $1', [id]);
  });
}

/* -------------------------------- compras ------------------------------ */
export async function crearCompra(db: Db, ses: Claims | null, d: { fecha: string; cabezas: number; costo: number; camal: number; kilos: number }) {
  exigirAdmin(ses);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha ?? '') || !Number.isInteger(d.cabezas) || d.cabezas <= 0 || !(d.costo > 0) || !(d.camal >= 0) || !(d.kilos > 0))
    return falla(400, 'Completa todos los campos con valores válidos (cabezas, costos y kilos mayores a 0).');
  return db.tx(async (t) => {
    const c = await t.query<CompraGanado>('INSERT INTO compra_ganado (fecha_compra, cantidad_cabezas, costo_total_ganado) VALUES ($1,$2,$3) RETURNING id_compra, fecha_compra, cantidad_cabezas, costo_total_ganado', [d.fecha, d.cabezas, redondear2(d.costo)]);
    const k = await t.query<ProcesoCamal>('INSERT INTO proceso_camal (id_compra, costo_servicio_camal, kilos_obtencion_total) VALUES ($1,$2,$3) RETURNING id_camal, id_compra, costo_servicio_camal, kilos_obtencion_total', [c.rows[0].id_compra, redondear2(d.camal), redondear2(d.kilos)]);
    return { compra: { ...c.rows[0], fecha_compra: dia(c.rows[0].fecha_compra) }, camal: k.rows[0] };
  });
}

/* ------------------------------ trabajadores --------------------------- */
const ROLES: Rol[] = ['administrador', 'vendedor', 'operario'];
export async function crearTrabajador(db: Db, ses: Claims | null, d: { nombres: string; telefono: string; usuario: string; clave: string; rol: Rol; id_local: number }) {
  exigirAdmin(ses);
  const usuario = (d.usuario ?? '').trim().toLowerCase();
  const error =
    ((d.nombres ?? '').trim().length < 3 ? 'Ingresa los nombres y apellidos del trabajador.' : null) ?? validarTelefono(d.telefono ?? '') ??
    (!/^[a-z0-9._]{3,30}$/.test(usuario) ? 'El usuario debe tener de 3 a 30 caracteres: letras minúsculas, números, punto o guion bajo.' : null) ??
    validarClave(d.clave ?? '') ?? (!ROLES.includes(d.rol) ? 'Rol no válido.' : null);
  if (error) return falla(400, error);
  if ((await db.query('SELECT 1 FROM trabajador WHERE lower(usuario) = $1', [usuario])).rows.length) return falla(409, 'Ese usuario ya existe (también entre los dados de baja).');
  if (!(await db.query('SELECT 1 FROM local WHERE id_local = $1', [d.id_local])).rows.length) return falla(400, 'El local no existe.');
  const hash = await bcrypt.hash(d.clave, 10);
  const r = await db.query<Trabajador>('INSERT INTO trabajador (id_local, nombres, telefono, usuario, password_hash, rol) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id_trabajador, id_local, nombres, telefono, usuario, rol',
    [d.id_local, d.nombres.trim(), soloDigitos(d.telefono), usuario, hash, d.rol]);
  return { ...r.rows[0], password_hash: '' };
}

export async function accionTrabajador(db: Db, ses: Claims | null, id: string, a: { accion: 'baja' | 'reactivar' | 'eliminar'; clave?: string }) {
  const adm = exigirAdmin(ses);
  const t = (await db.query<Trabajador & { password_hash: string }>('SELECT * FROM trabajador WHERE id_trabajador = $1', [id])).rows[0];
  if (!t) return falla(404, 'El trabajador no existe.');
  const deBaja = t.password_hash.startsWith('!');
  if (a.accion === 'reactivar') {
    const e = validarClave(a.clave ?? '');
    if (e) return falla(400, e);
    await db.query('UPDATE trabajador SET password_hash = $1 WHERE id_trabajador = $2', [await bcrypt.hash(a.clave as string, 10), id]);
    return;
  }
  if (a.accion !== 'baja' && a.accion !== 'eliminar') return falla(400, 'Acción no válida.');
  if (t.id_trabajador === adm.sub) return falla(409, 'No puedes darte de baja ni eliminarte a ti mismo.');
  if (t.rol === 'administrador' && !deBaja) {
    const n = (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM trabajador WHERE rol = 'administrador' AND left(password_hash,1) <> '!'")).rows[0].n;
    if (n <= 1) return falla(409, 'Debe quedar al menos un administrador activo.');
  }
  if (a.accion === 'baja') {
    if (!deBaja) await db.query("UPDATE trabajador SET password_hash = '!' || password_hash WHERE id_trabajador = $1", [id]);
    return;
  }
  if ((await db.query('SELECT 1 FROM venta WHERE id_trabajador = $1 LIMIT 1', [id])).rows.length)
    return falla(409, `${t.nombres} tiene ventas registradas: no se puede eliminar (se perdería el historial). Usa "Dar de baja".`);
  await db.query('DELETE FROM trabajador WHERE id_trabajador = $1', [id]);
}

/* -------------------------------- pedidos ------------------------------ */
export async function crearPedido(db: Db, ses: Claims | null, b: { id_local: number; tipo_entrega: TipoEntrega; direccion?: string; medio_pago: MedioPago; items: { id_producto: number; cantidad_kg: number }[] }) {
  if (!ses || ses.rol !== 'cliente') return falla(403, 'Para hacer pedidos entra con una cuenta de cliente (el personal registra ventas en el panel operativo).');
  const cfg = await leerConfig(db);
  if (!cfg.ventaOnline) return falla(409, 'La venta en línea está desactivada por ahora. Visítanos en el local.');
  if (!MEDIOS.includes(b.medio_pago) || (b.medio_pago === 'Yape' ? !cfg.yape : !cfg.efectivo)) return falla(400, 'Elige un método de pago habilitado.');
  if (!ENTREGAS.includes(b.tipo_entrega)) return falla(400, 'Tipo de entrega no válido.');
  if (b.tipo_entrega === 'Delivery' && !cfg.delivery) return falla(409, 'El envío está desactivado por ahora. Elige recojo en tienda.');
  if (b.tipo_entrega === 'Delivery' && (b.direccion ?? '').trim().length < 5) return falla(400, 'Escribe la dirección de entrega (calle, número y referencia).');
  validarLineas(b.items);
  const c = (await db.query<Cliente>('SELECT * FROM cuenta_cliente WHERE id_cuenta = $1', [Number(ses.sub)])).rows[0] ?? falla(401, 'Tu cuenta ya no existe.');
  if (!(await db.query('SELECT 1 FROM local WHERE id_local = $1', [b.id_local])).rows.length) return falla(400, 'El local no existe.');
  const tipo: TipoVenta = c.tipo === 'Mayorista' ? 'Por Mayor' : 'Por Menor';
  const items = await preciosDe(db, b.items, tipo);
  const st = await db.query<StockInventario>('SELECT id_producto, stock_kilos FROM stock_inventario WHERE id_local = $1', [b.id_local]);
  for (const i of items) {
    const disp = st.rows.find((s) => s.id_producto === i.id_producto)?.stock_kilos ?? 0;
    if (i.cantidad_kg > disp) return falla(409, `Stock insuficiente: pides ${kg(i.cantidad_kg)} y en el local hay ${kg(Math.max(0, disp))}. Reduce la cantidad o elige otro local.`);
  }
  const total = redondear2(items.reduce((a, i) => a + i.cantidad_kg * i.precio_unitario_kg, 0));
  const id = `PD-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}${Math.floor(Math.random() * 10)}`;
  const r = await db.query(
    `INSERT INTO pedido_web (id, cliente, documento, telefono, id_local, tipo_entrega, direccion, medio_pago, tipo_venta, items, total)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11) RETURNING *`,
    [id, c.nombre, c.documento, c.telefono, b.id_local, b.tipo_entrega, b.tipo_entrega === 'Delivery' ? (b.direccion ?? '').trim() : null, b.medio_pago, tipo, JSON.stringify(items), total]);
  return filaPedido(r.rows[0]);
}

/** Pendiente → En preparación (descuenta stock) → Enviado (delivery) → Entregado (registra la venta). */
export async function avanzarPedido(db: Db, ses: Claims | null, id: string) {
  const s = exigirPersonal(ses, 'pedidos');
  return db.tx(async (t) => {
    const fila = (await t.query('SELECT * FROM pedido_web WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!fila) return falla(404, 'El pedido no existe.');
    const p = filaPedido(fila);
    exigirLocal(s, p.id_local);
    const sig = siguienteEstado(p);
    if (!sig) return falla(409, 'Este pedido ya no puede avanzar.');
    let descontado = p.stock_descontado ?? false; let idVenta = p.id_venta ?? null;
    if (sig === 'En preparación' && !descontado) {
      try { await ajustarStock(t, p.id_local, p.items.map((i) => ({ id_producto: i.id_producto, kilos: -i.cantidad_kg }))); }
      catch (e) { if (e instanceof ErrorApi && e.status === 409) return falla(409, `${e.message} Añade stock en Inventario antes de preparar el pedido.`); throw e; }
      descontado = true;
    }
    if (sig === 'Entregado' && !idVenta) {
      idVenta = (await insertarVenta(t, { id_local: p.id_local, id_trabajador: s.sub, medio_pago: p.medio_pago, tipo_entrega: p.tipo_entrega, tipo_venta: p.tipo_venta },
        p.items.map((i) => ({ id_producto: i.id_producto, cantidad_kg: i.cantidad_kg, precio_unitario_kg: i.precio_unitario_kg })))).id_venta;
    }
    const r = await t.query('UPDATE pedido_web SET estado = $1, stock_descontado = $2, id_venta = $3 WHERE id = $4 RETURNING *', [sig, descontado, idVenta, id]);
    return filaPedido(r.rows[0]);
  });
}

/* ----------------------------- configuración --------------------------- */
export async function guardarConfig(db: Db, ses: Claims | null, c: Config) {
  exigirAdmin(ses);
  const ok = ['ventaOnline', 'delivery', 'yape', 'efectivo'].every((k) => typeof (c as unknown as Record<string, unknown>)[k] === 'boolean') && Number.isInteger(c.tiempoMax) && c.tiempoMax >= 5 && c.tiempoMax <= 240;
  if (!ok) return falla(400, 'Configuración no válida.');
  const datos = { ventaOnline: c.ventaOnline, delivery: c.delivery, yape: c.yape, efectivo: c.efectivo, tiempoMax: c.tiempoMax };
  await db.query('INSERT INTO configuracion (id, datos) VALUES (1, $1::jsonb) ON CONFLICT (id) DO UPDATE SET datos = EXCLUDED.datos', [JSON.stringify(datos)]);
  return datos;
}
