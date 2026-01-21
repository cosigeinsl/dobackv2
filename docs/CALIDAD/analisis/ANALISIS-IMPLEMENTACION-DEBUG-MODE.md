# 🔍 Análisis: Puntos Estratégicos para Implementar Modo DEBUG

**Fecha:** 2026-01-13  
**Objetivo:** Identificar los mejores puntos de la aplicación DobackSoft para implementar el modo DEBUG sistemático

---

## 📊 Resumen Ejecutivo

El modo DEBUG debe implementarse en **5 áreas críticas** que representan los puntos de mayor complejidad y riesgo de errores:

1. **Procesamiento de Archivos (Upload)** - 🔴 CRÍTICO
2. **Detección de Eventos** - 🔴 CRÍTICO  
3. **Cálculo de KPIs** - 🟡 ALTO
4. **Autenticación y Autorización** - 🟡 ALTO
5. **Frontend - Hooks y Estado** - 🟢 MEDIO

---

## 🎯 ÁREA 1: Procesamiento de Archivos (Upload) - 🔴 CRÍTICO

### **Ubicación:**
- `backend/src/services/upload/UnifiedFileProcessorV2.ts`
- `backend/src/services/upload/SessionDetectorV2.ts`
- `backend/src/services/upload/TemporalCorrelator.ts`

### **Por qué es crítico:**
- **Flujo complejo:** Validación → Agrupación → Detección de sesiones → Correlación temporal → Validación → Persistencia
- **Múltiples puntos de fallo:** Parsers (GPS, Estabilidad, Rotativo), detección de sesiones (1-62 por archivo), correlación temporal (±5 min)
- **Datos críticos:** Errores aquí afectan toda la cadena de análisis
- **Casos edge:** Archivos corruptos, sesiones múltiples, correlación temporal fallida

### **Hipótesis típicas a debuggear:**
1. ¿Por qué no se detectan sesiones en un archivo?
2. ¿Por qué falla la correlación temporal entre GPS y Estabilidad?
3. ¿Por qué se rechazan sesiones válidas en la validación?
4. ¿Por qué los parsers fallan con ciertos formatos?
5. ¿Por qué hay inconsistencias en la persistencia?

### **Puntos de instrumentación:**
```typescript
// 1. Entrada del procesador
async procesarArchivos(archivos, organizationId, userId) {
  // DEBUG: Log entrada con parámetros
  // DEBUG: Log validación de foreign keys
}

// 2. Agrupación de archivos
// DEBUG: Log archivos agrupados por vehículo/fecha

// 3. Detección de sesiones
SessionDetectorV2.detectarSesiones() {
  // DEBUG: Log líneas procesadas, sesiones detectadas
  // DEBUG: Log inicio/fin de cada sesión
}

// 4. Correlación temporal
TemporalCorrelator.correlacionar() {
  // DEBUG: Log timestamps de GPS/Estabilidad/Rotativo
  // DEBUG: Log ventana temporal aplicada
  // DEBUG: Log sesiones correlacionadas vs rechazadas
}

// 5. Validación de sesiones
SessionValidator.validar() {
  // DEBUG: Log criterios de validación aplicados
  // DEBUG: Log sesiones válidas vs inválidas con razones
}

// 6. Persistencia
// DEBUG: Log sesiones guardadas, errores de BD
```

### **Beneficio esperado:**
- **Reducción 80%** en tiempo de debugging de problemas de upload
- **Identificación precisa** de qué parser/validador falla
- **Trazabilidad completa** del flujo de procesamiento

---

## 🎯 ÁREA 2: Detección de Eventos - 🔴 CRÍTICO

### **Ubicación:**
- `backend/src/services/EventDetectorWithGPS.ts`
- `backend/src/services/eventDetectorV2.ts`
- `backend/src/services/CompoundEventDetector.ts`
- `backend/src/services/EventDetectionService.ts`

