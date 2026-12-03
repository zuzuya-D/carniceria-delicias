// Carga el Libro Maestro (Excel) en Supabase.
// Uso:  DATABASE_URL="postgresql://..." node database/cargar_excel.js "C:\ruta\excelFinalCarneceria.xlsx"
//       (agrega --dry para solo leer el Excel y mostrar conteos)
// Los datos NO pasan por GitHub: se leen del archivo local y se envían directo a Supabase.
try { require('dotenv').config(); } catch { /* dotenv es opcional */ }
const path = require('path');
const crypto = require('crypto');
const ExcelJS = require('exceljs');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const archivo = process.argv.slice(2).find(a => !a.startsWith('--'));
const dry = process.argv.includes('--dry');
if (!archivo) { console.error('Falta la ruta del Excel.'); process.exit(1); }

const val = c => (c && typeof c === 'object' && 'result' in c) ? c.result : c;
const num = x => (x === null || x === undefined || x === '') ? null : Number(x);
const fecha = x => x instanceof Date ? x : null;
const dia = x => fecha(x) ? x.toISOString().slice(0, 10) : null;
// Las horas del Excel se guardaron como hora local de Perú sin zona: se leen como UTC y se marcan -05:00
const hora = x => { if (!fecha(x)) return null; return x.toISOString().slice(0, 19) + '-05:00'; };

async function leer() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(archivo);
  const filas = nombre => {
    const ws = wb.getWorksheet(nombre);
    if (!ws) throw new Error('Falta la hoja ' + nombre);
    const out = [];
    ws.eachRow((row, i) => { if (i > 1) { const v = row.values.slice(1).map(val); if (v[0] !== null && v[0] !== undefined) out.push(v); } });
    return out;
  };
  const emp = filas('Empleado'), prod = filas('Producto'), ventas = filas('Venta'), det = filas('DetalleVenta');
  const tipoVenta = new Map(ventas.map(v => [v[0], v[5]]));
  // Precio por mayor = precio más frecuente en ventas mayoristas de cada producto
  const freq = {};
  det.forEach(d => { if (tipoVenta.get(d[1]) === 'MAYORISTA') { const k = d[2] + '|' + d[4]; freq[k] = (freq[k] || 0) + 1; } });
  const mayor = id => {
    let best = null, n = 0;
    for (const k in freq) { const [p, pr] = k.split('|'); if (+p === id && freq[k] > n) { n = freq[k]; best = +pr; } }
    return best;
  };
  // proceso_camal: el costo sale de los gastos "Camal: ... (compra N)"; los kilos obtenidos se reparten entre las compras
  // de cada semana según sus cabezas, a partir de los kilos que ENTRARON al inventario esa semana (MovimientoInventario).
  const lunes = d => { const x = new Date(d.getTime()); const dow = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - dow); return x.toISOString().slice(0, 10); };
  const entradaSemana = {};
  filas('MovimientoInventario').forEach(m => { if (m[3] === 'ENTRADA' && fecha(m[5])) { const k = lunes(m[5]); entradaSemana[k] = (entradaSemana[k] || 0) + num(m[4]); } });
  const compras = filas('CompraGanado');
  const cabezasSemana = {};
  compras.forEach(c => { const k = lunes(c[1]); cabezasSemana[k] = (cabezasSemana[k] || 0) + num(c[2]); });
  const costoCamal = {};
  filas('Gasto').forEach(g => { const m = /^Camal.*\(compra (\d+)\)/.exec(g[2] || ''); if (m) costoCamal[+m[1]] = num(g[4]); });
  const camal = compras.map((c, i) => { const k = lunes(c[1]); return { id: i + 1, compra: c[0], costo: costoCamal[c[0]] ?? 0, kilos: Math.round(((entradaSemana[k] || 0) * num(c[2]) / cabezasSemana[k]) * 100) / 100 }; });
  const uid = new Map(emp.map(e => [e[0], crypto.randomUUID()]));
  const rolmap = { PROPIETARIO: 'administrador', TRABAJADOR: 'vendedor', EVENTUAL: 'operario' };
  const usuario = { 1: 'propietario1', 2: 'propietario2', 3: 'trabajador1', 4: 'eventual' };
  return {
    trabajador: emp.map(e => ({ id: uid.get(e[0]), id_local: e[1], nombres: e[2], usuario: usuario[e[0]] || ('empleado' + e[0]), rol: rolmap[e[3]] || 'vendedor' })),
    producto: prod.map(p => ({ id: p[0], nombre: p[1], cat: p[2], mayor: mayor(p[0]) ?? p[4], menor: p[4] })),
    stock: filas('Inventario').map(r => ({ id: r[0], prod: r[1], local: r[2], kg: num(r[3]) })),
    compra: filas('CompraGanado').map(r => ({ id: r[0], f: dia(r[1]), cab: r[2], costo: num(r[2]) * num(r[3]) })),
    camal,
    cliente: filas('Cliente').map(r => ({ id: r[0], nombre: r[1], tel: r[2] == null ? null : String(r[2]), tipo: r[3] })),
    venta: ventas.map(v => ({ id: v[0], cli: v[1], trab: uid.get(v[2]), local: v[3], f: hora(v[4]), tipo: v[5] === 'MAYORISTA' ? 'Por Mayor' : 'Por Menor', total: num(v[6]) })),
    detalle: det.map(d => ({ id: d[0], venta: d[1], prod: d[2], kg: num(d[3]), precio: num(d[4]) })),
    gasto: filas('Gasto').map(r => ({ id: r[0], local: r[1], desc: r[2], f: dia(r[3]), monto: num(r[4]) })),
    mov: filas('MovimientoInventario').map(r => ({ id: r[0], prod: r[1], local: r[2], tipo: r[3], kg: num(r[4]), f: hora(r[5]) })),
    capital: filas('RegistroCapital').filter(r => Number.isInteger(r[0])).map(r => ({ id: r[0], semana: r[1], periodo: r[2], ganados: r[3], capital: num(r[4]), gan: num(r[5]), inicio: dia(r[6]), compras: num(r[7]), gastos: num(r[8]), ingresos: num(r[9]), real: num(r[10]), enrango: r[11] === 'SÍ' }))
  };
}

