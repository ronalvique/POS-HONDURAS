# POS Honduras - prototipo v0.1

Primera base ejecutable de un POS local. Incluye catálogo, carrito, registro simple de ventas, descuento de existencias en PostgreSQL y notificaciones en tiempo real mediante Server-Sent Events (SSE).

## Requisitos
- Docker Engine / Docker Desktop y Docker Compose v2
- Acceso a Internet solo para descargar dependencias e imágenes durante la primera compilación

## Arranque
1. Copia `.env.example` a `.env` y cambia `DB_PASSWORD` por una contraseña segura (sin caracteres que requieran codificación en URL).
2. Ejecuta `docker compose up -d --build` desde esta carpeta.
3. Abre `http://localhost:8080` o `http://IP_DEL_EQUIPO:8080` desde otra caja en la misma red.
4. Abre dos navegadores y registra una venta en uno: el inventario se actualizará en ambos mediante SSE.
5. Detén el servicio con `docker compose down` (no uses `-v` salvo que quieras borrar los datos).

## Limitaciones críticas
- **No apto para producción ni para ventas fiscales reales.** No tiene autenticación, permisos, CAI, ISV, pagos, cierres de caja, notas de crédito ni integración SAR.
- Los precios y totales usan float64 en la API de este prototipo; antes de producción migrar a centavos enteros o decimal exacto.
- La API está accesible únicamente mediante el proxy web, pero **sin autenticación**: úsala solo en una red de pruebas confiable.
- No se incluye respaldo ni restauración automatizados todavía.
- La carga inicial de productos ocurre al crear por primera vez el volumen de PostgreSQL.
- SSE es unidireccional y adecuado para avisar cambios; las ventas se confirman mediante HTTP y transacciones SQL.

## Siguiente iteración
Autenticación, empresas, sucursales, roles, migraciones versionadas, caja y modelo fiscal validado con normativa del SAR.

## Seguridad v0.2
- Configure `ADMIN_USER` y `ADMIN_PASSWORD` (mínimo 12 caracteres) en `.env` **antes del primer arranque**. Si ya hay usuarios, no se sobrescribe el administrador.
- Sesiones con cookies HttpOnly y SameSite Strict, token aleatorio de 256 bits, hash SHA-256 almacenado en PostgreSQL, duración 8 horas.
- Contraseñas bcrypt, permisos RBAC comprobados en la API, auditoría básica.
- Roles iniciales: ADMIN, CAJERO, INVENTARIO.
- El administrador puede consultar `GET /api/users` y crear usuarios con `POST /api/users` enviando `{ "username":"caja1", "password":"una-clave-larga", "role":"CAJERO" }` desde una sesión autenticada y con Origin válido. La interfaz de administración de usuarios queda para la siguiente iteración.
- Para actualizar una instalación anterior, conserve el volumen de PostgreSQL y ejecute `docker compose up -d --build`. El esquema de seguridad se crea al iniciar la API.
- **No exponer a Internet ni usar en producción.** Pendiente: HTTPS, rate limiting, recuperación de contraseñas, rotación de credenciales, pruebas de integración, gestión de sesiones y permisos por sucursal.

## Administración v0.3
Entra como administrador y selecciona **Administración** en el menú. Se puede crear usuarios, activar/desactivar, asignar múltiples roles, restablecer contraseñas, crear roles, modificar permisos de roles y consultar las últimas 100 acciones auditadas.

La API protege todas las rutas `/api/admin/*` con el permiso `users.manage`. Los cambios de roles y contraseñas revocan sesiones de los usuarios afectados. El rol `ADMIN` no permite modificar sus permisos desde esta pantalla y un administrador no puede desactivar su propia cuenta ni cambiarse sus propios roles.

