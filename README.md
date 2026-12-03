# Carnicería Delicias · Frontend (Next.js + Tailwind)

Tienda en línea y paneles internos de la Carnicería "Delicias" (Andahuaylas, Apurímac), con dos locales:

| id_local | nombre_local | direccion |
|---|---|---|
| 1 | Local 1 - Sede Central | Av. Pedro Reyes 450 |
| 2 | Local 2 - Mercado Modelo | Jr. Ayacucho 215 |

**Etapa actual: solo frontend.** Los datos de demostración tienen exactamente la forma de las 8 tablas de
[`database/schema.sql`](database/schema.sql) y, junto con la sesión, se guardan en `localStorage`.

## Stack
- Ahora: Next.js 15 (App Router, React 19, TypeScript) · Tailwind CSS · Docker.
- Después: Node.js + Express · PostgreSQL · JWT + bcrypt · despliegue en Render o Railway.

## Cómo ejecutarlo

Requisitos: Node.js 20 o superior (la imagen Docker usa Node 22).

```bash
npm install
npm run dev            # desarrollo en http://localhost:3000
npm run build          # compilación de producción (verifica tipos de TypeScript)
npm start              # sirve la compilación en http://localhost:3000
npm run lint           # solo verificación de tipos (tsc --noEmit)
```

Con Docker (imagen de producción, salida `standalone` de Next.js):

```bash
docker build -t delicias-web .
docker run -p 3000:3000 delicias-web
```

En Render o Railway basta con apuntar al `Dockerfile`; la app escucha en el puerto de la variable `PORT` (3000 por defecto).

## Usuarios del sistema

Se ingresa desde el ícono de cuenta de la tienda → **Iniciar sesión**, o directamente en `/login`.

### Administrador

| Usuario | Contraseña | Nombre | Local | Entra a |
|---|---|---|---|---|
| `admin` | `delicias123` | Ana Martínez Quispe | Local 1 - Sede Central | `/admin`: todos los módulos |

### Personal

| Usuario | Contraseña | Nombre | Rol | Local | Entra a |
|---|---|---|---|---|---|
| `jperez` | `delicias123` | Juan Pérez Huamán | vendedor | Local 1 - Sede Central | `/operario` + Ventas, Pedidos, Inventario, Productos |
| `lgarcia` | `delicias123` | Laura García Ccori | vendedor | Local 2 - Mercado Modelo | `/operario` + Ventas, Pedidos, Inventario, Productos |
| `cruiz` | `delicias123` | Carlos Ruiz Llamocca | operario | Local 2 - Mercado Modelo | `/operario` + Pedidos, Inventario, Productos |

El administrador puede crear más trabajadores en *Usuarios y Permisos*.

### Clientes

No hay clientes creados de fábrica. Se registran desde la tienda con **Crear cuenta** (Persona Natural con
DNI de 8 dígitos o Negocio con RUC de 11 dígitos) y luego entran con su **correo o DNI/RUC** y su contraseña.
Las cuentas de negocio ven el precio por mayor.

> Estas credenciales son de demostración: cámbialas al conectar la base de datos real.

Para volver a los datos iniciales, borra el almacenamiento del sitio en el navegador (claves `delicias.*`).

## Pantallas

**Tienda (tema claro)**
- `/` Inicio: encabezado rojo con logo, menú Categoría / Productos / Contacto, buscador, carrito con contador y
  cuenta; banner "Carnes de calidad, sabor que te encanta"; 4 productos destacados; franja de servicios.
- `/productos`: grilla con filtro por categoría y búsqueda (sin tildes ni mayúsculas); el filtro queda en la URL.
- **Iniciar sesión / Registrarme**: se abre como ventana encima de la tienda (desde el menú de cuenta o al
  confirmar el carrito sin sesión). Debajo del formulario están *Continuar con Google* y *Crear cuenta*; el
  registro aparece en la misma ventana. Registro: DNI de 8 dígitos o RUC de 11, teléfono de 9 dígitos que
  empieza con 9, correo, contraseña de mínimo 6 caracteres y dirección opcional. `/login` muestra la misma
  tarjeta cuando los paneles piden iniciar sesión.
- `/carrito`: cantidades en pasos de 0.5 kg, precio, subtotal, eliminar; local de atención, recojo o delivery
  con dirección, Efectivo o Yape; valida stock del local elegido. El mayorista ve `precio_mayor_kg`.
- `/contacto`: locales y medios de pago.

**Panel administrador (`/admin`, tema oscuro)**: Panel de Control, Ventas, Pedidos, Inventario, Productos y
Precios, Compras (compra de ganado + proceso de camal y costo por kilo), Reportes, Usuarios y Permisos,
Configuración (venta online, delivery, Yape, efectivo, tiempo máximo de preparación).