const SQL = {
  trabajador: `INSERT INTO trabajador (id_trabajador,id_local,nombres,telefono,usuario,password_hash,rol)
    SELECT x.id::uuid,x.id_local,x.nombres,'',x.usuario,x.hash,x.rol FROM jsonb_to_recordset($1::jsonb) AS x(id text,id_local int,nombres text,usuario text,hash text,rol text)
    ON CONFLICT (usuario) DO NOTHING`,
  producto: `INSERT INTO producto (id_producto,nombre_corte,categoria,precio_mayor_kg,precio_menor_kg)
    SELECT id,nombre,cat,mayor,menor FROM jsonb_to_recordset($1::jsonb) AS x(id int,nombre text,cat text,mayor numeric,menor numeric)`,
  stock: `INSERT INTO stock_inventario (id_stock,id_local,id_producto,stock_kilos)
    SELECT id,local,prod,kg FROM jsonb_to_recordset($1::jsonb) AS x(id int,local int,prod int,kg numeric)`,
  compra: `INSERT INTO compra_ganado (id_compra,fecha_compra,cantidad_cabezas,costo_total_ganado)
    SELECT id,f::date,cab,costo FROM jsonb_to_recordset($1::jsonb) AS x(id int,f text,cab int,costo numeric)`,
  camal: `INSERT INTO proceso_camal (id_camal,id_compra,costo_servicio_camal,kilos_obtencion_total)
    SELECT id,compra,costo,kilos FROM jsonb_to_recordset($1::jsonb) AS x(id int,compra int,costo numeric,kilos numeric)`,
  cliente: `INSERT INTO cliente (id_cliente,nombre,telefono,tipo_cliente)
    SELECT id,nombre,tel,tipo FROM jsonb_to_recordset($1::jsonb) AS x(id int,nombre text,tel text,tipo text)`,
  venta: `INSERT INTO venta (id_venta,id_cliente,id_trabajador,id_local,fecha_hora,medio_pago,tipo_entrega,tipo_venta,total_pagado)
    SELECT x.id,x.cli,t.id_trabajador,x.local,x.f::timestamptz,'Efectivo','Mostrador',x.tipo,x.total
    FROM jsonb_to_recordset($1::jsonb) AS x(id int,cli int,trab text,local int,f text,tipo text,total numeric)
    JOIN trabajador t ON t.id_trabajador = x.trab::uuid`,
  detalle: `INSERT INTO detalle_venta (id_detalle,id_venta,id_producto,cantidad_kg,precio_unitario_kg)
    SELECT id,venta,prod,kg,precio FROM jsonb_to_recordset($1::jsonb) AS x(id int,venta int,prod int,kg numeric,precio numeric)`,
  gasto: `INSERT INTO gasto (id_gasto,id_local,descripcion,fecha,monto)
    SELECT id,local,"desc",f::date,monto FROM jsonb_to_recordset($1::jsonb) AS x(id int,local int,"desc" text,f text,monto numeric)`,
  mov: `INSERT INTO movimiento_inventario (id_movimiento,id_producto,id_local,tipo,cantidad_kg,fecha)
    SELECT id,prod,local,tipo,kg,f::timestamptz FROM jsonb_to_recordset($1::jsonb) AS x(id int,prod int,local int,tipo text,kg numeric,f text)`,
  capital: `INSERT INTO registro_capital (id_registro,semana,periodo,cantidad_ganados,capital,ganancia_estimada,inicio,compras_ganado,gastos,ingresos,ganancia_real,en_rango)
    SELECT id,semana,periodo,ganados,capital,gan,inicio::date,compras,gastos,ingresos,real,enrango FROM jsonb_to_recordset($1::jsonb) AS x(id int,semana int,periodo text,ganados int,capital numeric,gan numeric,inicio text,compras numeric,gastos numeric,ingresos numeric,real numeric,enrango boolean)`
};
const ORDEN = ['trabajador', 'producto', 'stock', 'compra', 'camal', 'cliente', 'venta', 'detalle', 'gasto', 'mov', 'capital'];
const SEQ = [['producto', 'id_producto'], ['stock_inventario', 'id_stock'], ['compra_ganado', 'id_compra'], ['proceso_camal', 'id_camal'], ['venta', 'id_venta'], ['detalle_venta', 'id_detalle']];