### **Por qué es crítico:**
- **Lógica compleja:** Múltiples detectores (pendiente, impacto, estabilidad), análisis contextual, deduplicación
- **Cálculos sensibles:** SI (Stability Index), severidad, clasificación de eventos
- **Impacto directo:** Eventos mal detectados = alertas falsas o eventos críticos perdidos
- **Múltiples algoritmos:** Ventanas deslizantes, análisis de regiones contiguas, priorización

### **Hipótesis típicas a debuggear:**
1. ¿Por qué no se detecta un evento con SI bajo?
2. ¿Por qué se clasifica mal la severidad?
3. ¿Por qué se deduplican eventos que deberían ser distintos?
4. ¿Por qué el análisis contextual cambia la severidad incorrectamente?
5. ¿Por qué falla la correlación GPS con eventos?

### **Puntos de instrumentación:**
```typescript
// 1. Detección principal
async detectarYGuardarEventos(sessionId) {
  // DEBUG: Log datos de estabilidad obtenidos
  // DEBUG: Log validación SI por muestra
  // DEBUG: Log severidad calculada
}

// 2. Análisis por ventanas
detectarEventosSesionV2(sessionId) {
  // DEBUG: Log ventana actual, SI mínimo, severidad
  // DEBUG: Log tipo de evento determinado
  // DEBUG: Log valores calculados (ax, ay, az, dirección)
}

// 3. Clasificación de severidad
clasificarSeveridadPorSI(si) {
  // DEBUG: Log SI recibido, severidad asignada
}

// 4. Determinación de tipo
determinarTipoEvento(ventana) {
  // DEBUG: Log análisis de fenómenos físicos
  // DEBUG: Log tipo/subtipo asignado
}

// 5. Deduplicación
deduplicateEvents(events) {
  // DEBUG: Log eventos antes/después de deduplicación
  // DEBUG: Log criterios de similitud aplicados
}
```

### **Beneficio esperado:**
- **Reducción 70%** en falsos positivos/negativos
- **Transparencia total** en cómo se calculan severidades
- **Debugging rápido** de eventos mal clasificados

---

## 🎯 ÁREA 3: Cálculo de KPIs - 🟡 ALTO

### **Ubicación:**
- `backend/src/services/kpis/KPIsSummaryService.ts`
- `backend/src/services/AdvancedKPICalculationService.ts`
- `backend/src/services/KPICalculationService.ts`
- `backend/src/services/kpis/KPIActivityService.ts`

### **Por qué es importante:**
- **Agregaciones complejas:** Múltiples fuentes de datos, cálculos temporales, estados operacionales
- **Performance crítico:** KPIs se calculan frecuentemente, deben ser eficientes
- **Consistencia:** Validaciones de suma de duraciones, gaps temporales
- **Precomputación:** Sistema de KPIs precomputados que puede fallar silenciosamente

### **Hipótesis típicas a debuggear:**
1. ¿Por qué los KPIs no coinciden con los datos de sesiones?
2. ¿Por qué hay inconsistencias en la suma de duraciones?
3. ¿Por qué los KPIs precomputados no se usan cuando deberían?
4. ¿Por qué falla el cálculo de estados operacionales?
5. ¿Por qué hay gaps temporales no detectados?

### **Puntos de instrumentación:**
```typescript
// 1. Resumen de KPIs
async getSummary(params) {
  // DEBUG: Log parámetros recibidos
  // DEBUG: Log intento de usar KPIs precomputados
  // DEBUG: Log timeline calculado
  // DEBUG: Log validación de consistencia
}

// 2. Timeline de estados operacionales
getOperationalTimelineAggregation() {
  // DEBUG: Log sesiones procesadas
  // DEBUG: Log duraciones calculadas por estado
  // DEBUG: Log gaps detectados
}

// 3. Validación de consistencia
// DEBUG: Log suma de duraciones vs total
// DEBUG: Log diferencias encontradas

// 4. KPIs precomputados
getSummaryFromStoredKPIs() {
  // DEBUG: Log búsqueda de KPIs almacenados
  // DEBUG: Log KPIs encontrados vs no encontrados
}
```

