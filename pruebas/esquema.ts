// Esquema mínimo de prueba (igual que Supabase pero sin extensiones)
export const esquema = `
CREATE TABLE local (id_local SERIAL PRIMARY KEY, nombre_local VARCHAR(100), direccion VARCHAR(200));
CREATE TABLE trabajador (id_trabajador UUID PRIMARY KEY DEFAULT gen_random_uuid(), id_local INT REFERENCES local, nombres VARCHAR(120), telefono VARCHAR(20) NOT NULL, usuario VARCHAR(50) UNIQUE, password_hash VARCHAR(100), rol VARCHAR(20));
CREATE TABLE producto (id_producto SERIAL PRIMARY KEY, nombre_corte VARCHAR(100), categoria VARCHAR(50), precio_mayor_kg NUMERIC(10,2), precio_menor_kg NUMERIC(10,2), foto TEXT);
CREATE TABLE stock_inventario (id_stock SERIAL PRIMARY KEY, id_local INT REFERENCES local, id_producto INT REFERENCES producto, stock_kilos NUMERIC(10,2) DEFAULT 0);
CREATE TABLE compra_ganado (id_compra SERIAL PRIMARY KEY, fecha_compra DATE, cantidad_cabezas INT, costo_total_ganado NUMERIC(12,2));
CREATE TABLE proceso_camal (id_camal SERIAL PRIMARY KEY, id_compra INT REFERENCES compra_ganado, costo_servicio_camal NUMERIC(12,2), kilos_obtencion_total NUMERIC(12,2));
CREATE TABLE venta (id_venta SERIAL PRIMARY KEY, id_local INT, id_trabajador UUID REFERENCES trabajador, fecha_hora TIMESTAMPTZ DEFAULT now(), medio_pago VARCHAR(10), tipo_entrega VARCHAR(12), tipo_venta VARCHAR(12), total_pagado NUMERIC(12,2) DEFAULT 0);
CREATE TABLE detalle_venta (id_detalle SERIAL PRIMARY KEY, id_venta INT REFERENCES venta, id_producto INT REFERENCES producto, cantidad_kg NUMERIC(10,2), precio_unitario_kg NUMERIC(10,2));
CREATE TABLE movimiento_inventario (id_movimiento INT PRIMARY KEY, id_producto INT REFERENCES producto, id_local INT, tipo VARCHAR(20), cantidad_kg NUMERIC, fecha TIMESTAMPTZ);
CREATE TABLE cuenta_cliente (id_cuenta SERIAL PRIMARY KEY, tipo VARCHAR(12), nombre VARCHAR(160), documento VARCHAR(15) UNIQUE, correo VARCHAR(160) UNIQUE, telefono VARCHAR(20), direccion VARCHAR(250), password_hash VARCHAR(100), creado TIMESTAMPTZ DEFAULT now());
CREATE TABLE pedido_web (id VARCHAR(40) PRIMARY KEY, fecha_hora TIMESTAMPTZ DEFAULT now(), cliente VARCHAR(160), documento VARCHAR(15), telefono VARCHAR(20), id_local INT, tipo_entrega VARCHAR(12), direccion VARCHAR(250), medio_pago VARCHAR(10), tipo_venta VARCHAR(12), items JSONB, total NUMERIC(12,2), estado VARCHAR(20) DEFAULT 'Pendiente', id_venta INT, stock_descontado BOOLEAN DEFAULT FALSE);
CREATE TABLE configuracion (id INT PRIMARY KEY, datos JSONB);
INSERT INTO configuracion VALUES (1, '{"ventaOnline":true,"delivery":true,"yape":true,"efectivo":true,"tiempoMax":45}');
INSERT INTO local (nombre_local, direccion) VALUES ('Local 1','a'),('Local 2','b');
INSERT INTO producto (nombre_corte,categoria,precio_mayor_kg,precio_menor_kg) VALUES ('Bistec','Vacuno',26,28),('Chuleta','Vacuno',22.5,24);
INSERT INTO stock_inventario (id_local,id_producto,stock_kilos) VALUES (1,1,10),(1,2,10),(2,1,5),(2,2,5);
`;
