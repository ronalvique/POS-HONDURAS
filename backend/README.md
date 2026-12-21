# POS Honduras v0.6 - avance de catálogo (NO instalable aún)

Este paquete contiene un primer borrador de esquema SQL y rutas Go de catálogo. **No constituye la versión 0.6 completa ni debe aplicarse a una base de datos de producción.**

Pendiente de integrar y probar sobre el código fuente de v0.5:
- Pantalla React Productos, con selección inicial de sucursal.
- Separar Ajustar existencias del POS.
- Actualizar `GET /api/products`, `POST /api/sales` y movimientos de stock para artículos sin inventario y servicios.
- Crear movimientos de inventario transaccionales, sin sobrescribir saldos.
- Implementar selección de precio mayorista/público, cálculo fiscal preciso, pruebas y migraciones versionadas.

No ejecutes catalog.sql directamente en tu instalación actual. Conserva tu `.env` y el volumen PostgreSQL.