- **Períodos Semanal / Mensual / Anual** en Panel de Control, Ventas, Reportes y Ventas por empleado.
  Semanal = últimos 7 días, Mensual = últimos 30 días, Anual = los 12 meses calendario hasta hoy.
  Reportes agrupa ingresos vs. egresos por día, por semana o por mes según el período.
- **Descarga en Excel (.xlsx)**, con encabezados y varias hojas (generado en el navegador, `src/lib/excel.ts`):
  Panel de Control (resumen, ventas por día/mes, productos más vendidos, stock crítico, ventas por empleado,
  ventas), Ventas (resumen con filtros, ventas y detalle), Reportes (resumen, ingresos vs egresos, ventas por
  empleado, compras de ganado, ventas y detalle), Usuarios (empleados, ventas por empleado y ventas) y un
  Excel individual con las ventas de cada empleado.
- **Usuarios y Permisos**: crear trabajadores, **dar de baja** (ya no puede iniciar sesión, conserva sus
  ventas; se le cierra la sesión si estaba conectado), **reactivar** con una contraseña nueva y **eliminar**
  solo a quien nunca registró ventas. No se puede actuar sobre uno mismo ni dejar el sistema sin un
  administrador activo.

**Acceso a los paneles:** `src/middleware.ts` bloquea `/admin` y `/operario` en el servidor. Sin sesión de
personal te lleva a `/login` (con opción de iniciar sesión o registrarte) y, si el rol no tiene permiso, a su
panel de inicio. La sesión del personal caduca a las 12 horas. En modo demostración el rol va en una cookie
que escribe el navegador; con el backend debe ser un JWT en cookie `httpOnly` verificado en el middleware.

**Productos y Precios (`/admin/productos`)**:
- Administrador, vendedor y operario: **agregar productos** (nombre, categoría existente o nueva, precios y foto
  opcional; se crea con stock 0 kg en ambos locales), cambiar el precio por menor y por mayor (el de mayor no
  puede superar al de menor) y subir o quitar la foto (JPG, PNG o WEBP).
- Solo el **administrador** puede **eliminar** productos, con confirmación. Igual que en PostgreSQL, no se puede
  eliminar un producto que ya tiene ventas (`detalle_venta` lo referencia) ni uno que está en un pedido sin
  entregar; al eliminarlo se borra también su stock (`ON DELETE CASCADE`).
- Los cambios se ven al instante en la tienda y en la venta rápida; las ventas ya registradas conservan su precio.

**Panel operativo (`/operario`, vendedor y operario)**: cola de pedidos del propio local (marca los que
superan el tiempo máximo), venta rápida que descuenta stock (solo roles con permiso de Ventas) y alertas
de stock crítico (< 15 kg).

### Flujo de un pedido web
1. El cliente confirma el carrito → pedido **Pendiente** (se valida stock, pero aún no se descuenta).
2. **Iniciar preparación** → se vuelve a validar y se descuenta `stock_inventario` del local.
3. Delivery: **Enviado** → **Entregado**. Recojo: directamente **Entregado**.
4. Al entregar se crea `venta` + `detalle_venta` con el `id_trabajador` de quien cerró el pedido.

## Estructura

```
src/
  app/(tienda)/      inicio, productos, carrito, contacto (layout con encabezado y ventana de acceso)
  app/login/         página de acceso para los paneles
  app/admin/         panel administrador (Shell valida sesión y permisos)
  app/operario/      panel operativo
  components/        Header, AuthModal/AuthForms, Shell, TablaPedidos, gráficos SVG, tarjetas
  lib/types.ts       tipos 1:1 con las tablas (+ tipos solo de interfaz, marcados)
  lib/data.ts        datos de demostración (locales, trabajadores, productos, stock, compras, ventas)
  lib/hooks.tsx      acceso a datos (localStorage) — cada hook indica su endpoint futuro
  lib/providers.tsx  sesión y carrito
  lib/api.ts         cliente fetch de la API Express (listo, aún sin uso)
  lib/permissions.ts permisos por rol
  lib/validacion.ts  reglas de DNI, RUC, teléfono, correo, kg
```

## Cómo conectar el backend
1. Define `NEXT_PUBLIC_API_URL` (por ejemplo `https://delicias-api.onrender.com`).
2. Sustituye el cuerpo de cada hook de `src/lib/hooks.tsx` por la llamada equivalente de `src/lib/api.ts`
   (los comentarios de cada hook indican el endpoint) y `entrar`/`registrar` de `providers.tsx` por
   `POST /api/auth/login` guardando solo el JWT.
