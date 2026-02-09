# Cómo Verificar Reportes Programados (BullMQ)

**Guía completa para verificar y usar reportes programados**

---

## ⚠️ IMPORTANTE: Scheduler no activo

**No hay scheduler activo todavía.** La ejecución automática de reportes programados (cron/BullMQ) no está garantizada en el estado actual. No asumir que los reportes se generan o envían automáticamente; la programación puede requerir ejecución manual o despliegue del worker/scheduler en futuras fases.

---

## 🎯 ¿Qué Son los Reportes Programados?

Los **reportes programados** son reportes PDF que se generan automáticamente según un horario (diario, semanal, mensual).

**Ejemplos:**
- Reporte diario de KPIs a las 08:00
- Reporte semanal de estabilidad los lunes a las 09:00
- Reporte mensual completo el día 1 a las 10:00

---

## 📍 Dónde se Programan

### Endpoint de Programación

**POST** `/api/reports/schedule`

**Ubicación:** `backend/src/controllers/ReportsController.ts` (línea ~157)

**Request:**
```json
{
  "module": "stability",
  "template": "daily-summary",
  "params": {
    "vehicleIds": ["vehicle-1"],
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
    "id": "report-job-123",
    "status": "pending",
    "scheduledAt": "2026-01-14T08:00:00Z"
  }
}
```

---

## 🔄 Dónde se Generan

### Worker de BullMQ

**Archivo:** `backend/src/workers/reportWorker.ts`

**Proceso:**
1. BullMQ detecta que es hora de ejecutar el reporte
2. Worker recibe el trabajo automáticamente
3. Worker llama a `processReportAsync()` en `ReportsController`
4. Se genera el PDF
5. Se guarda en `temp/reports/`
6. Se actualiza el estado en la base de datos

**Logs esperados:**
```
🔄 Procesando reporte programado { jobId: 'report-job-123' }
Generando PDF del reporte { jobId: 'report-job-123' }
PDF generado exitosamente { jobId: 'report-job-123' }
✅ Reporte procesado exitosamente { jobId: 'report-job-123' }
```

---

## 📊 Qué Genera

### Tipos de Reportes Disponibles

#### 1. Reporte de Estabilidad
```json
{
  "module": "stability",
  "template": "daily-summary"
}
```
**Genera:** PDF con análisis de estabilidad, eventos, gráficas

#### 2. Reporte de Panel/KPIs
```json
{
  "module": "panel",
  "template": "kpi-daily"
}
```
**Genera:** PDF con KPIs principales, métricas, resumen ejecutivo

#### 3. Reporte Completo
```json
{
  "module": "panel",
  "template": "monthly-complete"
}
```
**Genera:** PDF completo con todos los datos, gráficas, análisis

### Contenido del PDF

- **Métricas principales:** KPIs, estadísticas
- **Gráficas:** Evolución de datos, tendencias
- **Eventos:** Eventos críticos detectados
- **Análisis:** Resumen y conclusiones
- **Mapas:** Ubicaciones GPS (si aplica)

---

## ✅ Cómo Verificar que Funciona

### Método 1: Verificar Métricas de BullMQ

**Endpoint:**
```bash
GET /api/observability/cache-queue-metrics
Authorization: Bearer YOUR_TOKEN
```

**Response esperada:**
```json
{
  "success": true,
  "data": {
    "queue": {
      "waiting": 0,
      "active": 0,
      "completed": 5,
      "failed": 0,
      "delayed": 2,  // ← Reportes programados esperando
      "available": true  // ← BullMQ funcionando
    }
  }
}
```

**Si `delayed > 0`:** ✅ Hay reportes programados  
**Si `available: true`:** ✅ BullMQ funcionando

---

### Método 2: Programar un Reporte de Prueba

**1. Programar reporte:**
```bash
POST /api/reports/schedule
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN

{
  "module": "stability",
  "template": "daily-summary",
  "schedule": {
    "frequency": "daily",
    "time": "08:00",
    "timezone": "Europe/Madrid"
  }
}
```

**2. Verificar que se programó:**
```bash
GET /api/observability/cache-queue-metrics
```

**Debe mostrar:** `delayed: 1` (o más si hay otros)

**3. Verificar estado del trabajo:**
```typescript
// Desde código o API
import { getReportJobStatus } from '../services/ReportQueueService';

const status = await getReportJobStatus('report-job-123');
console.log(status);
// {
//   exists: true,
//   state: 'scheduled',
//   nextRun: Date
// }
```

---

### Método 3: Verificar en Base de Datos

**Tabla:** `Report`

