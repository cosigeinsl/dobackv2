# 📋 Plan de Implementación: Redis + BullMQ + Caché

**Fecha:** 2026-01-13  
**Objetivo:** Implementar Redis para caché y BullMQ para automatización de reportes  
**Duración estimada:** 4-6 horas  
**Prioridad:** Alta

---

## 🎯 OBJETIVOS

1. ✅ **Implementar Redis** para caché persistente y compartido
2. ✅ **Migrar caché actual** de memoria a Redis
3. ✅ **Implementar BullMQ** para reportes programados
4. ✅ **Mejorar rendimiento** (200-500x más rápido en cache hits)
5. ✅ **Reducir carga en BD** (-75% con múltiples instancias)

---

## 📊 FASES DEL PLAN

### **FASE 1: Instalación y Configuración de Redis** ⏱️ 30-45 min

#### **1.1 Instalar Redis**
- [ ] **Windows:**
  ```powershell
  # Opción 1: Chocolatey
  choco install redis-64
  
  # Opción 2: Docker (recomendado)
  docker run -d -p 6379:6379 --name redis-dobacksoft redis:alpine
  ```

- [ ] **Verificar instalación:**
  ```powershell
  redis-cli ping
  # Debe responder: PONG
  ```

#### **1.2 Configurar Variables de Entorno**
- [ ] Editar `backend/config.env`:
  ```env
  # Redis Configuration
  REDIS_URL=redis://localhost:6379
  REDIS_ENABLED=true
  REDIS_TTL_DEFAULT=300  # 5 minutos por defecto
  ```

#### **1.3 Instalar Dependencias Node.js**
- [ ] Instalar paquetes necesarios:
  ```bash
  cd backend
  npm install redis ioredis bullmq
  npm install --save-dev @types/ioredis
  ```

#### **1.4 Verificar Conexión**
- [ ] Probar conexión desde código:
  ```typescript
  // Test script
  import { redisService } from './services/redisService';
  await redisService.connect();
  await redisService.set('test', 'value', { ttl: 60 });
  const value = await redisService.get('test');
  console.log('Redis funcionando:', value === 'value');
  ```

**✅ Criterio de éxito:** Redis responde correctamente y se puede leer/escribir

---

### **FASE 2: Migración de Caché a Redis** ⏱️ 1-2 horas

#### **2.1 Actualizar redisService**
- [ ] Revisar `backend/src/services/redisService.ts`
- [ ] Asegurar que funciona correctamente
- [ ] Añadir métodos adicionales si faltan:
  ```typescript
  // Métodos necesarios:
  - get<T>(key: string): Promise<T | null>
  - set(key: string, value: any, options?: CacheOptions): Promise<void>
  - del(key: string): Promise<void>
  - exists(key: string): Promise<boolean>
  - keys(pattern: string): Promise<string[]>
  ```

#### **2.2 Migrar CacheService**
- [ ] Archivo: `backend/src/services/CacheService.ts`
- [ ] Cambiar de `Map` en memoria a Redis:
  ```typescript
  // Antes:
  private static cache = new Map<string, CacheEntry<any>>();
  
  // Después:
  import { redisService } from './redisService';
  // Usar redisService.get/set/del
  ```

#### **2.3 Migrar ReportCache**
- [ ] Archivo: `backend/src/utils/cache/ReportCache.ts`
- [ ] Migrar a Redis manteniendo TTLs específicos:
  ```typescript
  // Mantener TTLs:
  - DEFAULT_TTL: 5 minutos
  - SESSION_DATA_TTL: 10 minutos
  - METRICS_TTL: 15 minutos
  - CHART_TTL: 30 minutos
  ```

#### **2.4 Migrar KPICacheService**
- [ ] Archivo: `backend/src/services/KPICacheService.ts`
- [ ] Migrar a Redis con TTL de 5 minutos

#### **2.5 Actualizar unifiedCacheMiddleware**
- [ ] Archivo: `backend/src/middleware/optimization.ts`
- [ ] Verificar que usa `redisService` correctamente
- [ ] Asegurar que los headers de caché funcionan

