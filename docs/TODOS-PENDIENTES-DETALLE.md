# ⚠️ TODOs Pendientes - Detalle

**Fecha:** 2026-01-13  
**Estado:** Requieren configuración adicional

---

## 📋 LOS 2 TODOs PENDIENTES PRINCIPALES

### **1. Configuración de Observabilidad** ⚠️

**Archivo:** `backend/src/controllers/ObservabilityController.ts`  
**Líneas:** 1237-1239  
**Método:** `updateObservabilitySettings()`

**Código actual:**
```typescript
// TODO: Validar configuración
// TODO: Guardar en base de datos
// TODO: Aplicar cambios en tiempo real
```

**¿Qué requiere?**
1. **Modelo Prisma:** Crear `ObservabilitySettings` en `schema.prisma`
2. **Validación:** Implementar validación de configuración (niveles de log, retención, etc.)
3. **Persistencia:** Guardar configuración en base de datos
4. **Aplicación en tiempo real:** Actualizar configuración del logger sin reiniciar

**Prioridad:** Media  
**Complejidad:** Media-Alta

**Pasos para implementar:**
1. Crear modelo en `prisma/schema.prisma`:
```prisma
model ObservabilitySettings {
  id             String   @id @default(uuid())
  organizationId String   @unique
  logging        Json     // Configuración de logging
  metrics        Json     // Configuración de métricas
  alerts         Json     // Configuración de alertas
  retention      Json     // Configuración de retención
  updatedAt      DateTime @updatedAt
  createdAt      DateTime @default(now())
  
  Organization   Organization @relation(fields: [organizationId], references: [id])
  
  @@map("observability_settings")
}
```

2. Ejecutar migración: `npx prisma migrate dev`
3. Implementar validación de configuración
4. Implementar guardado en BD
5. Implementar aplicación en tiempo real (actualizar logger dinámicamente)

---

### **2. Programación de Reportes en BullMQ** ⚠️

**Archivo:** `backend/src/controllers/ReportsController.ts`  
**Líneas:** 157, 365  
**Métodos:** `scheduleReport()`, `cancelReport()`

**Código actual:**
```typescript
// TODO: Programar en BullMQ
// await this.scheduleReportJob(jobId, schedule);

// TODO: Cancelar job en BullMQ si está en cola
```

**¿Qué requiere?**
1. **Instalar BullMQ:** `npm install bullmq ioredis`
2. **Configurar Redis:** Servidor Redis para colas
3. **Crear cola de trabajos:** Configurar cola de reportes
4. **Crear worker:** Procesar trabajos de reportes
5. **Integrar:** Conectar con el sistema de reportes existente

**Prioridad:** Media  
**Complejidad:** Media

**Pasos para implementar:**
1. Instalar dependencias:
```bash
npm install bullmq ioredis
npm install --save-dev @types/ioredis
```

2. Configurar Redis (variable de entorno):
```env
REDIS_URL=redis://localhost:6379
```

3. Crear servicio de cola:
```typescript
// backend/src/services/ReportQueueService.ts
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

const connection = new Redis(process.env.REDIS_URL);
export const reportQueue = new Queue('reports', { connection });
```

4. Crear worker:
```typescript
// backend/src/workers/reportWorker.ts
import { Worker } from 'bullmq';
import { processReport } from '../services/ReportProcessor';

const worker = new Worker('reports', processReport, { connection });
```

5. Integrar en `ReportsController`:
```typescript
await reportQueue.add('generate-report', { jobId, schedule });
```

---

## 📊 RESUMEN

| TODO | Archivo | Línea | Prioridad | Complejidad | Requiere |
|------|---------|-------|-----------|-------------|----------|
| **Configuración Observabilidad** | ObservabilityController.ts | 1237-1239 | Media | Media-Alta | Modelo Prisma + Validación |
| **BullMQ Reports** | ReportsController.ts | 157, 365 | Media | Media | Redis + BullMQ |

---

## ✅ OPCIONAL: Otros TODOs Menores

### **3. Ejecución Real de Tests** (Prioridad Baja)
**Archivo:** `ObservabilityController.ts:983`  
**Requiere:** Integración con framework de testing (Jest, Vitest, etc.)  
**Complejidad:** Alta  
**Nota:** Menos crítico, puede implementarse más adelante

---

## 🎯 RECOMENDACIÓN

**Orden sugerido de implementación:**
1. **BullMQ Reports** (más simple, impacto inmediato)
2. **Configuración Observabilidad** (más complejo, pero muy útil)

**¿Quieres que implemente alguno de estos?**

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