### Actualización desde v0.2
1. Realiza una copia de seguridad del volumen PostgreSQL antes de actualizar.
2. Reemplaza los archivos de código, **conserva tu `.env` y el volumen de base de datos**.
3. Ejecuta `docker compose up -d --build` y `docker compose restart web` si Nginx conserva una dirección anterior del backend.
4. Abre `http://localhost:8080` e inicia sesión con tu administrador existente.

**Limitaciones**: esta versión no tiene permisos individuales por usuario, administración por sucursal, bloqueo por intentos fallidos, MFA, HTTPS ni pruebas automatizadas de extremo a extremo. No exponerla a Internet ni usarla para datos reales hasta completar el endurecimiento y las pruebas. Las contraseñas de `.env` compartidas previamente deben rotarse.

## POS Honduras v0.4: organización comercial
- Administración de empresas (razón social, nombre comercial, RTN, dirección, teléfono, correo, estado).
- Administración de sucursales asociadas a empresas y cajas asociadas a sucursales.
- Asignación de sucursales a usuarios con revocación de sesiones.
- Auditoría básica y permisos RBAC separados: `companies.manage`, `branches.manage`, `registers.manage`, `branches.assign`.
- Se mantienen todos los módulos de v0.3 y la base de datos existente.

### Actualización desde v0.3
1. Haz un respaldo real de PostgreSQL antes de reemplazar archivos. Ejemplo desde PowerShell: `docker compose exec -T db pg_dump -U pos -d pos > respaldo-pos.sql`.
2. Conserva tu archivo `.env` actual y el volumen de PostgreSQL. No ejecutes `docker compose down -v`.
3. Reemplaza los archivos del proyecto por los de este ZIP.
4. Ejecuta `docker compose up -d --build` y, si aparece un 502 tras recrear Go, `docker compose restart web`.
5. Inicia sesión con `admin` y entra en **Empresas y sucursales**.

### Límites actuales
- El vínculo de usuario a sucursal **no está aplicado todavía al módulo de ventas**. El endpoint de ventas de v0.3 continúa sin company_id, branch_id ni register_id; no utilizar para operar varias empresas con aislamiento de datos.
- Los permisos de organización controlan las rutas administrativas; la pantalla requiere permisos de empresa y el rol ADMIN los recibe al iniciar la API.
- Desactivar una empresa o sucursal no bloquea automáticamente todas las operaciones de sus descendientes; es una configuración administrativa, no un cierre operativo de caja.
- No se incluyen borrados destructivos. Se utiliza el estado activo/inactivo para preservar historial.
- No hay todavía CAI, integración SAR, licencias comerciales ni control de caja fiscal.
- No verificado con Docker/Go en este entorno. Probar antes de uso productivo.

## v0.5: operación por sucursal y caja (prototipo)

### Qué se incorpora
- Selector de empresa / sucursal / caja en el punto de venta.
- Comprobación de asignaciones de sucursal en el backend, también para ventas, inventario y turnos. El rol ADMIN tiene acceso a todas las sucursales activas.
- Inventario por sucursal (`branch_stock`), inicialmente en cero. No se copia automáticamente el stock global anterior: ese stock no tenía procedencia por sucursal.
- Apertura y cierre básico de turno por caja (`cash_shifts`), con máximo un turno abierto por caja.
- Ventas vinculadas a empresa, sucursal, caja, turno y usuario, con descuento de stock en una transacción PostgreSQL.
- Eventos SSE de ventas/inventario filtrados por sucursal (en una instancia Go).
- Ajuste manual de stock desde el POS, disponible solo para `stock.manage`.

### Actualización sin perder datos
1. Realiza copia de seguridad: `docker compose exec -T db pg_dump -U pos -d pos > respaldo-pos-v04.sql`.
2. Guarda tu `.env` anterior y reemplaza los archivos de código. **Nunca ejecutes `docker compose down -v`**.
3. Ejecuta `docker compose up -d --build` y, si hay 502, `docker compose restart web`.
4. Inicia sesión como ADMIN. Confirma que existe empresa, sucursal y caja activas; asigna sucursales a cajeros.
5. En Punto de venta selecciona una caja. Como el inventario de sucursal inicia en cero, entra en **Ajustar existencias** para cargar cantidades de prueba.
6. Abre caja con fondo inicial; registra una venta; comprueba que disminuye stock en esa sucursal y que otra sucursal no cambia.
7. Cierra caja con el efectivo contado. No hay todavía cálculo de diferencia ni reporte de arqueo.