#### **2.6 Actualizar cacheMiddleware**
- [ ] Archivo: `backend/src/middleware/cache.ts`
- [ ] Verificar que usa `redisService` correctamente

**✅ Criterio de éxito:** Todos los servicios de caché usan Redis, no hay errores

---

### **FASE 3: Implementar BullMQ para Reportes** ⏱️ 1.5-2 horas

#### **3.1 Crear Servicio de Cola de Reportes**
- [ ] Crear `backend/src/services/ReportQueueService.ts`:
  ```typescript
  import { Queue } from 'bullmq';
  import { Redis } from 'ioredis';
  
  const connection = new Redis(process.env.REDIS_URL);
  export const reportQueue = new Queue('reports', { connection });
  
  export async function scheduleReportJob(jobId: string, schedule: any) {
    // Implementar programación
  }
  
  export async function cancelReportJob(jobId: string) {
    // Implementar cancelación
  }
  ```

#### **3.2 Crear Worker de Reportes**
- [ ] Crear `backend/src/workers/reportWorker.ts`:
  ```typescript
  import { Worker } from 'bullmq';
  import { Redis } from 'ioredis';
  import { processReport } from '../services/ReportProcessor';
  
  const connection = new Redis(process.env.REDIS_URL);
  
  const worker = new Worker('reports', async (job) => {
    const { jobId, schedule } = job.data;
    await processReport(jobId);
  }, { connection });
  
  worker.on('completed', (job) => {
    logger.info('Reporte completado', { jobId: job.id });
  });
  
  worker.on('failed', (job, err) => {
    logger.error('Error procesando reporte', { jobId: job?.id, error: err });
  });
  ```

#### **3.3 Integrar en ReportsController**
- [ ] Archivo: `backend/src/controllers/ReportsController.ts`
- [ ] Actualizar `scheduleReport()`:
  ```typescript
  import { scheduleReportJob } from '../services/ReportQueueService';
  
  // Reemplazar TODO con:
  await scheduleReportJob(jobId, schedule);
  ```
- [ ] Actualizar `cancelReport()`:
  ```typescript
  import { cancelReportJob } from '../services/ReportQueueService';
  
  // Reemplazar TODO con:
  await cancelReportJob(id);
  ```

#### **3.4 Inicializar Worker al Iniciar Backend**
- [ ] Archivo: `backend/src/index.ts`
- [ ] Importar y inicializar worker:
  ```typescript
  import './workers/reportWorker';
  logger.info('✅ Report worker iniciado');
  ```

#### **3.5 Implementar Programación de Reportes**
- [ ] Implementar lógica de programación:
  ```typescript
  // Convertir schedule a patrón cron
  // - daily: '0 8 * * *' (08:00 todos los días)
  // - weekly: '0 8 * * 1' (08:00 los lunes)
  // - monthly: '0 8 1 * *' (08:00 día 1 de cada mes)
  ```

**✅ Criterio de éxito:** Reportes se programan correctamente y se ejecutan automáticamente

---

### **FASE 4: Testing y Validación** ⏱️ 1 hora

#### **4.1 Testing de Caché**
- [ ] Probar caché de KPIs:
  ```typescript
  // Primera llamada: debe ser lenta (800-1200 ms)
  // Segunda llamada: debe ser rápida (2-5 ms desde Redis)
  ```
- [ ] Probar persistencia:
  ```typescript
  // Guardar en caché
  // Reiniciar servidor
  // Verificar que el caché persiste
  ```
- [ ] Probar invalidación:
  ```typescript
  // Guardar en caché
  // Invalidar
  // Verificar que se elimina correctamente
  ```

#### **4.2 Testing de BullMQ**
- [ ] Probar programación de reporte:
  ```typescript
  // Programar reporte diario
  // Verificar que se crea en cola
  // Esperar ejecución
  // Verificar que se genera correctamente
  ```
- [ ] Probar cancelación:
  ```typescript
  // Programar reporte
  // Cancelar antes de ejecutar
  // Verificar que se cancela correctamente
  ```

#### **4.3 Testing de Rendimiento**
- [ ] Medir tiempos de respuesta:
  - [ ] KPIs sin caché: ~800-1200 ms
  - [ ] KPIs con caché: ~2-5 ms
  - [ ] Hotspots sin caché: ~2000-5000 ms
  - [ ] Hotspots con caché: ~5-10 ms
