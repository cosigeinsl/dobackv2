# 🔄 AUDITORÍA: FLUJO DE SUBIDA (Upload vs Ingestion)

> **Documento de auditoría** - Estado actual del sistema  
> **Última auditoría**: 2025-12-09 · **Nota 2026-03:** pantalla `/upload` usa **`POST /api/upload-unified/unified`** vía `useFileUpload`; UI legacy CMadrid / `process-all-cmadrid` / GET `/api/upload/*` **retirada del frontend**. Detalle: [mapa consumidores](../../plans/2026-03-18-fase2-map-consumidores-subida.md).

---

## 📋 RESUMEN EJECUTIVO

### ✅ ESTADO ACTUAL: FLUJOS UNIFICADOS

Los flujos de producto usan **`UnifiedFileProcessorV2`** (directa o indirectamente).

| Flujo | Frontend | Endpoint | Procesador |
|-------|----------|----------|------------|
| Upload `/upload` | `FileUploadManager.tsx` → `upload/ManualUploadTab.tsx` | `POST /api/upload-unified/unified` | ✅ `UnifiedFileProcessorV2` |
| ~~Upload automático CMadrid~~ | — | — | **Eliminado de UI (2026-03)** |
| Mass Upload | `UploadData.tsx` / `MassUpload.tsx` | `/api/mass-upload/upload-multiple` | ✅ `UnifiedFileProcessorV2` |
| Ingestion | `IngestionDashboard.tsx` | `/api/ingestion/process` | ✅ `UnifiedFileProcessorV2` |

---

## 📁 PÁGINAS FRONTEND

### 1. UploadPage → FileUploadManager

**Ruta**: `/upload`

**Funcionalidades (2026-03)**:
- Subida múltiple vía **upload-unified** (`useFileUpload` / `UPLOAD_ENDPOINTS.UNIFIED`)
- Enlaces a **Ingesta** y **Vehículos**
- (ADMIN/MANAGER) Acciones destructivas de limpieza de datos ya documentadas en UI

**Endpoints usados (producto)**:
```typescript
// Subida canónica (useFileUpload → UPLOAD_ENDPOINTS.UNIFIED)
apiService.post(UPLOAD_ENDPOINTS.UNIFIED, formData, { ... })

// Legacy /api/upload/* — sin consumo desde este componente (2026-03)
```

### 2. UploadData → MassUpload

**Ruta**: `/upload-session`

**Funcionalidades**:
- Subida masiva por drag & drop
- Agrupación automática por vehículo y fecha

**Endpoints usados**:
```typescript
apiService.post('/api/mass-upload/upload-multiple', formData)
```

### 3. IngestionDashboard

**Ruta**: `/ingestion` (ADMIN only)

**Funcionalidades**:
- Escaneo de carpeta de datos
- Procesamiento de archivos pendientes
- Re-escaneo forzado

**Endpoints usados**:
```typescript
apiService.post('/api/ingestion/scan', { startDate })
apiService.post('/api/ingestion/process', {})
apiService.post('/api/ingestion/force-rescan', { startDate })
```

---

## 🔧 ENDPOINTS BACKEND

### `/api/upload/multiple`

**Archivo**: `backend/src/routes/upload.ts`

**Proceso**:
1. Recibe archivos via multer
2. Agrupa por tipo (GPS, ESTABILIDAD, ROTATIVO)
3. Llama a `unifiedFileProcessorV2.procesarArchivos()`
4. Retorna resultado

### `/api/admin/process-all-cmadrid`

**Archivo**: `backend/src/routes/upload.ts`

**Proceso**:
1. Escanea carpeta `./data/CdeMadrid`
2. Agrupa archivos por vehículo y fecha
3. Por cada grupo, llama a `unifiedFileProcessorV2.procesarArchivos()`
4. Ejecuta post-procesamiento (eventos, claves)

### `/api/mass-upload/upload-multiple`

**Archivo**: `backend/src/routes/massUpload.ts` → `MassUploadController.ts`

**Proceso**:
1. Recibe archivos via multer
2. Agrupa por vehículo y fecha (parseando nombres)
3. **✅ ACTUALIZADO**: Ahora llama a `unifiedFileProcessorV2.procesarArchivos()`
4. Retorna resultado

### `/api/ingestion/process`

**Archivo**: `backend/src/routes/ingestion.ts` → `IngestionService.ts`

**Proceso**:
1. Obtiene jobs pendientes de BD (`IngestionJob` con status `PENDING`)
2. Agrupa por vehículo y fecha
3. Por cada grupo, llama a `processor.procesarArchivos()` (instancia de `UnifiedFileProcessorV2`)
4. Actualiza estado de jobs

---

## 🔄 PROCESADOR UNIFICADO: UnifiedFileProcessorV2

**Archivo**: `backend/src/services/upload/UnifiedFileProcessorV2.ts`

### Flujo de Procesamiento