(async () => {
  const datos = await leer();
  console.log(Object.entries(datos).map(([k, v]) => `${k}: ${v.length}`).join(' | '));
  if (dry) return;
  if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL');
  datos.trabajador.forEach(t => { t.hash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10); });
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    // Vacía solo los datos de negocio; conserva locales y el usuario admin.
    // (Sin RESTART IDENTITY: el usuario de la app no es dueño de las secuencias; al final se ajustan con setval.)
    await c.query('TRUNCATE detalle_venta, venta, movimiento_inventario, gasto, registro_capital, cliente, stock_inventario, proceso_camal, compra_ganado, producto CASCADE');
    await c.query("DELETE FROM trabajador WHERE usuario <> 'admin'");
    for (const t of ORDEN) {
      const lote = (t === 'venta' || t === 'detalle' || t === 'mov') ? 1000 : 5000;
      for (let i = 0; i < datos[t].length; i += lote) await c.query(SQL[t], [JSON.stringify(datos[t].slice(i, i + lote))]);
      console.log('OK', t, datos[t].length);
    }
    for (const [tab, col] of SEQ) await c.query(`SELECT setval(pg_get_serial_sequence('${tab}','${col}'), COALESCE((SELECT MAX(${col}) FROM ${tab}),1))`);
    await c.query('COMMIT');
    console.log('Carga completada.');
  } catch (e) { await c.query('ROLLBACK'); console.error('Error, se revirtió todo:', e.message); process.exitCode = 1; }
  finally { c.release(); await pool.end(); }
})().catch(e => { console.error(e.message); process.exit(1); });
