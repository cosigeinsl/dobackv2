# 📊 AUDITORÍA DEL SISTEMA DE SUBIDA E INGESTIÓN

**Fecha:** 2025-12-09  
**Rama:** `analizador`  
**Estado:** AUDITORÍA COMPLETADA

---

## 1️⃣ RESUMEN EJECUTIVO

### ❌ PROBLEMA PRINCIPAL DETECTADO

El sistema tiene **3 flujos diferentes** de subida que **NO comparten el mismo pipeline**:

| Flujo | Frontend | Endpoint | Procesador | Estado |
|-------|----------|----------|------------|--------|
| **FileUploadManager** | `FileUploadManager.tsx` | `/api/upload/*` | Desconocido | ⚠️ |
| **MassUpload** | `MassUpload.tsx` / `UploadData.tsx` | `/api/mass-upload/upload-multiple` | `MassUploadController` (ANTIGUO) | ❌ |
| **Ingestion** | `IngestionDashboard.tsx` | `/api/ingestion/*` | `UnifiedFileProcessorV2` (MODERNO) | ✅ |

**Solo el flujo de Ingestion usa el procesador unificado moderno.**

---

## 2️⃣ ANÁLISIS DETALLADO POR FLUJO

### 📁 FLUJO 1: FileUploadManager

**Archivo:** `frontend/src/components/FileUploadManager.tsx`

**Características:**
- 2 pestañas: "Subida Manual" y "Procesamiento Automático"
- **Subida Manual:** POST `/api/upload/multiple`
- **Procesamiento Automático:** POST `/api/upload/process-all-cmadrid`

**Problemas detectados:**
- ⚠️ No se ha verificado qué controlador usa este endpoint
- ⚠️ Puede estar usando un procesador diferente

---

### 📁 FLUJO 2: MassUpload / UploadData

**Archivos:**
- `frontend/src/components/MassUpload.tsx`
- `frontend/src/pages/UploadData.tsx`

**Endpoint:** POST `/api/mass-upload/upload-multiple`

**Controlador:** `backend/src/controllers/MassUploadController.ts`

**PROBLEMAS CRÍTICOS:**

```
❌ USA PARSERS ANTIGUOS (NO UnifiedFileProcessorV2)
   - parseCANFile
   - parseGPSFile
   - parseRotativoFile
   - parseStabilityFile

❌ NO CORRELACIONA SESIONES ENTRE ARCHIVOS
   - Crea sesiones POR CADA ARCHIVO individualmente
   - No agrupa GPS + Estabilidad + Rotativo

❌ NO VALIDA DISTANCIA/VELOCIDAD
   - No aplica filtro de distancia < 500m
   - No aplica filtro de velocidad < 8 km/h

❌ NO GENERA EVENTOS NI SEGMENTOS
   - No ejecuta post-procesamiento
   - No genera eventos de estabilidad
   - No calcula segmentos operacionales

❌ SIN AUDITORÍA
   - No hay logs estructurados
   - No hay métricas de descarte
   - No hay JSON de diagnóstico
```

---

### 📁 FLUJO 3: Ingestion (Dashboard)

**Archivo:** `frontend/src/pages/IngestionDashboard.tsx`

**Endpoints:**
- GET `/api/ingestion/summary` - Resumen de estadísticas
- GET `/api/ingestion/jobs` - Lista de jobs
- POST `/api/ingestion/scan` - Escanear carpeta
- POST `/api/ingestion/process` - Procesar pendientes
- POST `/api/ingestion/force-rescan` - Forzar reprocesamiento
- POST `/api/ingestion/fix-pending` - Corregir huérfanos

**Servicio:** `backend/src/services/IngestionService.ts`

**Procesador:** `backend/src/services/upload/UnifiedFileProcessorV2.ts` ✅

**CARACTERÍSTICAS CORRECTAS:**