3. Borra `src/lib/crypto.ts` y los `password_hash` de `data.ts`: en el servidor se usa bcrypt.
4. Repite en Express las validaciones de `validacion.ts` y la de stock suficiente (dentro de una transacción
   que inserte `venta` + `detalle_venta` y descuente `stock_inventario`).

## Pendiente para el backend (no se agregó al esquema)
El esquema de 8 tablas **no se modificó**. Para que el sistema funcione completo hacen falta decisiones que
hoy el frontend resuelve con datos que solo viven en `localStorage`:

- **Clientes**: no hay tabla `cliente` (tipo minorista/mayorista, DNI/RUC, nombre, correo, teléfono,
  dirección, contraseña). Hoy se guardan en `delicias.clientes`.
- **Pedidos web**: no hay tabla `pedido` ni `detalle_pedido` (estado, dirección de entrega, cliente, fecha).
  Hoy viven en `delicias.pedidos`; solo al entregarse se convierten en `venta` + `detalle_venta`.
  `venta` no tiene referencia al cliente ni al pedido de origen.
- **Venta en línea sin trabajador**: `venta.id_trabajador` es obligatorio; por eso la venta se registra a
  nombre de quien entrega el pedido. Hay que confirmar si esa es la regla del negocio.
- **Configuración**: interruptores (venta online, delivery, Yape, efectivo) y tiempo máximo de preparación
  no tienen tabla.
- **Costo de envío**: no existe campo; hoy el envío local es S/ 0.00.
- **Stock mínimo**: el umbral de stock bajo (15 kg) es una constante, no un campo de `stock_inventario`.
- **Camal → stock**: `proceso_camal` guarda los kilos totales pero no su reparto por corte ni por local; el
  stock se añade a mano en Inventario.
- **Continuar con Google**: el botón existe en la ventana de inicio de sesión/registro, pero solo muestra un
  aviso. Requiere OAuth de Google en Express (Client ID, ruta de retorno) y la tabla de clientes.
- **Ocultar productos**: como no hay columna `activo` en `producto`, un producto con ventas no se puede quitar
  de la tienda (solo eliminar los que nunca se vendieron). Para "dar de baja" sin perder el historial haría
  falta esa columna.
- **Baja de trabajadores**: como `trabajador` no tiene columna `activo` y `venta.id_trabajador` impide borrar a
  quien ya vendió, la baja se marca anulando su contraseña (`password_hash` empieza con `!`). Con el backend
  conviene agregar `activo BOOLEAN` (o `fecha_baja`) y validar en el login. Tampoco se pueden editar los
  datos de un trabajador todavía.
- **Permisos**: la matriz de permisos por rol está fija en `src/lib/permissions.ts`; el backend debe
  validarla también en cada endpoint (middleware JWT + rol).
- **Fotos de productos**: la tabla `producto` no tiene columna de imagen. Hoy se suben desde
  *Productos y Precios* y se guardan comprimidas en el navegador (`delicias.fotos`). Con Supabase: subir el
  archivo a Supabase Storage y agregar una columna (por ejemplo `imagen_url`) o una tabla aparte.
- **Precios editados**: se guardan en el navegador (`delicias.productos`), así que solo los ve quien los
  cambió en ese mismo navegador. Con la base de datos real se actualizará `producto` y lo verán todos.
- Los precios, el stock y las ventas son **datos de ejemplo** (12 meses de ventas y compras generadas), no los
  reales del negocio.

---

## Conexión con Supabase (datos reales)

La app ya no usa `localStorage` para los datos del negocio. Todo se guarda en Supabase (PostgreSQL) a través de
las rutas `/api` de este mismo proyecto Next.js (carpeta `src/app/api`, lógica en `src/lib/server`).

| Variable de entorno | Para qué |
|---|---|
| `DATABASE_URL` | Cadena de conexión de Supabase (**Transaction pooler**, puerto 6543) con tu contraseña |
| `JWT_SECRET` | Clave para firmar la sesión (mínimo 16 caracteres) |

- **Sesión:** cookie `httpOnly` con un JWT de 12 h; contraseñas con bcrypt. El middleware y cada ruta `/api` validan el rol.
- **Tablas:** `local, trabajador, producto, stock_inventario, compra_ganado, proceso_camal, venta, detalle_venta, cliente, gasto,
  movimiento_inventario, registro_capital, cuenta_cliente, pedido_web, configuracion`.
- **Cargar el Excel:** `node database/cargar_excel.js "C:\ruta\excelFinalCarneceria.xlsx"` (con `DATABASE_URL` definida). Los datos no pasan por GitHub.
- **Pruebas:** `npx tsx pruebas/servicio.test.ts` (lógica de negocio sobre PostgreSQL en memoria).
