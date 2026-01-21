# Guía de Uso de BullMQ para Reportes

**Fecha:** 2026-01-13  
**Objetivo:** Documentar cómo usar BullMQ para reportes programados

---

## ¿Qué es BullMQ?

**BullMQ** es una biblioteca de Node.js para manejar colas de trabajos usando Redis. Permite programar y ejecutar trabajos de forma confiable y escalable.

---

## Arquitectura

```
Usuario → API → ReportsController → ReportQueueService → Redis (Cola)
                                                              ↓
                                                      reportWorker → Genera Reporte
```

---

## Uso Básico

### Programar un Reporte

**Endpoint:** `POST /api/reports/schedule`

**Request:**
```json
{
  "module": "stability",
  "template": "daily-summary",
  "params": {
    "vehicleIds": ["vehicle-1", "vehicle-2"],
    "dateFrom": "2026-01-01",
    "dateTo": "2026-01-31"
  },
  "options": {
    "includeKPIs": true,
    "includeCharts": true
  },
  "schedule": {
    "frequency": "daily",
    "time": "08:00",
    "timezone": "Europe/Madrid",
    "recipients": ["user@example.com"]
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "report-job-id",
    "status": "pending",
    "scheduledAt": "2026-01-14T08:00:00Z"
  }
}
```

### Cancelar un Reporte Programado

**Endpoint:** `DELETE /api/reports/:id`

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "report-job-id",
    "status": "cancelled"
  }
}
```

---

## Frecuencias Disponibles

### Diario
```json
{
  "frequency": "daily",
  "time": "08:00"
}
```
**Patrón cron:** `0 8 * * *` (08:00 todos los días)

### Semanal
```json
{
  "frequency": "weekly",
  "time": "09:00",
  "dayOfWeek": 1
}
```
**Patrón cron:** `0 9 * * 1` (09:00 los lunes)
- `dayOfWeek`: 0=Domingo, 1=Lunes, ..., 6=Sábado

### Mensual
```json
{
  "frequency": "monthly",
  "time": "10:00",
  "dayOfMonth": 1
}
```
**Patrón cron:** `0 10 1 * *` (10:00 día 1 de cada mes)

### Personalizado
```json
{
  "frequency": "0 8 * * 1-5",
  "pattern": "0 8 * * 1-5"
}
```
**Patrón cron directo:** `0 8 * * 1-5` (08:00 de lunes a viernes)

---

## Estados de Trabajo

| Estado | Descripción |
|--------|-------------|
| **waiting** | Trabajo en cola esperando procesamiento |
| **active** | Trabajo siendo procesado actualmente |
| **completed** | Trabajo completado exitosamente |
| **failed** | Trabajo falló (se reintentará automáticamente) |
| **delayed** | Trabajo programado para ejecutarse más tarde |

---

## Reintentos Automáticos

BullMQ reintenta automáticamente trabajos fallidos:

- **Intentos:** 3 intentos por defecto
- **Backoff:** Exponencial (2s, 4s, 8s)
- **Mantenimiento:** 
  - Trabajos completados: 24 horas
  - Trabajos fallidos: 7 días

---

## Monitoreo

### Obtener Estado de un Trabajo

```typescript
import { getReportJobStatus } from '../services/ReportQueueService';

const status = await getReportJobStatus('report-job-id');
console.log(status);
// {
//   exists: true,
//   state: 'waiting',
//   nextRun: Date
// }
```

### Obtener Estadísticas de la Cola

```typescript
import { getQueueStats } from '../services/ReportQueueService';

const stats = await getQueueStats();
console.log(stats);
// {
//   waiting: 5,
//   active: 2,
//   completed: 100,
//   failed: 3,
//   delayed: 10
// }
```

---

## Ventajas vs Sistema Actual

| Aspecto | Actual (node-cron) | BullMQ |
|---------|-------------------|--------|
| **Persistencia** | ❌ Se pierde si cae servidor | ✅ Persiste en Redis |
| **Cola** | ❌ No hay cola | ✅ Cola de trabajos |
| **Cancelación** | ⚠️ Difícil | ✅ Fácil desde API |
| **Monitoreo** | ❌ No | ✅ Sí (estados, estadísticas) |
| **Reintentos** | ❌ No | ✅ Automáticos |
| **Escalabilidad** | ⚠️ Limitada | ✅ Alta (múltiples workers) |

---

## Solución de Problemas

### Trabajo no se ejecuta

1. **Verificar Redis:**
   ```bash
   redis-cli ping
   # Debe responder: PONG
   ```

2. **Verificar worker:**
   - Revisar logs del backend
   - Buscar: "Report worker iniciado"

3. **Verificar trabajo en cola:**
   ```typescript
   const status = await getReportJobStatus('report-job-id');
   console.log(status);
   ```

### Trabajo falla repetidamente

1. **Revisar logs:**
   - Buscar errores en logs del backend
   - Verificar que `processReportAsync` funciona correctamente

2. **Verificar datos:**
   - Asegurar que `jobId` existe en BD
   - Verificar que `schedule.input` tiene datos válidos

---

## Ejemplos

### Ejemplo 1: Reporte Diario de KPIs

```typescript
POST /api/reports/schedule
{
  "module": "panel",
  "template": "kpi-daily",
  "params": {},
  "schedule": {
    "frequency": "daily",
    "time": "08:00",
    "timezone": "Europe/Madrid",
    "recipients": ["manager@example.com"]
  }
}
```

### Ejemplo 2: Reporte Semanal de Estabilidad

```typescript
POST /api/reports/schedule
{
  "module": "stability",
  "template": "weekly-summary",
  "params": {
    "includeEvents": true,
    "includeCharts": true
  },
  "schedule": {
    "frequency": "weekly",
    "time": "09:00",
    "dayOfWeek": 1, // Lunes
    "timezone": "Europe/Madrid"
  }
}
```

### Ejemplo 3: Reporte Mensual Completo

```typescript
POST /api/reports/schedule
{
  "module": "panel",
  "template": "monthly-complete",
  "params": {},
  "schedule": {
    "frequency": "monthly",
    "time": "10:00",
    "dayOfMonth": 1,
    "timezone": "Europe/Madrid"
  }
}
```

---

## Configuración

### Variables de Entorno

```env
REDIS_URL=redis://localhost:6379
REDIS_ENABLED=true
```

### Concurrencia

El worker procesa hasta **3 reportes simultáneamente** por defecto.

Para cambiar:
```typescript
// backend/src/workers/reportWorker.ts
const worker = new Worker('reports', handler, {
    concurrency: 5 // Cambiar a 5
});
```

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