```
✅ USA UnifiedFileProcessorV2 (procesador moderno)

✅ CORRELACIONA SESIONES
   - Agrupa por vehículo + fecha
   - Detecta sesiones con SessionDetectorV2
   - Correlaciona temporalmente con TemporalCorrelator
   - Valida con SessionValidator

✅ VALIDA DISTANCIA/VELOCIDAD
   - Filtro: distancia < 500m → RECHAZA
   - Filtro: velocidad < 8 km/h → RECHAZA

✅ POST-PROCESAMIENTO AUTOMÁTICO
   - Genera eventos de estabilidad
   - Calcula segmentos operacionales

✅ LOGS Y MÉTRICAS
   - Logs detallados por grupo
   - Genera archivo de log
   - Estadísticas por vehículo
```

**PROBLEMA:**
```
⚠️ LÍMITE ARTIFICIAL DE 30 ARCHIVOS (ELIMINADO EN CÓDIGO)
   - El código muestra que el límite fue eliminado
   - Pero hay que verificar si hay algún límite residual
```

---

## 3️⃣ PROCESADOR UNIFICADO (UnifiedFileProcessorV2)

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

### Pipeline Completo:

```
1. VALIDAR FOREIGN KEYS
   └─ ForeignKeyValidator.validateAll()

2. AGRUPAR ARCHIVOS
   └─ Por vehículo + fecha
   └─ Filtrar por fechas permitidas (opcional)
   └─ Filtrar por vehículos permitidos (opcional)

3. PROCESAR CADA GRUPO
   │
   ├─ 3.1 BUSCAR/CREAR VEHÍCULO
   │   └─ ForeignKeyValidator.getOrCreateVehicle()
   │
   ├─ 3.2 DETECTAR SESIONES INDIVIDUALES
   │   ├─ SessionDetectorV2.detectEstabilidadSessions()
   │   ├─ SessionDetectorV2.detectGPSSessions()
   │   └─ SessionDetectorV2.detectRotativoSessions()
   │
   ├─ 3.3 CORRELACIONAR SESIONES
   │   └─ TemporalCorrelator.correlateSessions()
   │
   ├─ 3.4 VALIDAR SESIONES
   │   └─ SessionValidator.validateBatch()
   │   └─ Filtros de configuración (duración, archivos obligatorios)
   │
   └─ 3.5 GUARDAR EN BD
       ├─ Validar distancia/velocidad
       ├─ Crear sesión (transacción)
       ├─ Insertar mediciones (lotes de 5000)
       └─ POST-PROCESAMIENTO
           ├─ Eventos de estabilidad
           └─ Segmentos operacionales
```

### Filtros Automáticos:

| Filtro | Umbral | Acción |
|--------|--------|--------|
| Sin GPS | - | RECHAZA |
| < 2 puntos GPS | - | RECHAZA |
| Distancia | < 500m | RECHAZA |
| Velocidad máxima | < 8 km/h | RECHAZA |

### Parsers Robustos:

- `RobustGPSParser.parseGPSRobust()` + `interpolarGPS()`
- `RobustRotativoParser.parseRotativoRobust()`
- `RobustStabilityParser.parseEstabilidadRobust()`

---

## 4️⃣ DIFERENCIAS CRÍTICAS ENTRE FLUJOS

| Característica | MassUpload | Ingestion |
|---------------|------------|-----------|
| Procesador | ANTIGUO (sessionParsers) | MODERNO (UnifiedFileProcessorV2) |
| Correlación | ❌ NO | ✅ SÍ |
| Validación distancia | ❌ NO | ✅ SÍ |
| Validación velocidad | ❌ NO | ✅ SÍ |
| Post-procesamiento | ❌ NO | ✅ SÍ |
| Eventos estabilidad | ❌ NO | ✅ SÍ |
| Segmentos operacionales | ❌ NO | ✅ SÍ |
| Logs estructurados | ❌ NO | ✅ SÍ |
| Métricas de descarte | ❌ NO | ✅ SÍ |
| JSON de diagnóstico | ❌ NO | ⚠️ PARCIAL |

---

## 5️⃣ CAMBIOS REALIZADOS (2025-12-09)

### ✅ FASE 1: UNIFICAR PIPELINES

