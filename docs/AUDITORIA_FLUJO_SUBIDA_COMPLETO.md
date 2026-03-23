# 🔍 AUDITORÍA COMPLETA DEL FLUJO DE SUBIDA - DOBACKSOFT

**Fecha:** 2025-01-15  
**Objetivo:** Revisar todo el flujo de subida desde 0 hasta el almacenamiento en BD

> **Actualización 2026-03-23:** Documento de **auditoría histórica** (enero 2025); conserva el análisis de procesadores y flujos. **Rutas actuales V3:** el router **`upload.ts`** fue **eliminado**; no hay **`/api/upload/*`** para subida. Subida producto: **`POST /api/upload-unified/unified`**. Procesador **V2:** `mass-upload`, `ingestion`, etc. Batch servidor: **`POST /api/admin/process-all-cmadrid`**, **`POST /api/admin/regenerate-all-events`** (`uploadOps` + `admin.ts`). Auth: **`authenticate` + `requireOrg`** (no basarse solo en este doc para middleware). Referencia viva: [API_UPLOAD.md](API_UPLOAD.md), [MODULOS/upload/README.md](MODULOS/upload/README.md).

---

## 📋 ÍNDICE

1. [Endpoints de Subida](#1-endpoints-de-subida)
2. [Middleware y Autenticación](#2-middleware-y-autenticación)
3. [Procesadores de Archivos](#3-procesadores-de-archivos)
4. [Flujo Completo Detallado](#4-flujo-completo-detallado)
5. [Problemas Identificados](#5-problemas-identificados)
6. [Recomendaciones](#6-recomendaciones)

---

## 1. ENDPOINTS DE SUBIDA

### 1.1 Endpoints activos (estado repo, 2026-03)

#### ✅ `POST /api/upload-unified/unified` (principal producto)
- **Archivo:** `backend/src/routes/upload-unified.ts`
- **Procesador:** según implementación actual del archivo (el apartado 5.x más abajo discutía migración a V2; verificar código)
- **Límite típico:** 20 archivos, 100 MB/archivo (validar en Multer del archivo)

#### ✅ `POST /api/mass-upload/upload-multiple`
- **Archivo:** `backend/src/routes/massUpload.ts`
- **Procesador:** `UnifiedFileProcessorV2`

#### ✅ `POST /api/sesion/upload`
- **Archivo:** `backend/src/routes/sessionsUpload.ts` — montado bajo **`/api/sesion`** (`router.use('/sesion', …)`)
- **Wizard** 4 archivos (estabilidad, CAN, GPS, rotativo)

#### ✅ Ingesta automática / jobs
- **Archivo:** `backend/src/routes/ingestion.ts` — rutas bajo **`/api/ingestion/*`** (p. ej. procesamiento vía `IngestionService` + V2 donde aplique)

#### ✅ Batch servidor (JSON, no multipart)
- **`POST /api/admin/process-all-cmadrid`**, **`POST /api/admin/regenerate-all-events`**
- **Archivo:** `backend/src/routes/uploadOps.ts` → montado desde `admin.ts` (JWT + ADMIN/MANAGER + `requireOrg`)

### 1.2 Eliminado / histórico

#### ❌ Router `upload.ts` y prefijo `/api/upload/*` (2026-03)
- **Estado:** **Eliminado** del árbol de rutas principal (`routes/index.ts` ya no monta `/upload` con el monolito).
- **Sustitución:** subida → **`/api/upload-unified/unified`** o **`/api/mass-upload/upload-multiple`**; batch → **`/api/admin/*`** como arriba.

---

## 2. MIDDLEWARE Y AUTENTICACIÓN

> **2026-03:** En rutas protegidas actuales del producto se usa **`authenticate` + `requireOrg`** (`req.orgId`). El diagrama siguiente refleja el **modelo descrito en la auditoría original**; no sustituye la lectura del middleware real en `backend/src/middleware/`.

### 2.1 Flujo de Autenticación (texto original)

```
1. Request llega al endpoint
   ↓
2. Middleware: requireAuth (extractOrganizationId)
   ↓
3. Verificar JWT token en header Authorization: Bearer <token>
   ↓
4. Decodificar token y obtener userId
   ↓
5. Buscar usuario en BD (prisma.user.findUnique)
   ↓
6. Validar que usuario existe y está activo
   ↓
7. Extraer organizationId del usuario o del header
   ↓
8. Agregar a req.user y req.organizationId
   ↓
9. Continuar al siguiente middleware
```

**Archivo:** `backend/src/middleware/auth.ts`

**Funciones clave:**
- `authenticate`: Verifica JWT y carga usuario
- `requireAuth`: Wrapper que requiere autenticación
- `extractOrganizationId`: Extrae organizationId del header o usuario

### 2.2 Validación de Archivos

**Multer Configuration:**
- **Storage:** `memoryStorage()` (archivos en memoria)
- **Límite:** 100MB por archivo
- **Filtro:** Solo archivos `.txt`
- **Validación Regex:** `/^(ESTABILIDAD|GPS|ROTATIVO|CAN)_DOBACK\d{3}_(\d{8}(_\d+)?|RealTime)\.txt$/i`

**Archivo:** `backend/src/routes/upload-unified.ts` (líneas 12-38)

---

## 3. PROCESADORES DE ARCHIVOS

### 3.1 UnifiedFileProcessor (ANTIGUO)

**Archivo:** `backend/src/services/UnifiedFileProcessor.ts`

**Características:**
- ✅ Agrupa archivos por vehículo y fecha
- ✅ Detecta sesiones múltiples
- ✅ Valida GPS robusto ("sin datos GPS")
- ✅ Interpola timestamps en ESTABILIDAD
- ✅ Correlación GPS-ESTABILIDAD-ROTATIVO
- ✅ Estadísticas de calidad por sesión
- ✅ Post-procesamiento (eventos, segmentos)

**Problemas:**
- ⚠️ No usa SessionDetectorV2
- ⚠️ No usa TemporalCorrelator
- ⚠️ No usa SessionValidator estructurado
- ⚠️ Lógica de correlación menos robusta

**Usado en:**
- `/api/upload-unified/unified` ⚠️ **DEBERÍA USAR V2**

### 3.2 UnifiedFileProcessorV2 (NUEVO - RECOMENDADO)

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

**Características:**
- ✅ Arquitectura robusta con reglas estructuradas
- ✅ SessionDetectorV2 para detección de sesiones
- ✅ TemporalCorrelator para correlación temporal
- ✅ SessionValidator para validación estructurada
- ✅ ForeignKeyValidator para validar FKs
- ✅ Configuración personalizable (filtros, duración mín/máx)
- ✅ Métricas de performance
- ✅ Manejo de continuidad entre sesiones
- ✅ Filtros automáticos de distancia/velocidad

**Flujo V2:**
```
1. Validar Foreign Keys (usuario, organización)
   ↓
2. Agrupar archivos por vehículo y fecha
   ↓
3. Para cada grupo:
   a. Detectar sesiones individuales (SessionDetectorV2)
   b. Correlacionar sesiones temporalmente (TemporalCorrelator)
   c. Validar sesiones (SessionValidator)
   d. Aplicar filtros de configuración
   e. Guardar sesiones válidas en BD
   ↓
4. Post-procesamiento (eventos, segmentos)
```

**Usado en (2026-03):**
- ~~`/api/upload/multiple`~~ (eliminado con `upload.ts`)
- `/api/mass-upload/upload-multiple` ✅
- Rutas de ingesta que deleguen en V2 ✅

---

## 4. FLUJO COMPLETO DETALLADO

### 4.1 Flujo Principal: `/api/upload-unified/unified`

```
┌─────────────────────────────────────────────────────────────┐
│ 1. FRONTEND: FileUploadManager.tsx                           │
│    - Usuario selecciona archivos                             │
│    - Valida tipos de archivo                                 │
│    - Prepara FormData                                        │
│    - POST /api/upload-unified/unified                        │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. MIDDLEWARE: requireAuth + extractOrganizationId           │
│    - Verifica JWT token                                      │
│    - Carga usuario de BD                                     │
│    - Extrae organizationId                                    │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. MULTER: upload.array('files', 20)                         │
│    - Recibe archivos en memoria                              │
│    - Valida formato de nombre (regex)                        │
│    - Límite: 100MB por archivo                               │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. CONVERSIÓN: Archivos a formato interno                    │
│    archivos = files.map(f => ({                              │
│      nombre: f.originalname,                                 │
│      buffer: f.buffer                                         │
│    }))                                                        │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 5. PROCESADOR: unifiedFileProcessor.procesarArchivos()       │
│    ⚠️ PROBLEMA: Usa procesador ANTIGUO                       │
│    Debería usar: unifiedFileProcessorV2                      │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 6. AGRUPACIÓN: Por vehículo y fecha                          │
│    grupos = agruparArchivosPorVehiculo(archivos)             │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 7. PROCESAMIENTO POR GRUPO:                                  │
│    a. Detectar sesiones (MultiSessionDetector)               │
│    b. Parsear archivos (RobustParsers)                       │
│    c. Correlacionar temporalmente                            │
│    d. Validar calidad                                        │
│    e. Guardar en BD                                          │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 8. POST-PROCESAMIENTO: UploadPostProcessor                   │
│    - Generar eventos de estabilidad                          │
│    - Calcular segmentos operativos                           │
│    - Invalidar cache de KPIs                                 │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 9. RESPUESTA: JSON con resultado                             │
│    - Sesiones creadas                                        │
│    - Session IDs                                            │
│    - Estadísticas                                            │
│    - Problemas/Warnings                                      │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 Flujo V2 (Recomendado): `mass-upload` / ingesta (antes documentado como `/api/upload/multiple`)

> **2026-03:** El endpoint **`POST /api/upload/multiple`** pertenecía al router eliminado. El mismo patrón de **UnifiedFileProcessorV2** aplica a **`POST /api/mass-upload/upload-multiple`** y flujos de **ingesta** que usen V2.

```
┌─────────────────────────────────────────────────────────────┐
│ 1-4. Igual que flujo principal                              │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 5. PROCESADOR V2: unifiedFileProcessorV2.procesarArchivos() │
│    ✅ CORRECTO: Usa procesador NUEVO                         │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 6. VALIDACIÓN FK: ForeignKeyValidator                        │
│    - Validar userId existe                                   │
│    - Validar organizationId existe                           │
│    - Obtener/crear vehículo                                  │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 7. AGRUPACIÓN: Por vehículo y fecha                         │
│    grupos = this.agruparArchivos(archivos)                   │
│    - Filtrar por vehículos permitidos (opcional)            │
│    - Filtrar por fechas permitidas (opcional)               │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 8. PROCESAMIENTO POR GRUPO:                                  │
│    a. SessionDetectorV2.detectEstabilidadSessions()          │
│    b. SessionDetectorV2.detectGPSSessions()                  │
│    c. SessionDetectorV2.detectRotativoSessions()              │
│    d. TemporalCorrelator.correlateSessions()                 │
│    e. SessionValidator.validateBatch()                       │
│    f. Aplicar filtros de configuración                       │
│    g. Guardar sesiones válidas en BD (lotes de 1000)         │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 9. POST-PROCESAMIENTO: UploadPostProcessor                   │
│    - Generar eventos de estabilidad                          │
│    - Calcular segmentos operativos                           │
│    - Invalidar cache de KPIs                                 │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ 10. RESPUESTA: JSON con resultado detallado                 │
│     - Sesiones creadas                                      │
│     - Sesiones rechazadas por filtro                        │
│     - Session IDs                                           │
│     - Session Details (con eventos)                          │
│     - Estadísticas                                          │
│     - Métricas de performance                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 5. PROBLEMAS IDENTIFICADOS

### 5.1 ⚠️ CRÍTICO: Endpoint Principal Usa Procesador Antiguo

**Problema:**
- `/api/upload-unified/unified` usa `UnifiedFileProcessor` (antiguo)
- Debería usar `UnifiedFileProcessorV2` (nuevo)

**Impacto:**
- Menor robustez en detección de sesiones
- Correlación temporal menos precisa
- Validación menos estructurada
- No soporta configuración personalizada
- No tiene métricas de performance

**Solución:**
```typescript
// backend/src/routes/upload-unified.ts
// CAMBIAR:
import { unifiedFileProcessor } from '../services/UnifiedFileProcessor';
// POR:
import { unifiedFileProcessorV2 } from '../services/upload/UnifiedFileProcessorV2';

// Y en el endpoint:
const resultado = await unifiedFileProcessorV2.procesarArchivos(
    archivos,
    organizationId,
    userId
);
```

### 5.2 ⚠️ Inconsistencia en Endpoints

**Problema:**
- Múltiples endpoints hacen lo mismo
- Algunos usan V2, otros no
- Endpoint principal (`/api/upload-unified/unified`) no usa V2

**Impacto:**
- Comportamiento inconsistente
- Difícil mantener
- Usuarios pueden usar endpoints diferentes con resultados distintos

**Solución:**
- Estandarizar todos los endpoints a usar V2
- Deprecar endpoints antiguos
- Documentar endpoint principal recomendado

### 5.3 ⚠️ Validación de Archivos CAN

**Problema:**
- Los archivos CAN se validan pero no se procesan
- Se generan warnings innecesarios
- Se intenta procesar aunque se ignora después

**Estado Actual:**
- ✅ Ya corregido en cambios anteriores
- ✅ Archivos CAN se ignoran completamente
- ✅ No se generan warnings

### 5.4 ⚠️ Logs Excesivos al Inicio

**Problema:**
- Muchos logs al iniciar el servidor
- Logs de escaneo de carpetas muy verbosos

**Estado Actual:**
- ✅ Ya corregido en cambios anteriores
- ✅ Logs reducidos a modo debug
- ✅ Solo información esencial al inicio

---

## 6. RECOMENDACIONES

### 6.1 ✅ PRIORIDAD ALTA: Migrar Endpoint Principal a V2

**Acción:**
1. Cambiar `upload-unified.ts` para usar `unifiedFileProcessorV2`
2. Actualizar imports
3. Verificar que la respuesta sea compatible
4. Probar con archivos reales

**Archivo:** `backend/src/routes/upload-unified.ts`

### 6.2 ✅ PRIORIDAD MEDIA: Estandarizar Endpoints

**Acción:**
1. Documentar endpoint principal recomendado
2. Marcar otros endpoints como alternativos
3. Considerar consolidar en un solo endpoint con opciones

### 6.3 ✅ PRIORIDAD BAJA: Mejorar Documentación

**Acción:**
1. Documentar diferencias entre procesadores
2. Crear guía de migración
3. Documentar configuración personalizada de V2

### 6.4 ✅ PRIORIDAD BAJA: Optimizaciones

**Acción:**
1. Revisar límites de tamaño de archivo
2. Optimizar procesamiento en lotes
3. Mejorar manejo de errores

---

## 7. RESUMEN EJECUTIVO

### ✅ Puntos Fuertes
- Arquitectura V2 robusta y bien estructurada
- Validación completa de foreign keys
- Detección de sesiones múltiples
- Correlación temporal precisa
- Post-procesamiento automático
- Métricas de performance

### ⚠️ Problemas Críticos
1. **Endpoint principal usa procesador antiguo** → MIGRAR A V2
2. Inconsistencia entre endpoints → ESTANDARIZAR

### 📋 Acciones Inmediatas
1. ✅ Migrar `/api/upload-unified/unified` a V2
2. ✅ Verificar compatibilidad de respuesta
3. ✅ Probar con archivos reales
4. ✅ Documentar cambios

---

**Última actualización:** 2025-01-15  
**Revisado por:** Auto (AI Assistant)