### Advertencias
- **No apto para facturación fiscal ni producción.** Calcula ISV y genera comprobantes PDF no fiscales, pero no valida CAI, correlativos autorizados, notas de crédito ni integración SAR.
- Los importes del API siguen usando `float64` para cálculos, pendiente de reemplazar por decimales exactos.
- El stock global de v0.4 permanece en `products.stock` como dato histórico, pero v0.5 utiliza `branch_stock` para ventas. No migres stock automáticamente sin conciliación.
- Los ajustes manuales reemplazan cantidades; no generan historial de movimiento. Las transferencias sí registran entradas y salidas.
- Las ventas antiguas permanecen sin referencia a sucursal/caja. No se reasignan de manera arbitraria.
- El cierre registra monto contado, pero no valida cobros ni arqueo; es un turno básico de prueba.
- Requiere pruebas funcionales y de concurrencia en Docker antes de utilizarlo con datos reales.

## v0.6: catálogo e inventario por sucursal
- Nuevo menú **Inventario** para crear y editar productos, asignarlos a sucursales, activar o desactivar su disponibilidad y ajustar existencias.
- Cada producto tiene precio de compra, mayoreo y precio base normal sin ISV. Su tratamiento de ISV puede ser exento, alícuota cero, gravado al 15% o 18%, o una tasa personalizada para conservar configuraciones anteriores.
- Las ventas suman el ISV al precio base, guardan la tasa y categoría usadas por línea y muestran en el PDF los importes exentos, exonerados (no aplicados), gravados al 15% y 18%, alícuota cero y otras tasas. La exoneración permanece en cero hasta definir y capturar su documentación de respaldo.
- Gotenberg genera los comprobantes PDF según el formato configurado: carta, rollo térmico de 58 mm u 80 mm.
- En **Administración > Unidades de producto** se pueden crear, editar y activar unidades como Unidad, Caja, Fardo o Paquete; la unidad se selecciona al crear o editar un producto. La categoría se conserva como dato histórico, pero ya no se muestra en el formulario ni en el inventario.
- Las existencias son independientes por sucursal. Las transferencias descuentan el origen, suman el destino y registran ambos movimientos en una sola transacción.
- Los datos y precios del producto son compartidos por el catálogo; la asignación y las existencias son por sucursal.
- El rol `INVENTARIO` recibe los permisos del módulo. Debe tener sucursales asignadas para poder gestionarlas.
- En la primera aplicación de la migración, los productos existentes se habilitan para las sucursales existentes; las cantidades no se copian ni se alteran.

Actualizar con `docker compose up -d --build`, conservando `.env` y el volumen de PostgreSQL. Haz un respaldo antes de actualizar.

## Respaldos y restauración
- En **Administración > Respaldos y restauración**, un usuario con permiso `users.manage` puede descargar un respaldo PostgreSQL en formato custom `.dump`.
- Para restaurar, carga un `.dump` descargado desde el POS. El servidor valida el archivo, lo restaura en una base temporal y comprueba las tablas principales antes de reemplazar la base activa.
- Antes del reemplazo se guarda automáticamente un respaldo de seguridad descargable desde el aviso de confirmación. Se conservan los 10 respaldos automáticos más recientes en el volumen Docker `backupdata`.
- Restaurar reemplaza los datos actuales e invalida las sesiones. Usa únicamente respaldos de confianza y no elimines el volumen `backupdata` si necesitas conservar los respaldos de seguridad.
- El tamaño máximo de archivo para restauración es 512 MB.
