# 📡 Documentación de APIs - DobackSoft

## OpenAPI/Swagger

La documentación OpenAPI está disponible en:
- **Archivo:** [openapi.yaml](./openapi.yaml)
- **Formato:** OpenAPI 3.0.3

## Endpoints Principales

### Autenticación
- `POST /api/auth/login` - Iniciar sesión
- `POST /api/auth/logout` - Cerrar sesión
- `GET /api/auth/me` - Usuario actual

### Dashboard y KPIs
- `GET /api/kpis/summary` - Resumen de KPIs
- `GET /api/dashboard/summary` - Resumen del dashboard

### Sesiones
- `GET /api/telemetry-v2/sessions` - Listar sesiones
- `GET /api/telemetry-v2/sessions/:id/route` - Ruta GPS completa
- `GET /api/telemetry-v2/sessions/:id/route/overview` - Ruta simplificada (500-2000 puntos)
- `GET /api/telemetry-v2/sessions/:id/route/range` - Ruta por ventana temporal
- `GET /api/telemetry-v2/sessions/:id/events` - Eventos de sesión

### Upload
- `POST /api/mass-upload/upload-multiple` - Subida múltiple de archivos
- `POST /api/upload/unified` - Subida unificada

### Eventos
- `POST /api/generate-events` - Generar eventos para todas las sesiones
- `POST /api/generate-events/session/:id` - Regenerar eventos de una sesión

### Geofences
- `GET /api/geofences` - Listar geocercas
- `POST /api/geofences` - Crear geocerca
- `PUT /api/geofences/:id` - Actualizar geocerca
- `DELETE /api/geofences/:id` - Eliminar geocerca

### Vehículos
- `GET /api/vehicles` - Listar vehículos
- `POST /api/vehicles` - Crear vehículo
- `GET /api/vehicles/:id` - Detalle de vehículo

### Reportes
- `POST /api/reports/generate` - Generar reporte PDF
- `GET /api/reports/:id/file` - Descargar reporte

## Autenticación

Todos los endpoints (excepto `/api/auth/login`) requieren autenticación JWT:

```http
Authorization: Bearer <jwt-token>
```

## Documentación Completa

Para documentación detallada de cada endpoint, ver:
- [ENDPOINTS_COMPLETOS_DOBACKSOFT_V3.md](../API/ENDPOINTS_COMPLETOS_DOBACKSOFT_V3.md)
- [openapi.yaml](./openapi.yaml) - Especificación OpenAPI

## Notas

- **Puerto Backend:** 9998
- **Puerto Frontend:** 5174
- **Base URL Desarrollo:** `http://localhost:9998/api`
- **Base URL Producción:** `https://api.dobacksoft.com/api`