- [ ] Medir carga en BD:
  - [ ] Antes: X queries/segundo
  - [ ] Después: X * 0.25 queries/segundo (75% reducción)

**✅ Criterio de éxito:** Todos los tests pasan, rendimiento mejorado

---

### **FASE 5: Documentación y Despliegue** ⏱️ 30-45 min

#### **5.1 Documentación**
- [ ] Crear guía de uso de Redis
- [ ] Documentar configuración de BullMQ
- [ ] Documentar invalidación de caché
- [ ] Actualizar README con instrucciones

#### **5.2 Configuración de Producción**
- [ ] Configurar Redis en producción
- [ ] Configurar variables de entorno
- [ ] Configurar persistencia de Redis (RDB/AOF)
- [ ] Configurar backup de Redis

#### **5.3 Monitoreo**
- [ ] Añadir métricas de caché:
  - [ ] Cache hit rate
  - [ ] Cache miss rate
  - [ ] Tiempo promedio de respuesta
- [ ] Añadir métricas de BullMQ:
  - [ ] Trabajos en cola
  - [ ] Trabajos completados
  - [ ] Trabajos fallidos

**✅ Criterio de éxito:** Documentación completa, sistema listo para producción

---

## 📊 RESUMEN DE TAREAS

| Fase | Tareas | Tiempo | Prioridad |
|------|--------|--------|-----------|
| **1. Instalación Redis** | 4 tareas | 30-45 min | 🔴 Alta |
| **2. Migración Caché** | 6 tareas | 1-2 horas | 🔴 Alta |
| **3. Implementar BullMQ** | 5 tareas | 1.5-2 horas | 🟡 Media |
| **4. Testing** | 3 tareas | 1 hora | 🔴 Alta |
| **5. Documentación** | 3 tareas | 30-45 min | 🟢 Baja |
| **TOTAL** | **21 tareas** | **4-6 horas** | |

---

## 🎯 PRIORIDADES

### **Prioridad Alta (Hacer Primero):**
1. ✅ Instalar Redis
2. ✅ Migrar caché a Redis
3. ✅ Testing básico

### **Prioridad Media (Hacer Después):**
4. ✅ Implementar BullMQ
5. ✅ Testing de BullMQ

### **Prioridad Baja (Opcional):**
6. ⚠️ Documentación detallada
7. ⚠️ Monitoreo avanzado

---

## ⚠️ RIESGOS Y MITIGACIONES

### **Riesgo 1: Redis no disponible**
- **Mitigación:** El sistema funciona en modo degradado (sin caché)
- **Impacto:** Bajo (ya implementado en `redisService`)

### **Riesgo 2: Migración de caché rompe funcionalidad**
- **Mitigación:** Testing exhaustivo antes de desplegar
- **Impacto:** Medio

### **Riesgo 3: BullMQ no funciona correctamente**
- **Mitigación:** Testing de programación y ejecución
- **Impacto:** Medio

---

## ✅ CHECKLIST FINAL

Antes de considerar completado:

- [ ] Redis instalado y funcionando
- [ ] Variables de entorno configuradas
- [ ] Todos los servicios de caché migrados a Redis
- [ ] BullMQ implementado y funcionando
- [ ] Reportes se programan correctamente
- [ ] Reportes se ejecutan automáticamente
- [ ] Testing completo realizado
- [ ] Rendimiento mejorado (verificado)
- [ ] Documentación actualizada
- [ ] Sistema listo para producción

---

## 📈 MÉTRICAS DE ÉXITO

### **Rendimiento:**
- ✅ Cache hit rate: >85% (múltiples instancias)
- ✅ Tiempo de respuesta: <5 ms (cache hits)
- ✅ Reducción carga BD: >75%

### **Funcionalidad:**
- ✅ Reportes se programan correctamente
- ✅ Reportes se ejecutan automáticamente
- ✅ Caché persiste entre reinicios

---

## 🚀 SIGUIENTE PASO

**Empezar con FASE 1: Instalación y Configuración de Redis**

¿Quieres que empiece con la implementación?

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