### **Beneficio esperado:**
- **Reducción 60%** en inconsistencias de KPIs
- **Identificación rápida** de problemas en agregaciones
- **Validación automática** de consistencia de datos

---

## 🎯 ÁREA 4: Autenticación y Autorización - 🟡 ALTO

### **Ubicación:**
- `backend/src/middleware/auth.ts`
- `backend/src/services/AuthService.ts`
- `backend/src/middleware/requireOrg.ts`

### **Por qué es importante:**
- **Seguridad crítica:** Errores aquí = vulnerabilidades o denegación de servicio
- **Flujo complejo:** JWT validation → User lookup → Role check → Organization check
- **Casos edge:** Tokens expirados, usuarios inactivos, organización no encontrada
- **Performance:** Se ejecuta en cada request, debe ser eficiente

### **Hipótesis típicas a debuggear:**
1. ¿Por qué falla la autenticación de un usuario válido?
2. ¿Por qué se rechaza un token válido?
3. ¿Por qué falla la verificación de organización?
4. ¿Por qué un usuario activo aparece como inactivo?
5. ¿Por qué hay timeouts en la validación de tokens?

### **Puntos de instrumentación:**
```typescript
// 1. Middleware de autenticación
export const authenticate = async (req, res, next) => {
  // DEBUG: Log header de autorización recibido
  // DEBUG: Log token extraído
  // DEBUG: Log verificación JWT (éxito/fallo)
  // DEBUG: Log búsqueda de usuario en BD
  // DEBUG: Log validación de estado de usuario
  // DEBUG: Log organización asignada
}

// 2. Validación de token
validateToken(token) {
  // DEBUG: Log decodificación JWT
  // DEBUG: Log validaciones de payload
  // DEBUG: Log verificación de usuario en BD
}

// 3. Verificación de organización
requireOrg middleware {
  // DEBUG: Log organizationId extraído
  // DEBUG: Log validación de acceso
}
```

### **Beneficio esperado:**
- **Reducción 90%** en tiempo de debugging de problemas de auth
- **Trazabilidad completa** del flujo de autenticación
- **Identificación rápida** de problemas de permisos

---

## 🎯 ÁREA 5: Frontend - Hooks y Estado - 🟢 MEDIO

### **Ubicación:**
- `frontend/src/hooks/useStabilityEvents.ts`
- `frontend/src/hooks/useKPIs.ts` (si existe)
- `frontend/src/components/ErrorBoundary.tsx`
- Componentes de carga de datos críticos

### **Por qué es útil:**
- **Estado complejo:** React Query, Redux, hooks personalizados
- **Errores silenciosos:** Errores de red, datos malformados, estados inconsistentes
- **UX crítica:** Errores aquí afectan directamente la experiencia del usuario

### **Hipótesis típicas a debuggear:**
1. ¿Por qué no se cargan los eventos de estabilidad?
2. ¿Por qué falla la actualización de KPIs?
3. ¿Por qué hay estados inconsistentes en el frontend?
4. ¿Por qué fallan las peticiones API sin error visible?

### **Puntos de instrumentación:**
```typescript
// 1. Hooks de datos
useStabilityEvents() {
  // DEBUG: Log parámetros del hook
  // DEBUG: Log estado de carga (loading/error/success)
  // DEBUG: Log datos recibidos de la API
  // DEBUG: Log transformaciones aplicadas
}

// 2. Error Boundary
ErrorBoundary {
  // DEBUG: Log errores capturados
  // DEBUG: Log stack trace
  // DEBUG: Log contexto del componente
}

// 3. Llamadas API
// DEBUG: Log request enviado
// DEBUG: Log response recibido
// DEBUG: Log errores de red
```

### **Beneficio esperado:**
- **Reducción 50%** en tiempo de debugging de problemas de UI
- **Visibilidad completa** del flujo de datos frontend
- **Identificación rápida** de problemas de estado

---

## 🏗️ Arquitectura de Implementación

### **1. Utilidad Central de Debug**

Crear `backend/src/utils/debugLogger.ts`:

