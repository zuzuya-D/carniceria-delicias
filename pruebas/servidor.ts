// Servidor de prueba: Next.js real + PostgreSQL en memoria (PGlite). Uso: npx tsx pruebas/servidor.ts
import { createServer } from 'node:http';
import bcrypt from 'bcryptjs';
import next from 'next';
import { PGlite } from '@electric-sql/pglite';
import { esquema } from './esquema';
import type { Db } from '../src/lib/server/db';

process.env.JWT_SECRET ??= 'secreto-de-prueba-0123456789abcdef';
(async () => {
  const pg = new PGlite({ parsers: { 1700: (v: string) => parseFloat(v), 20: (v: string) => parseInt(v, 10) } });
  await pg.exec(esquema);
  await pg.query("INSERT INTO trabajador (id_local,nombres,telefono,usuario,password_hash,rol) VALUES (1,'Admin','','admin',$1,'administrador')", [await bcrypt.hash('admin123', 6)]);
  await pg.exec(`INSERT INTO trabajador (id_local,nombres,telefono,usuario,password_hash,rol) VALUES (1,'Vend Uno','900000001','vend1','x','vendedor');
    INSERT INTO compra_ganado (fecha_compra,cantidad_cabezas,costo_total_ganado) VALUES ('2026-11-10',3,4300),('2026-11-13',2,2900);
    INSERT INTO proceso_camal (id_compra,costo_servicio_camal,kilos_obtencion_total) VALUES (1,270,480),(2,180,300);`);
  for (let i = 0; i < 40; i++) {
    const f = `2026-11-${String(1 + (i % 15)).padStart(2, '0')}T${String(8 + (i % 9)).padStart(2, '0')}:10:00-05:00`;
    const v = await pg.query<{ id_venta: number }>("INSERT INTO venta (id_local,id_trabajador,fecha_hora,medio_pago,tipo_entrega,tipo_venta,total_pagado) VALUES (1,(SELECT id_trabajador FROM trabajador WHERE usuario='vend1'),$1,$2,'Mostrador',$3,$4) RETURNING id_venta", [f, i % 3 ? 'Efectivo' : 'Yape', i % 5 ? 'Por Menor' : 'Por Mayor', 56]);
    await pg.query('INSERT INTO detalle_venta (id_venta,id_producto,cantidad_kg,precio_unitario_kg) VALUES ($1,1,2,28)', [v.rows[0].id_venta]);
  }
  const env = (q: { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }): Db => ({ query: ((s: string, p?: unknown[]) => q.query(s, p)) as Db['query'], tx: (f) => f(env(q)) });
  globalThis.__db = { query: ((s, p) => pg.query(s, p as unknown[])) as Db['query'], tx: (fn) => pg.transaction(async (t) => fn(env(t as never))) };
  const app = next({ dev: false, dir: process.cwd() });
  await app.prepare();
  const h = app.getRequestHandler();
  createServer((req, res) => h(req, res)).listen(3100, () => console.log('LISTO http://localhost:3100'));
})();
