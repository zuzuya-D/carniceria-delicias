import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { PGlite } from '@electric-sql/pglite';
import type { Db } from '../src/lib/server/db';
import * as S from '../src/lib/server/servicio';

const pg = new PGlite({ parsers: { 1700: (v: string) => parseFloat(v), 20: (v: string) => parseInt(v, 10) } });
const envolver = (q: { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }): Db => ({
  query: ((s: string, p?: unknown[]) => q.query(s, p)) as Db['query'],
  tx: async () => { throw new Error('anidada'); },
});
const db: Db = {
  query: ((s, p) => pg.query(s, p as unknown[])) as Db['query'],
  tx: (fn) => pg.transaction(async (t) => fn({ ...envolver(t as never), tx: (f) => f(envolver(t as never)) })),
};

import { esquema } from './esquema';

async function falla(p: Promise<unknown>, status: number, texto?: RegExp) {
  try { await p; } catch (e) { assert.ok(e instanceof S.ErrorApi, 'esperaba ErrorApi: ' + e); assert.equal(e.status, status, e.message); if (texto) assert.match(e.message, texto); return; }
  assert.fail('debía fallar con ' + status);
}

(async () => {
  await pg.exec(esquema);
  const h = await bcrypt.hash('admin123', 4);
  await pg.query("INSERT INTO trabajador (id_local,nombres,telefono,usuario,password_hash,rol) VALUES (1,'Admin','','admin',$1,'administrador')", [h]);

  // --- login
  const a = await S.login(db, 'ADMIN', 'admin123');
  assert.equal(a.claims.rol, 'administrador');
  await falla(S.login(db, 'admin', 'mala'), 401);
  await falla(S.login(db, 'nadie', 'x123456'), 401);
  const adm = a.claims;

  // --- trabajadores
  const v = await S.crearTrabajador(db, adm, { nombres: 'Juan Perez', telefono: '987654321', usuario: 'jperez', clave: 'clave123', rol: 'vendedor', id_local: 1 });
  await falla(S.crearTrabajador(db, adm, { nombres: 'Juan Perez', telefono: '987654321', usuario: 'jperez', clave: 'clave123', rol: 'vendedor', id_local: 1 }), 409);
  await falla(S.crearTrabajador(db, null, { nombres: 'X Y Z', telefono: '987654321', usuario: 'zzz', clave: 'clave123', rol: 'vendedor', id_local: 1 }), 401);
  const vend = (await S.login(db, 'jperez', 'clave123')).claims;
  await falla(S.crearTrabajador(db, vend, { nombres: 'X Y Z', telefono: '987654321', usuario: 'zzz', clave: 'clave123', rol: 'vendedor', id_local: 1 }), 403);
  await falla(S.accionTrabajador(db, adm, adm.sub, { accion: 'baja' }), 409, /ti mismo/);

  // --- ventas de mostrador: descuenta stock, total calculado por el servidor
  const r = await S.registrarVenta(db, vend, { id_local: 1, medio_pago: 'Efectivo', tipo_entrega: 'Mostrador', tipo_venta: 'Por Menor', detalles: [{ id_producto: 1, cantidad_kg: 2.5 }, { id_producto: 2, cantidad_kg: 1 }] });
  assert.equal(r.total, 94); // 2.5*28 + 24
  let pub = await S.publico(db);
  assert.equal(pub.stock.find((s) => s.id_local === 1 && s.id_producto === 1)!.stock_kilos, 7.5);
  await falla(S.registrarVenta(db, vend, { id_local: 1, medio_pago: 'Efectivo', tipo_entrega: 'Mostrador', tipo_venta: 'Por Menor', detalles: [{ id_producto: 1, cantidad_kg: 50 }] }), 409, /Stock insuficiente/);
  await falla(S.registrarVenta(db, vend, { id_local: 2, medio_pago: 'Efectivo', tipo_entrega: 'Mostrador', tipo_venta: 'Por Menor', detalles: [{ id_producto: 1, cantidad_kg: 1 }] }), 403);
  pub = await S.publico(db);
  assert.equal(pub.stock.find((s) => s.id_local === 1 && s.id_producto === 1)!.stock_kilos, 7.5, 'la venta fallida no debe tocar el stock');
  const p0 = await S.panel(db, adm);
  assert.equal(p0.ventas.length, 1); assert.equal(p0.detalles.length, 2); assert.equal(p0.ventas[0].total_pagado, 94);

  // --- cliente + pedido web
  const reg = await S.registro(db, { tipo: 'Mayorista', nombre: 'Restaurante X', documento: '20123456789', correo: 'x@x.com', telefono: '987000111', direccion: 'Jr 1', clave: 'secreto1', clave2: 'secreto1' });
  await falla(S.registro(db, { tipo: 'Mayorista', nombre: 'Otro', documento: '20123456789', correo: 'o@o.com', telefono: '987000111', clave: 'secreto1', clave2: 'secreto1' }), 409);
  assert.equal((await S.login(db, 'x@x.com', 'secreto1')).claims.rol, 'cliente');
  assert.equal((await S.login(db, '20123456789', 'secreto1')).claims.rol, 'cliente');
  const ped = await S.crearPedido(db, reg.claims, { id_local: 1, tipo_entrega: 'Mostrador', medio_pago: 'Yape', items: [{ id_producto: 2, cantidad_kg: 4 }] });
  assert.equal(ped.total, 90); assert.equal(ped.tipo_venta, 'Por Mayor'); // 4 * 22.5
  await falla(S.crearPedido(db, reg.claims, { id_local: 1, tipo_entrega: 'Mostrador', medio_pago: 'Yape', items: [{ id_producto: 2, cantidad_kg: 400 }] }), 409);
  await falla(S.crearPedido(db, vend, { id_local: 1, tipo_entrega: 'Mostrador', medio_pago: 'Yape', items: [{ id_producto: 2, cantidad_kg: 1 }] }), 403);
  await falla(S.avanzarPedido(db, reg.claims, ped.id), 401);
  const e1 = await S.avanzarPedido(db, vend, ped.id);
  assert.equal(e1.estado, 'En preparación'); assert.equal(e1.stock_descontado, true);
  pub = await S.publico(db);
  assert.equal(pub.stock.find((s) => s.id_local === 1 && s.id_producto === 2)!.stock_kilos, 5); // 10 - 1 - 4
  const e2 = await S.avanzarPedido(db, vend, ped.id);
  assert.equal(e2.estado, 'Entregado'); assert.ok(e2.id_venta);
  await falla(S.avanzarPedido(db, vend, ped.id), 409);
  const p1 = await S.panel(db, vend);
  assert.equal(p1.ventas.length, 2); assert.equal(p1.compras.length, 0, 'el vendedor no ve compras');

  // --- productos
  const np = await S.crearProducto(db, vend, { nombre_corte: 'Lomo', categoria: 'Vacuno', precio_mayor_kg: 38, precio_menor_kg: 42 });
  pub = await S.publico(db);
  assert.equal(pub.stock.filter((s) => s.id_producto === np.id_producto).length, 2);
  await falla(S.crearProducto(db, vend, { nombre_corte: 'lomo', categoria: 'Vacuno', precio_mayor_kg: 38, precio_menor_kg: 42 }), 409);
  await falla(S.crearProducto(db, vend, { nombre_corte: 'Raro', categoria: 'V', precio_mayor_kg: 50, precio_menor_kg: 42 }), 400);
  await S.actualizarPrecios(db, vend, np.id_producto, 30, 40);
  await falla(S.eliminarProducto(db, vend, np.id_producto), 403);
  await falla(S.eliminarProducto(db, adm, 1), 409, /ventas registradas/);
  await S.eliminarProducto(db, adm, np.id_producto);
  await S.ponerFoto(db, vend, 1, 'data:image/png;base64,iVBORw0KGgo=');
  assert.match((await S.publico(db)).fotos[1], /^\/api\/foto\/1\?v=/);
  assert.equal((await S.leerFoto(db, 1))!.tipo, 'image/png');
  await falla(S.ponerFoto(db, vend, 1, 'javascript:alert(1)'), 400);

  // --- stock y compras y config
  await S.moverStock(db, vend, 1, [{ id_producto: 1, kilos: 20 }]);
  await falla(S.moverStock(db, vend, 1, [{ id_producto: 1, kilos: -5 }]), 403);
  await falla(S.moverStock(db, adm, 1, [{ id_producto: 1, kilos: -9999 }]), 400);
  await falla(S.moverStock(db, adm, 1, [{ id_producto: 1, kilos: -1000 }]), 409);
  await falla(S.moverStock(db, vend, 2, [{ id_producto: 1, kilos: 1 }]), 403);
  const c = await S.crearCompra(db, adm, { fecha: '2026-11-20', cabezas: 3, costo: 4500, camal: 270, kilos: 480 });
  assert.equal(c.compra.fecha_compra, '2026-11-20');
  await falla(S.crearCompra(db, vend, { fecha: '2026-11-20', cabezas: 3, costo: 4500, camal: 270, kilos: 480 }), 403);
  assert.equal((await S.panel(db, adm)).compras.length, 1);
  const cfg = await S.guardarConfig(db, adm, { ventaOnline: false, delivery: true, yape: true, efectivo: true, tiempoMax: 30 });
  assert.equal(cfg.ventaOnline, false);
  await falla(S.crearPedido(db, reg.claims, { id_local: 1, tipo_entrega: 'Mostrador', medio_pago: 'Yape', items: [{ id_producto: 1, cantidad_kg: 1 }] }), 409, /desactivada/);
  await falla(S.guardarConfig(db, adm, { ventaOnline: 'x', delivery: true, yape: true, efectivo: true, tiempoMax: 30 } as never), 400);

  // --- baja / reactivar / eliminar
  await S.accionTrabajador(db, adm, v.id_trabajador, { accion: 'baja' });
  await falla(S.login(db, 'jperez', 'clave123'), 403, /baja/);
  assert.equal((await S.panel(db, adm)).trabajadores.find((t) => t.usuario === 'jperez')!.password_hash, '!');
  await S.accionTrabajador(db, adm, v.id_trabajador, { accion: 'reactivar', clave: 'nueva123' });
  assert.equal((await S.login(db, 'jperez', 'nueva123')).claims.rol, 'vendedor');
  await falla(S.accionTrabajador(db, adm, v.id_trabajador, { accion: 'eliminar' }), 409, /ventas registradas/);
  console.log('TODAS LAS PRUEBAS PASARON');
})().catch((e) => { console.error(e); process.exit(1); });