**Query:**
```sql
SELECT 
  id,
  status,
  "createdAt",
  "scheduledAt",
  "filePath"
FROM "Report"
WHERE status IN ('PENDING', 'READY', 'PROCESSING')
ORDER BY "createdAt" DESC
LIMIT 10;
```

**Estados:**
- `PENDING`: Programado, esperando ejecución
- `PROCESSING`: Generándose actualmente
- `READY`: Generado y listo
- `FAILED`: Falló al generar

---

### Método 4: Verificar Logs del Backend

**Buscar en logs:**

**Al programar:**
```
✅ Reporte programado en BullMQ { jobId: 'report-job-123' }
```

**Al ejecutarse:**
```
🔄 Procesando reporte programado { jobId: 'report-job-123' }
Generando PDF del reporte { jobId: 'report-job-123' }
✅ Reporte procesado exitosamente { jobId: 'report-job-123' }
```

**Si ves estos logs:** ✅ BullMQ está funcionando

---

### Método 5: Verificar Archivos Generados

**Ubicación:** `backend/temp/reports/`

**Listar archivos:**
```powershell
Get-ChildItem backend\temp\reports\*.pdf | Sort-Object LastWriteTime -Descending
```

**Si hay archivos PDF recientes:** ✅ Reportes se están generando

---

## 🧪 Test Completo: Programar y Verificar

### Paso 1: Programar Reporte

```bash
curl -X POST http://localhost:9998/api/reports/schedule \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "module": "stability",
    "template": "daily-summary",
    "schedule": {
      "frequency": "daily",
      "time": "08:00",
      "timezone": "Europe/Madrid"
    }
  }'
```

**Guarda el `id` de la respuesta.**

### Paso 2: Verificar en Cola

```bash
curl http://localhost:9998/api/observability/cache-queue-metrics \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Verificar:** `queue.delayed >= 1`

### Paso 3: Esperar Ejecución

**Si programaste para "ahora" o "próximos minutos":**
- Esperar 1-2 minutos
- Verificar logs del backend
- Verificar archivos en `temp/reports/`

**Si programaste para más tarde:**
- Verificar `nextRun` en estado del trabajo
- Esperar hasta esa hora

### Paso 4: Verificar Resultado

```bash
# Ver reportes generados
GET /api/reports

# O verificar archivo
ls backend/temp/reports/
```

---

## 🚨 Problemas Comunes

### BullMQ No Funciona

**Síntomas:**
- `queue.available: false` en métricas
- No se pueden programar reportes
- Logs muestran "Redis no disponible"

**Solución:**
1. Verificar Redis corriendo:
   ```powershell
   Test-NetConnection localhost -Port 6379
   ```
2. Verificar variables de entorno:
   ```env
   REDIS_URL=redis://localhost:6379
   REDIS_ENABLED=true
   ```
3. Reiniciar backend

### Reportes No se Ejecutan

**Síntomas:**
- Reportes programados pero no se generan
- `delayed > 0` pero nunca se ejecutan

**Solución:**
1. Verificar worker iniciado:
   - Buscar en logs: "Report worker iniciado"
2. Verificar trabajos en cola:
   ```bash
   GET /api/observability/cache-queue-metrics
   ```
3. Verificar errores en logs:
   - Buscar: "Error procesando reporte"

### Reportes Fallan

**Síntomas:**
- Estado `FAILED` en base de datos
- Logs muestran errores

**Solución:**
1. Verificar logs de error:
   - Buscar: "Error en procesamiento asíncrono"
2. Verificar datos:
   - Asegurar que `jobId` existe en BD
   - Verificar que `schedule.input` tiene datos válidos
3. Verificar permisos:
   - Asegurar que `temp/reports/` es escribible

---

## 📋 Checklist de Verificación

### BullMQ Funcionando

- [ ] `queue.available: true` en métricas
- [ ] Logs muestran "Report worker iniciado"
- [ ] Se pueden programar reportes (sin errores)
- [ ] `delayed` aumenta al programar

### Reportes Generándose

- [ ] Logs muestran "Procesando reporte programado"
- [ ] Archivos PDF aparecen en `temp/reports/`
- [ ] Estado cambia a `READY` en base de datos
- [ ] No hay errores en logs

---

## 🎯 Resumen

| Aspecto | Dónde | Cómo Verificar |
|---------|-------|----------------|
| **Programar** | `POST /api/reports/schedule` | Response con `id` |
| **Generar** | `backend/src/workers/reportWorker.ts` | Logs del worker |
| **Guardar** | `backend/temp/reports/` | Listar archivos PDF |
| **Estado** | Tabla `Report` en BD | Query SQL o API |
| **Cola** | BullMQ en Redis | `/api/observability/cache-queue-metrics` |

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
