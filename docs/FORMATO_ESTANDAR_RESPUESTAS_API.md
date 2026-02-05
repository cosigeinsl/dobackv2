# 📡 Formato Estándar de Respuestas API - DobackSoft

**Fecha:** 2026-01-23  
**Versión:** 1.0  
**Estado:** ✅ IMPLEMENTADO

---

## 📋 Formato Estándar

### Respuesta Exitosa

```typescript
{
    success: true,
    data: T,           // Datos de la respuesta
    timestamp?: string // ISO 8601 timestamp (opcional)
}
```

**Ejemplo:**
```json
{
    "success": true,
    "data": {
        "clusters": [...],
        "ranking": [...],
        "statistics": {...}
    },
    "timestamp": "2026-01-23T10:30:00.000Z"
}
```

### Respuesta de Error

```typescript
{
    success: false,
    error: string,     // Mensaje de error
    code?: string,      // Código de error (opcional)
    timestamp?: string // ISO 8601 timestamp (opcional)
}
```

**Ejemplos:**

**Error de validación (400):**
```json
{
    "success": false,
    "error": "Rango de fechas obligatorio: from y to (YYYY-MM-DD)",
    "code": "VALIDATION_ERROR",
    "timestamp": "2026-01-23T10:30:00.000Z"
}
```

**Error de autenticación (401):**
```json
{
    "success": false,
    "error": "No autorizado",
    "code": "UNAUTHORIZED",
    "timestamp": "2026-01-23T10:30:00.000Z"
}
```

**Error de servidor (500):**
```json
{
    "success": false,
    "error": "Error interno del servidor",
    "code": "INTERNAL_ERROR",
    "timestamp": "2026-01-23T10:30:00.000Z"
}
```

---

## 🛠️ Uso en Backend

### Utilidades Disponibles

**Archivo:** `backend/src/utils/apiResponse.ts`

#### Enviar Respuesta Exitosa

```typescript
import { sendSuccess } from '../utils/apiResponse';

// Respuesta simple
sendSuccess(res, { clusters: [], ranking: [] });

// Con código de estado personalizado
sendSuccess(res, data, 201);
```

#### Enviar Respuesta de Error

```typescript
import { sendError, sendValidationError, sendNotFoundError } from '../utils/apiResponse';

// Error genérico
sendError(res, 'Error procesando datos', 500, 'PROCESSING_ERROR');

// Error de validación
sendValidationError(res, 'Rango de fechas obligatorio');

// Error de no encontrado
sendNotFoundError(res, 'Sesión');
```

#### Normalizar Respuesta Existente

```typescript
import { normalizeResponse } from '../utils/apiResponse';

// Si ya tienes datos y quieres asegurar formato estándar
const normalized = normalizeResponse(myData);
res.json(normalized);
```

#### Wrapper para Handlers

```typescript
import { wrapResponse } from '../utils/apiResponse';

// Envolver handler automáticamente
router.get('/endpoint', wrapResponse(async (req, res) => {
    const data = await getData();
    return data; // Se normaliza automáticamente
}));
```

---

## 📝 Migración de Endpoints Existentes

### Antes

```typescript
router.get('/endpoint', async (req, res) => {
    try {
        const data = await getData();
        res.json(data); // ❌ Formato inconsistente
    } catch (error) {
        res.status(500).json({ error: error.message }); // ❌ Formato inconsistente
    }
});
```

### Después

```typescript
import { sendSuccess, sendError } from '../utils/apiResponse';

router.get('/endpoint', async (req, res) => {
    try {
        const data = await getData();
        sendSuccess(res, data); // ✅ Formato estándar
    } catch (error: any) {
        sendError(res, error, 500); // ✅ Formato estándar
    }
});
```

---

## 🔍 Códigos de Error Estándar

### Códigos Comunes

- `VALIDATION_ERROR` - Error de validación (400)
- `UNAUTHORIZED` - No autorizado (401)
- `FORBIDDEN` - Acceso prohibido (403)
- `NOT_FOUND` - Recurso no encontrado (404)
- `CONFLICT` - Conflicto (409)
- `INTERNAL_ERROR` - Error interno del servidor (500)
- `SERVICE_UNAVAILABLE` - Servicio no disponible (503)

### Códigos Específicos

- `SESSION_NOT_FOUND` - Sesión no encontrada
- `VEHICLE_NOT_FOUND` - Vehículo no encontrado
- `INVALID_DATE_RANGE` - Rango de fechas inválido
- `MISSING_ORGANIZATION_ID` - Organization ID faltante

---

## 📊 Ejemplos por Tipo de Endpoint

### GET - Listar Recursos

```typescript
// Endpoint: GET /api/vehicles
sendSuccess(res, {
    vehicles: [...],
    total: 10,
    page: 1,
    limit: 50
});
```

### GET - Obtener Recurso Específico

```typescript
// Endpoint: GET /api/vehicles/:id
const vehicle = await getVehicle(id);
if (!vehicle) {
    sendNotFoundError(res, 'Vehículo');
    return;
}
sendSuccess(res, vehicle);
```

### POST - Crear Recurso

```typescript
// Endpoint: POST /api/vehicles
const vehicle = await createVehicle(data);
sendSuccess(res, vehicle, 201);
```

### PUT - Actualizar Recurso

```typescript
// Endpoint: PUT /api/vehicles/:id
const vehicle = await updateVehicle(id, data);
sendSuccess(res, vehicle);
```

### DELETE - Eliminar Recurso

```typescript
// Endpoint: DELETE /api/vehicles/:id
await deleteVehicle(id);
sendSuccess(res, { success: true });
```

---

## 🔄 Compatibilidad con Frontend

### Manejo en Frontend

**Archivo:** `frontend/src/services/api.ts`

```typescript
// El apiService ya maneja el formato estándar
const response = await apiService.get('/api/endpoint');

// response.data contiene los datos si success === true
// response.error contiene el error si success === false

if (response.success) {
    const data = response.data;
    // Usar datos
} else {
    const error = response.error;
    // Manejar error
}
```

---

## ✅ Checklist de Migración

Para migrar un endpoint:

- [ ] Importar utilidades de `apiResponse.ts`
- [ ] Reemplazar `res.json(data)` por `sendSuccess(res, data)`
- [ ] Reemplazar `res.status(500).json({ error })` por `sendError(res, error, 500)`
- [ ] Añadir códigos de error apropiados
- [ ] Probar endpoint
- [ ] Verificar que frontend funciona correctamente

---

## 📝 Notas

- El formato estándar es **opcional** - endpoints existentes siguen funcionando
- La migración es **gradual** - no requiere cambiar todo de una vez
- El middleware de respuesta normaliza automáticamente cuando es posible
- Los helpers hacen el código más limpio y mantenible

---

**Última actualización:** 2026-01-23