```
[x] 1. FileUploadManager ya usa UnifiedFileProcessorV2 ✅
[x] 2. MassUploadController ACTUALIZADO para usar UnifiedFileProcessorV2 ✅
       - Archivo: backend/src/controllers/MassUploadController.ts
       - Ahora correlaciona sesiones correctamente
       - Genera eventos y segmentos automáticamente
[x] 3. Verificado que FileUploadManager usa el procesador correcto ✅
```

### ✅ FASE 2: MODO DEBUG

```
[x] 1. Creado endpoint POST /api/debug/daily-analysis ✅
       - Archivo: backend/src/routes/debug.ts
       - Métricas exhaustivas por fase
       - NO guarda en BD (solo análisis)
[x] 2. Métricas incluidas:
       - GPS: total_lines, valid_lines, invalid_lines, gaps, parsing_time_ms
       - Estabilidad: total_lines, valid_lines, parsing_time_ms
       - Rotativo: intervals, inconsistencies, parsing_time_ms
       - Sessions: correlación, validación, razones de rechazo
[x] 3. JSON completo con warnings y errors ✅
```

### ✅ FASE 3: PÁGINA DE AUDITORÍA

```
[x] 1. Creada página /debug/daily ✅
       - Archivo: frontend/src/pages/DebugDailyAnalysis.tsx
       - Ruta añadida a frontend/src/routes.tsx
[x] 2. Interfaz incluye:
       - Drag & drop para archivos
       - Visualización de métricas
       - Detalle de sesiones
       - JSON crudo exportable
[x] 3. Solo visible para ADMIN ✅
```

### ARCHIVOS MODIFICADOS

```
backend/src/controllers/MassUploadController.ts    - ACTUALIZADO
backend/src/routes/debug.ts                        - CREADO
backend/src/routes/index.ts                        - AÑADIDA ruta debug
frontend/src/pages/DebugDailyAnalysis.tsx          - CREADO
frontend/src/routes.tsx                            - AÑADIDA ruta /debug/daily
```

---

## 6️⃣ ARCHIVOS CLAVE A MODIFICAR

### Backend:

```
backend/src/services/upload/UnifiedFileProcessorV2.ts  → Añadir modo DEBUG
backend/src/controllers/MassUploadController.ts        → Reemplazar parsers
backend/src/routes/debug.ts                            → Crear (nuevo)
backend/src/routes/index.ts                            → Añadir ruta debug
```

### Frontend:

```
frontend/src/pages/DebugDailyAnalysis.tsx              → Crear (nuevo)
frontend/src/routes/index.tsx                          → Añadir ruta
```

---

## 7️⃣ MÉTRICAS DEBUG PROPUESTAS

```typescript
interface DebugMetrics {
    timestamp: string;
    duration_ms: number;
    
    gps: {
        total_lines: number;
        valid_lines: number;
        invalid_lines: number;
        gaps_detected: number;
        parsing_time_ms: number;
        errors: string[];
    };
    
    estabilidad: {
        total_lines: number;
        valid_lines: number;
        invalid_lines: number;
        parsing_time_ms: number;
        errors: string[];
    };
    
    rotativo: {
        total_lines: number;
        intervals_detected: number;
        inconsistencies: string[];
        parsing_time_ms: number;
        errors: string[];
    };
    
    sessions: {
        gps_sessions: number;
        estabilidad_sessions: number;
        rotativo_sessions: number;
        correlated_sessions: number;
        valid_sessions: number;
        invalid_sessions: number;
        rejected_by_distance: number;
        rejected_by_speed: number;
        correlation_time_ms: number;
        validation_time_ms: number;
        session_details: SessionDetail[];
    };
    
    calculations: {
        events_generated: number;
        segments_generated: number;
        calculation_time_ms: number;
    };
    
    warnings: string[];
    errors: string[];
}
```

---

## 8️⃣ CONCLUSIONES

1. **El sistema actual tiene divergencia de pipelines** - Esto causa inconsistencias
2. **MassUpload NO usa el procesador moderno** - Debe migrarse
3. **Solo Ingestion funciona correctamente** - Es el modelo a seguir
4. **Falta auditoría estructurada** - Necesitamos modo DEBUG
5. **El límite de 30 archivos fue eliminado** - Verificar que no hay residuales

---

*Documento generado durante auditoría del sistema de subida e ingestión*

