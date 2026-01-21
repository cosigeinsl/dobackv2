# 🔍 COMPARACIÓN: Subida Automática vs Ingesta Automática

**Fecha:** 16 de enero de 2026

---

## 📋 RESUMEN EJECUTIVO

Se han identificado **DOS sistemas diferentes** para procesar archivos automáticamente:

1. **Subida Automática** (`AutomaticDataUploadService`)
2. **Ingesta Automática** (`IngestionService`)

Ambos sistemas tienen funcionalidades **SIMILARES pero DIFERENTES** en implementación.

---

## 🔄 SUBIDA AUTOMÁTICA (`AutomaticDataUploadService`)

### **Rutas API:**
- Base: `/api/automatic-upload`
- Endpoints:
  - `POST /start` - Inicia el servicio
  - `POST /stop` - Detiene el servicio
  - `POST /restart` - Reinicia el servicio
  - `GET /status` - Estado del servicio
  - `GET /stats` - Estadísticas detalladas
  - `POST /process-pending` - Procesa archivos pendientes
  - `GET /pending-files` - Lista archivos pendientes
  - `GET /error-files` - Lista archivos con errores
  - `POST /reset-stats` - Reinicia estadísticas
  - `POST /set-base-path` - Configura directorio base
  - `GET /base-path` - Obtiene directorio base

### **Servicio:**
- **Clase:** `AutomaticDataUploadService`
- **Procesador:** `AutoSessionProcessor`
- **Directorio por defecto:** `data/datosDoback`
- **Funcionamiento:**
  - Escanea directorio automáticamente
  - Procesa archivos en tiempo real
  - Usa `FileWatcherService` para detectar cambios
  - Procesa sesiones completas (GPS + ESTABILIDAD + ROTATIVO)

### **Características:**
- ✅ Procesamiento en tiempo real
- ✅ Monitoreo de archivos con FileWatcher
- ✅ Estadísticas en memoria
- ✅ Control de inicio/parada
- ❌ No usa tabla `IngestionJob`
- ❌ No tiene historial persistente

---

## 📥 INGESTA AUTOMÁTICA (`IngestionService`)

### **Rutas API:**
- Base: `/api/ingestion`
- Endpoints:
  - `GET /summary` - Resumen de ingesta del día
  - `GET /jobs` - Lista de jobs con filtros
  - `POST /scan` - Ejecuta escaneo manual (ADMIN/MANAGER)
  - `POST /process` - Ejecuta procesamiento manual (ADMIN/MANAGER)
  - `POST /force-rescan` - Fuerza reprocesamiento
  - `DELETE /cleanup-can` - Limpia jobs CAN antiguos
  - `POST /fix-pending` - Corrige archivos PENDING
  - `GET /dashboard/summary` - Resumen para dashboard
  - `GET /dashboard/status` - Estado detallado
  - `GET /daily-summary` - Resumen diario por vehículo

### **Servicio:**
- **Clase:** `IngestionService`
- **Procesador:** `UnifiedFileProcessorV2`
- **Directorio por defecto:** `data/datosDoback` (configurable)
- **Funcionamiento:**
  - Escanea y crea jobs en tabla `IngestionJob`
  - Procesa jobs en estado `PENDING`
  - Usa base de datos para tracking
  - Procesa por grupos (vehículo + fecha)

### **Características:**
- ✅ Usa tabla `IngestionJob` para tracking
- ✅ Historial persistente en BD
- ✅ Estadísticas por tipo de archivo
- ✅ Control de estado (PENDING, COMPLETED, FAILED)
- ✅ Filtros por organización, vehículo, fecha
- ✅ Dashboard con resumen diario
- ❌ No tiene FileWatcher (escaneo manual o cron)
- ❌ Requiere ejecución manual o cron job

---

## 🔄 DIFERENCIAS PRINCIPALES

| Aspecto | Subida Automática | Ingesta Automática |
|---------|-------------------|-------------------|
| **Detección** | FileWatcher (tiempo real) | Escaneo manual/cron |
| **Tracking** | En memoria | Tabla `IngestionJob` |
| **Historial** | No persistente | Persistente en BD |
| **Procesador** | `AutoSessionProcessor` | `UnifiedFileProcessorV2` |
| **Control** | Start/Stop/Restart | Scan/Process manual |
| **Estadísticas** | En memoria | En base de datos |
| **Dashboard** | No | Sí (resumen diario) |
| **Organización** | No filtra por org | Filtra por org |
| **Jobs** | No usa jobs | Usa jobs (PENDING/COMPLETED/FAILED) |

---

## ⚠️ PROBLEMAS IDENTIFICADOS

### **1. DUPLICACIÓN DE FUNCIONALIDAD**
- Ambos sistemas hacen lo mismo: procesar archivos DOBACK
- Ambos usan el mismo directorio base (`data/datosDoback`)
- Ambos procesan GPS + ESTABILIDAD + ROTATIVO

### **2. CONFLICTOS POTENCIALES**
- Si ambos están activos, pueden procesar los mismos archivos
- Pueden crear sesiones duplicadas
- Estadísticas inconsistentes

### **3. MANTENIMIENTO**
- Dos sistemas para mantener
- Código duplicado
- Confusión sobre cuál usar

---

## 💡 RECOMENDACIONES

### **Opción 1: Unificar en Ingesta Automática (RECOMENDADO)**
- ✅ Ya tiene tracking en BD
- ✅ Ya tiene dashboard
- ✅ Ya tiene historial persistente
- ✅ Ya filtra por organización
- 🔧 Agregar FileWatcher para detección automática
- 🔧 Agregar cron job para escaneo periódico

### **Opción 2: Mantener Ambos (NO RECOMENDADO)**
- ⚠️ Requiere sincronización
- ⚠️ Requiere evitar conflictos
- ⚠️ Más complejidad

### **Opción 3: Eliminar Subida Automática**
- ✅ Simplificar código
- ✅ Usar solo Ingesta Automática
- ⚠️ Perder FileWatcher (se puede agregar a Ingesta)

---

## 📝 CONCLUSIÓN

**Los dos sistemas NO son iguales**, pero hacen cosas similares:

- **Subida Automática:** Más simple, en tiempo real, sin persistencia
- **Ingesta Automática:** Más completo, con tracking en BD, dashboard, historial

**Recomendación:** Unificar en **Ingesta Automática** y agregar FileWatcher para detección automática.

---

## 🔧 ACCIONES SUGERIDAS

1. **Decidir cuál sistema usar** (recomendado: Ingesta Automática)
2. **Migrar funcionalidades** de Subida Automática a Ingesta
3. **Agregar FileWatcher** a Ingesta Automática
4. **Deprecar** Subida Automática
5. **Actualizar frontend** para usar solo Ingesta Automática