```typescript
const DEBUG_ENABLED = process.env.DEBUG_MODE === 'true';
const DEBUG_LOG_PATH = process.env.DEBUG_LOG_PATH || '.cursor/debug.log';
const DEBUG_SERVER_ENDPOINT = process.env.DEBUG_SERVER_ENDPOINT;

export function debugLog(params: {
  location: string;
  message: string;
  data?: any;
  hypothesisId?: string;
  sessionId?: string;
  runId?: string;
}) {
  if (!DEBUG_ENABLED) return;
  
  const logEntry = {
    ...params,
    timestamp: Date.now()
  };
  
  // Enviar a servidor de debug (fetch)
  if (DEBUG_SERVER_ENDPOINT) {
    fetch(DEBUG_SERVER_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(logEntry)
    }).catch(() => {});
  }
}
```

### **2. Wrapper para Logger Existente**

Extender `backend/src/utils/logger.ts`:

```typescript
import { debugLog } from './debugLogger';

export const createLogger = (context: string) => {
  return {
    debug: (message: string, ...args: any[]) => {
      // ... código existente ...
      
      // Añadir debug mode
      if (process.env.DEBUG_MODE === 'true') {
        debugLog({
          location: `${context}:${getCallerLocation()}`,
          message,
          data: args[0]
        });
      }
    },
    // ... otros métodos ...
  };
};
```

### **3. Middleware de Debug para Express**

Crear `backend/src/middleware/debug.ts`:

```typescript
export const debugMiddleware = (req, res, next) => {
  if (process.env.DEBUG_MODE === 'true') {
    debugLog({
      location: `middleware:${req.method}:${req.path}`,
      message: 'Request received',
      data: {
        method: req.method,
        path: req.path,
        query: req.query,
        hasAuth: !!req.headers.authorization
      }
    });
  }
  next();
};
```

---

## 📋 Plan de Implementación por Prioridad

### **Fase 1: Crítico (Semana 1)**
1. ✅ Implementar utilidad central `debugLogger.ts`
2. ✅ Instrumentar `UnifiedFileProcessorV2.ts` (upload)
3. ✅ Instrumentar `EventDetectorWithGPS.ts` (detección eventos)

### **Fase 2: Alto (Semana 2)**
4. ✅ Instrumentar `KPIsSummaryService.ts` (cálculo KPIs)
5. ✅ Instrumentar `auth.ts` middleware (autenticación)

### **Fase 3: Medio (Semana 3)**
6. ✅ Instrumentar hooks críticos del frontend
7. ✅ Crear dashboard de visualización de logs (opcional)

---

## 🎯 Métricas de Éxito

- **Reducción de tiempo de debugging:** 60-80% en áreas críticas
- **Precisión de fixes:** 90%+ (vs 40-50% sin debug mode)
- **Cobertura:** 100% de flujos críticos instrumentados
- **Performance:** <1ms overhead por log (async, no bloqueante)

---

## 🔧 Configuración

### **Variables de Entorno:**

```bash
# Habilitar modo DEBUG
DEBUG_MODE=true

# Ruta del archivo de logs
DEBUG_LOG_PATH=.cursor/debug.log

# Endpoint del servidor de debug (opcional)
DEBUG_SERVER_ENDPOINT=http://127.0.0.1:7242/ingest/e7169320-2f0f-4413-89c6-b60dbd32ca52
```

### **Integración con `iniciar.ps1`:**

Añadir opción para iniciar con DEBUG_MODE:

```powershell
# En iniciar.ps1
if ($env:DEBUG_MODE -eq "true") {
    Write-Host "🔍 Modo DEBUG activado" -ForegroundColor Yellow
}
```

---

## 📝 Notas Finales

- **No reemplaza logging normal:** El modo DEBUG es complementario al logger existente
- **Solo en desarrollo:** Nunca activar en producción (performance + seguridad)
- **Logs estructurados:** NDJSON para fácil parsing y análisis
- **Hipótesis-driven:** Cada log debe mapear a una hipótesis específica

---

**Autor:** Análisis generado por Auto (Cursor AI)  
**Revisión:** Pendiente de implementación