```
1. Validar Foreign Keys (usuario, organización)
       ↓
2. Agrupar archivos por vehículo y fecha
       ↓
3. Para cada grupo:
   a. Detectar sesiones en cada archivo (SessionDetectorV2)
   b. Correlacionar sesiones temporalmente (TemporalCorrelator)
   c. Validar sesiones (SessionValidator)
   d. Aplicar filtro distancia/velocidad
   e. Guardar sesiones válidas en BD
       ↓
4. Ejecutar post-procesamiento por sesión:
   - Generar eventos de estabilidad
   - Calcular claves operativas
```

### Parsers Usados

- `RobustGPSParser`: Parseo de archivos GPS
- `RobustStabilityParser`: Parseo de archivos ESTABILIDAD
- `RobustRotativoParser`: Parseo de archivos ROTATIVO

### Validadores

- `SessionValidator`: Valida que sesiones tengan suficiente GPS
- Filtro distancia/velocidad: Rechaza sesiones con <500m o <8 km/h

---

## ✅ MEJORAS APLICADAS

### 1. MassUploadController Actualizado

**Antes**:
```typescript
// Usaba parsers individuales y lógica propia
parsedResult = parseCANFile(translatedBuffer, descartes);
await this.saveParsedData(parsedResult, ...);
```

**Después**:
```typescript
// Ahora usa el procesador unificado
const processingResult = await unifiedFileProcessorV2.procesarArchivos(
    archivosParaProcesar,
    organizationId,
    req.user.id
);
```

### 2. Límite de 30 Archivos Eliminado

**Antes** (IngestionService):
```typescript
// Límite hardcodeado
const limit = req.body?.limit || 30;
```

**Después**:
```typescript
// Sin límite por defecto - procesar TODOS
let limit: number | undefined = undefined;
```

---

## ⚠️ PROBLEMAS POTENCIALES

### 1. Métricas del Analizador Incorrectas

El endpoint `/api/debug/daily-analysis` muestra:
```
Líneas totales: 0
Líneas válidas: 2346
Líneas inválidas: -2346
```

**Causa**: El campo `totalLineas` no se está calculando correctamente en los parsers.

**Solución propuesta**: Revisar `RobustGPSParser`, `RobustStabilityParser` para que retornen `totalLineas` correctamente.

### 2. Analizador NO Usa Misma Lógica de Velocidad

El Analizador Diario usa umbrales fijos:
```typescript
const UMBRAL_EXCESO_LEVE = 50;      // km/h
const UMBRAL_EXCESO_MODERADO = 80;  // km/h
const UMBRAL_EXCESO_GRAVE = 100;    // km/h
```

Mientras que producción (`speedAnalyzer.ts`) usa:
- Límites de TomTom por vía
- Límites específicos para camiones
- Clasificación por exceso absoluto (>10/>20 km/h)

### 3. Analizador NO Usa Misma Lógica de Eventos

El Analizador tiene funciones duplicadas de detección de eventos que **no importan** de `eventDetector.ts`.

**Riesgo**: Inconsistencia entre lo que muestra el Analizador y lo que realmente se guarda en BD.

---

## 📊 COMPARACIÓN DE CONSISTENCIA

| Aspecto | Producción | Analizador Diario |
|---------|------------|-------------------|
| Detección de sesiones | ✅ SessionDetectorV2 | ✅ SessionDetectorV2 |
| Correlación temporal | ✅ TemporalCorrelator | ✅ TemporalCorrelator |
| Validación sesiones | ✅ SessionValidator | ✅ SessionValidator |
| Eventos estabilidad | ✅ eventDetector.ts | ❌ Funciones locales |
| Eventos velocidad | ✅ speedAnalyzer.ts + TomTom | ❌ Umbrales fijos |
| Claves operativas | ✅ OperationalKeyCalculator | ❌ Lógica simplificada |
| Métricas de líneas | ✅ Correcto | ❌ Incorrecto (0, -N) |

---

## 📋 RECOMENDACIONES

### Alta Prioridad

1. **Corregir métricas de líneas**: Revisar parsers para retornar `totalLineas` correcto

2. **Unificar detección de eventos**: El Analizador debe importar y usar las funciones de `eventDetector.ts`

3. **Unificar análisis de velocidad**: El Analizador debe usar `speedAnalyzer.ts` con TomTom

### Media Prioridad

4. **Añadir post-procesamiento al Analizador**: Mostrar qué eventos y claves se generarían

5. **Verificar consistencia de resultados**: Comparar salida del Analizador con datos en BD

### Baja Prioridad

6. **Documentar diferencias residuales**: Si existen diferencias intencionales, documentarlas

---

## 📁 ARCHIVOS FUENTE

| Archivo | Descripción |
|---------|-------------|
| `backend/src/routes/upload.ts` | Endpoints de Upload |
| `backend/src/routes/massUpload.ts` | Endpoints de Mass Upload |
| `backend/src/routes/ingestion.ts` | Endpoints de Ingestion |
| `backend/src/services/IngestionService.ts` | Servicio de Ingestion |
| `backend/src/services/upload/UnifiedFileProcessorV2.ts` | Procesador unificado |
| `backend/src/controllers/MassUploadController.ts` | Controlador Mass Upload |
| `frontend/src/components/FileUploadManager.tsx` | UI de Upload |
| `frontend/src/pages/IngestionDashboard.tsx` | UI de Ingestion |


