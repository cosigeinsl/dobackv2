# AUDIT-v15-KARPATHY — Wave 2 — T7: AI & External Integrations

**Agente:** T7 — AI & External Integrations
**Ciclo:** v15-KARPATHY
**Fecha:** 2026-04-17
**Commit HEAD:** `8c579120`

---

## Contrato del agente — T7

**Objetivo:** Determinar si las integraciones con OpenAI (FleetMind RAG, embeddings, análisis) y los servicios externos (Valhalla, TomTom) son resilientes, tienen costos controlados y no filtran PII; y verificar si los cierres T7-01, T7-02 y T7-03 de v14 permanecen vigentes en HEAD.

**Evidencia revisada:**
- `backend/src/services/fleetmind/FleetMindService.ts` — orquestador RAG FleetMind (12-step pipeline)
- `backend/src/controllers/FleetMindController.ts` — entrada HTTP para chat FleetMind
- `backend/src/routes/fleetmind.routes.ts` — rate limit del endpoint de chat
- `backend/src/services/OpenAIResponsesService.ts` — wrapper de OpenAI Responses API (GPT-4o)
- `backend/src/services/ai/CostGuard.ts` — rate limiter + budget cap con Redis fallback a memoria
- `backend/src/services/fleetmind/EmbeddingService.ts` — embeddings text-embedding-3-small
- `backend/src/services/fleetmind/ChunkingService.ts` — conversión de registros a texto para embedding
- `backend/src/services/fleetmind/IndexingService.ts` — indexación de fuentes en document_chunks
- `backend/src/services/AIService.ts` — analytics local (NO llama a OpenAI)
- `backend/src/services/AdvancedAIService.ts` — analytics local avanzado (NO llama a OpenAI)
- `backend/src/services/MapMatchingService.ts` — integración Valhalla trace_attributes con chunking
- `backend/src/services/tomtomService.ts` y `tomtomSpeedService.ts` — integraciones TomTom
- `backend/src/services/geoprocessing/TomTomSpeedLimitService.ts` — velocidades TomTom
- `backend/src/controllers/TelemetryV2Controller.ts` — proxy de tiles TomTom
- `backend/src/config/env.ts` — configuración de claves y flags
- `prisma/schema.prisma` — modelo `AIUsageLog`
- `backend/node_modules/openai/package.json` — versión SDK instalada (6.34.0)
- `backend/src/utils/report/aiReportAnalysis.ts` — análisis de reportes (determinístico, sin API)
- `backend/src/workers/fleetmindIndexingWorker.ts` — worker de indexación BullMQ

**Preguntas que responde:**
1. ¿T7-01 (prompt injection → 400) sigue presente en HEAD?
2. ¿T7-02 (exclusión de lat/lon antes de enviar a OpenAI) sigue presente en HEAD?
3. ¿T7-03 (CostGuard con persistencia Redis) sigue presente en HEAD?
4. ¿Hay nuevos hallazgos en AI cost tracking, PII leakage, Valhalla fallback, TomTom key management?
5. ¿El modelo `gpt-4o` es válido? ¿Hay modelos inexistentes en producción?
6. ¿Los endpoints de AI tienen rate limiting adecuado?

**Criterios de cierre:**
- [x] Verificación de T7-01 en HEAD (FleetMindService.ts líneas 40-59)
- [x] Verificación de T7-02 en HEAD (FleetMindService.ts líneas 278, 318 + ChunkingService.ts)
- [x] Verificación de T7-03 en HEAD (CostGuard.ts — Redis con fallback a memoria)
- [x] Inventario completo de integraciones externas
- [x] Inferencias marcadas como INFERENCIA
- [x] Findings fuera de scope derivados al agente correspondiente

**Lo que este agente NO responde:** performance de queries Prisma en AIService (→ T4), UI del módulo FleetMind (→ T6), tests de FleetMind (→ T5), tono/UX de respuestas (→ T11).

---

## Inventario de Integraciones Externas

| Servicio | Uso | Config | Fallback |
|----------|-----|--------|----------|
| OpenAI Responses API (GPT-4o) | FleetMind chat RAG, análisis estabilidad, telemetría, reportes, predicciones | `OPENAI_API_KEY` en `.env` (opcional) | Modo simulado si no hay key |
| OpenAI Embeddings (text-embedding-3-small) | Indexación de FleetMind (AdvancedVehicleKPI, stability_events, SpeedViolation, etc.) | Misma key | Skipping silencioso si no hay key |
| Valhalla 3.5.1 (map matching) | trace_attributes para speed limits y way_id por punto GPS | `VALHALLA_URL`, `ENABLE_VALHALLA_MAP_MATCHING` | `valhallaFailed=true` → static/OSM limits |
| TomTom (speed limits) | FlowSegmentData para límites en tiempo real; nearbySearch legacy | `TOMTOM_API_KEY` (opcional) | null → static limits |
| TomTom (tiles map) | Proxy de tiles cartográficos en `/api/telemetry-v2/tomtom/tile` | `TOMTOM_API_KEY` directo desde `process.env` | 500 con error message |
| Redis (CostGuard) | Persistencia de contadores de rate limit y budget cap | `REDIS_URL` | In-memory counters |

---

## Verificación de Cierres v14

### T7-01 — Prompt Injection Block (→ 400): CONFIRMED PRESENT AT HEAD

Código en `backend/src/services/fleetmind/FleetMindService.ts` líneas 40-59:

```typescript
const INJECTION_PATTERNS = [
    /ignore\s+(all\s+)?previous\s+instructions/i,
    /ignore\s+(all\s+)?above/i,
    /disregard\s+(all\s+)?previous/i,
    /forget\s+(all\s+)?previous/i,
    /system\s*prompt/i,
    /you\s+are\s+now/i,
    /new\s+instructions/i,
    /reveal\s+(your\s+)?instructions/i
];
if (INJECTION_PATTERNS.some(p => p.test(message))) {
    const err = new Error('Message rejected: contains disallowed instructions');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
}
```

El controller (`FleetMindController.ts` línea 29-34) respeta el `statusCode: 400` y devuelve HTTP 400 al cliente. **No hay regresión.**

---

### T7-02 — GPS Coord Exclusion from OpenAI: CONFIRMED PRESENT AT HEAD

Dos puntos de exclusión en `FleetMindService.ts`:

1. `handleGetVehicleData` (línea 278-279): `select: { id: true, timestamp: true, severity: true }` — lat/lon explícitamente excluidos.
2. `handleSearchEvents` (línea 318-319): `select: { id: true, timestamp: true, severity: true, session_id: true }` — lat/lon excluidos.

Adicionalmente, `ChunkingService.ts` (lines 57-68) en `formatStabilityEvent` no incluye `lat` ni `lon` en el texto que se embeds. **No hay regresión.**

---

### T7-03 — CostGuard Redis Persist: CONFIRMED PRESENT AT HEAD

`backend/src/services/ai/CostGuard.ts` versión 2.0.0 implementa:
- Redis INCR/EXPIRE con TTL por bucket horario + bucket diario
- Fallback automático a in-memory counters cuando `!redisConnected()`
- `record()` y `check()` usan Redis si está disponible; memory si no
- Singleton `aiCostGuard` usado en `OpenAIResponsesService.createResponse()` antes de toda llamada a OpenAI

**No hay regresión.**

---

## Findings

### FINDING-T7-01: `/api/ai/*` endpoints sin rate limiter dedicado (a diferencia de FleetMind)

**Severity:** MEDIUM
**Domain:** operations
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/routes/ai.ts` (completo)
**Block:** B6

#### Que esta mal

El router `/api/ai` aplica `authenticate` + `requireOrg` pero NO tiene rate limiter. Contrasta con `fleetmind.routes.ts` que tiene `chatRateLimiter` (20 req/min por usuario). Aunque `AIService` y `AdvancedAIService` no llaman a OpenAI (son analytics locales), los endpoints exponen operaciones pesadas de Prisma (múltiples queries con includes completos) sin protección de volumen.

#### Codigo evidencia

`backend/src/routes/ai.ts` líneas 1-55 — sin ninguna referencia a `rateLimit`:

```typescript
import { Router } from 'express';
import { AIController } from '../controllers/AIController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();
router.use(authenticate);
router.use(requireOrg);

router.post('/analyze', aiController.performAnalysis);    // llama AdvancedAIService → 3 prisma.findMany()
router.get('/explanations', aiController.getExplanations); // llama AIService → 2 prisma.findMany() grandes
// ... sin rate limiter en ninguna ruta
```

#### Root cause

FleetMind se escribió después (con rate limit) pero el router `/api/ai` original no fue actualizado cuando se añadió la protección al chat de FleetMind.

#### Impacto de negocio

Un usuario autenticado puede hacer loop de `POST /api/ai/analyze` sin límite. Cada llamada ejecuta hasta 5 queries Prisma con include de sesiones+eventos+mediciones (potencialmente millones de filas en producción). Riesgo de degradación de performance bajo carga maliciosa o accidental.

#### Solucion propuesta

```typescript
// backend/src/routes/ai.ts
import rateLimit from 'express-rate-limit';

const aiRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    keyGenerator: (req) => `ai-${req.user?.id ?? req.ip}`,
    message: { error: 'Too many AI requests. Please wait.' }
});

router.use(aiRateLimiter);
```

#### Criterio de verificacion

`grep -n "rateLimit" backend/src/routes/ai.ts` debe mostrar al menos una línea con `rateLimit(`.

#### Esfuerzo estimado

15 minutos. 1 archivo.

---

### FINDING-T7-02: `OpenAIResponsesService.chat()` y `chatWithDatabaseAccess()` usan `store: true` sin control de org

**Severity:** MEDIUM
**Domain:** security
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/services/OpenAIResponsesService.ts` (líneas 419-431, 442-520)
**Block:** B6

#### Que esta mal

Los métodos `chat()` y `chatWithDatabaseAccess()` en `OpenAIResponsesService` envían `store: true` incondicionalmente. Con `store: true`, OpenAI almacena el contenido del mensaje y la respuesta en sus servidores para su historial de conversación. Estos métodos envían el `organizationContext` del cliente en el primer turno, que puede incluir datos sensibles de flota.

**Nota:** `FleetMindService.ts` línea 115 usa `store: conv.lastResponseId != null` (solo almacena en conversaciones multi-turno existentes — esto es correcto). El problema está en los métodos del propio `OpenAIResponsesService`.

#### Codigo evidencia

`backend/src/services/OpenAIResponsesService.ts` líneas 419-431:
```typescript
async chat(message: string, previousResponseId?: string, organizationContext?: unknown): Promise<AIResponse> {
    // ...
    if (!previousResponseId) {
        const contextPrompt = organizationContext 
            ? `Contexto de la organización:\n${JSON.stringify(organizationContext, null, 2)}\n\n`
            : '';
        input = `${contextPrompt}Usuario: ${message}`;
    }
    return await this.createResponse({
        // ...
        store: true,   // ← almacena en OpenAI servers; organizationContext incluido
        // ...
    });
}
```

#### Root cause

Estos dos métodos (`chat` y `chatWithDatabaseAccess`) son helpers de alto nivel en `OpenAIResponsesService` que no son los que usa `FleetMindService` directamente (FleetMind usa `createResponse` directamente con la lógica de `store` correcta). Los métodos helper tienen `store: true` hardcodeado.

INFERENCIA: El repo no tiene tests de integración que verifiquen si `chat()` o `chatWithDatabaseAccess()` son llamados desde algún endpoint activo. Si se activan en el futuro, el `store: true` sería problemático con datos de flota en el contexto.
Cómo verificar con el owner: confirmar si `openAIResponsesService.chat()` (no `fleetMindService.chat()`) tiene algún caller activo en endpoints.

#### Impacto de negocio

Si algún futuro caller pasa `organizationContext` con datos de la flota (vehículos, conductores, events) a `chat()`, esos datos quedan almacenados en OpenAI. Para clientes en España (GDPR/LOPDGDD), esto puede constituir una transferencia no consentida a un procesador fuera de la UE sin garantías adecuadas.

#### Solucion propuesta

```typescript
// Cambiar store: true → store: false en ambos helpers
async chat(...): Promise<AIResponse> {
    return await this.createResponse({
        store: false,  // datos de flota no deben quedar en OpenAI servers
        // ...
    });
}

async chatWithDatabaseAccess(...): Promise<AIResponse> {
    return await this.createResponse({
        store: false,
        // ...
    });
}
```

#### Criterio de verificacion

`grep -n "store: true" backend/src/services/OpenAIResponsesService.ts` debe devolver 0 resultados (o solo con comentario que justifique la excepción).

#### Esfuerzo estimado

5 minutos. 1 archivo. 2 cambios de línea.

---

### FINDING-T7-03: TomTom API key leída con `process.env` directo en 3 lugares distintos (bypassing config)

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** mejora deseable
**Files:**
- `backend/src/services/tomtomSpeedService.ts` línea 24
- `backend/src/services/geoprocessing/TomTomSpeedLimitService.ts` línea 14
- `backend/src/controllers/TelemetryV2Controller.ts` línea 877
**Block:** B6

#### Que esta mal

`TOMTOM_API_KEY` está declarada en `env.ts` (línea 140) como parte del schema Zod validado, pero ninguno de los tres consumidores usa `config.tomtom.apiKey` — todos hacen `process.env.TOMTOM_API_KEY` directamente. Esto significa:

1. La validación Zod del startup **no se aplica** a estos lectores (si la key cambia entre arranques no hay reinicio del singleton).
2. Hay 3 fuentes de verdad divergentes para la misma key.
3. El valor en `config` y los valores en `process.env` pueden diferir si el dotenv se carga después de la instanciación de los servicios.

#### Codigo evidencia

`backend/src/services/tomtomSpeedService.ts` línea 24:
```typescript
this.apiKey = process.env.TOMTOM_API_KEY || '';
```

`backend/src/services/geoprocessing/TomTomSpeedLimitService.ts` línea 14:
```typescript
private readonly TOMTOM_API_KEY = process.env.TOMTOM_API_KEY || '';
```

`backend/src/controllers/TelemetryV2Controller.ts` línea 877:
```typescript
const apiKey = process.env.TOMTOM_API_KEY;
```

Sin embargo, `config/env.ts` ya declara y valida `TOMTOM_API_KEY` en el schema Zod. El objeto `config` no tiene una propiedad `tomtom.apiKey` exportada — la key no se propaga al objeto config final.

#### Root cause

La key fue añadida al schema Zod pero no se exportó como `config.tomtom = { apiKey: env.TOMTOM_API_KEY }` en el objeto de configuración final de `env.ts`.

#### Impacto de negocio

Menor — en la práctica `process.env` contiene el valor correcto. El riesgo es operacional: si se necesita rotar la key sin reiniciar (hot reload), o si en el futuro se añaden pruebas de config, los tres lectores se saltan la capa de configuración centralizada.

#### Solucion propuesta

En `backend/src/config/env.ts`, añadir al objeto exportado:

```typescript
export const config = {
    // ... existente ...
    tomtom: {
        apiKey: env.TOMTOM_API_KEY ?? ''
    },
    // ...
};
```

Y reemplazar los tres `process.env.TOMTOM_API_KEY` con `config.tomtom.apiKey`.

#### Criterio de verificacion

`grep -rn "process.env.TOMTOM_API_KEY" backend/src/` debe devolver 0 resultados.

#### Esfuerzo estimado

20 minutos. 4 archivos (env.ts + los 3 consumidores).

---

### FINDING-T7-04: TomTom tile proxy expone el API key en la URL (sin enmascaramiento en logs)

**Severity:** MEDIUM
**Domain:** security
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/controllers/TelemetryV2Controller.ts` (líneas 877-895)
**Block:** B6

#### Que esta mal

El tile proxy construye la URL de TomTom con la API key embebida en el query string:

```typescript
const tileUrl = `https://api.tomtom.com/map/1/tile/${style}/${z}/${x}/${y}.png?key=${apiKey}`;
const response = await fetch(tileUrl);
```

Winston y cualquier logger que capture URLs (reverse proxy, nginx access log, Sentry, etc.) registra `tileUrl` completa con `key=<apiKey>`. Si el nivel de log es `debug` o si hay un proxy intermedio con logging de requests, la key queda expuesta en logs.

#### Codigo evidencia

`backend/src/controllers/TelemetryV2Controller.ts` líneas 877-895:

```typescript
const apiKey = process.env.TOMTOM_API_KEY;
if (!apiKey) {
    return res.status(500).json({ success: false, error: 'TomTom API key no configurada' });
}
const tileUrl = `https://api.tomtom.com/map/1/tile/${style}/${z}/${x}/${y}.png?key=${apiKey}`;
const response = await fetch(tileUrl);
// tileUrl completa nunca se sanitiza antes de ser potencialmente logueada
```

Adicionalmente, `TomTomSpeedLimitService.ts` línea 88 hace lo mismo:

```typescript
const url = `${this.TOMTOM_BASE_URL}?point=${lat},${lon}&unit=KMPH&key=${this.TOMTOM_API_KEY}`;
const response = await axios.get(url, { timeout: 5000, ... });
```

#### Root cause

El patrón estándar de APIs de terceros (TomTom, Google Maps) pone la key en el query string, lo cual es cómodo pero inseguro si hay logging de URLs.

#### Impacto de negocio

Si la key de TomTom queda en logs del VPS o en un sistema de monitorización externo, un atacante con acceso a logs puede usar la key para generar costos. Las keys de TomTom no tienen scope/limitación de dominio por defecto.

#### Solucion propuesta

Opción 1 (FIX rápido): sanitizar la URL antes de loguear:
```typescript
const sanitizedUrl = tileUrl.replace(/key=[^&]+/, 'key=REDACTED');
logger.debug('TomTom tile request', { url: sanitizedUrl });
```

Opción 2 (mejor): usar `Authorization` header si TomTom lo soporta para ese endpoint. Si no, asegurarse de que los logs de nginx/Docker no capturen query strings completas.

#### Criterio de verificacion

Verificar que en los logs del VPS no aparezca `key=<valor>` para requests a `api.tomtom.com`.

#### Esfuerzo estimado

15 minutos. 2 archivos (TelemetryV2Controller.ts + TomTomSpeedLimitService.ts). Solo para el sanitizing de logs.

---

### FINDING-T7-05: `EmbeddingService` falla silenciosamente con throw en producción si OpenAI rechaza el batch (fuera de 429/5xx)

**Severity:** MEDIUM
**Domain:** operations
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/services/fleetmind/EmbeddingService.ts` (líneas 62-96)
**Block:** B6

#### Que esta mal

`embedWithRetry` tiene lógica de retry solo para `status === 429` o `status >= 500`. Para cualquier otro error (401 — key inválida, 400 — input malformado, timeout de red, error de DNS), `isRetryable = false` y el error se lanza inmediatamente hacia `IndexingService`, que a su vez lo lanza hacia el worker de BullMQ.

El worker (`fleetmindIndexingWorker.ts`) captura el error y loguea, pero BullMQ lo trata como job fallido y lo reintenta según la configuración de reintentos. Si la causa es una key inválida, el reintento loop generará N fallos hasta agotar los intentos de BullMQ.

#### Codigo evidencia

`backend/src/services/fleetmind/EmbeddingService.ts` líneas 73-83:

```typescript
} catch (error: unknown) {
    const status = (error as { status?: number }).status;
    const isRetryable = status === 429 || (status !== undefined && status >= 500);

    if (!isRetryable || attempt === MAX_RETRIES - 1) {
        logger.error('[EmbeddingService] Embedding failed after retries', {
            attempt: attempt + 1,
            textsCount: texts.length,
            error: error instanceof Error ? error.message : String(error)
        });
        throw error;   // ← propaga hacia IndexingService → BullMQ
    }
```

Para un 401 (key expirada), `isRetryable = false` → throw en primer intento → BullMQ retry 3 veces más → 4 llamadas fallidas a OpenAI antes de declarar el job como muerto.

#### Root cause

La lógica de "fail fast" en errores no retryables es correcta en principio, pero el problema es que el flujo de error no diferencia entre "error transitorio" (reintentar en BullMQ OK) y "error permanente" (key inválida — no tiene sentido reintentar en BullMQ).

#### Impacto de negocio

Si la OPENAI_API_KEY expira o es revocada, el indexing worker de FleetMind generará docenas de jobs fallidos antes de que alguien note el problema. No hay alertas. CostGuard no intercepta errores de embedding (solo intercepta antes de `createResponse` en `OpenAIResponsesService`).

#### Solucion propuesta

```typescript
} catch (error: unknown) {
    const status = (error as { status?: number }).status;
    const isRetryable = status === 429 || (status !== undefined && status >= 500);

    if (!isRetryable || attempt === MAX_RETRIES - 1) {
        logger.error('[EmbeddingService] Embedding failed after retries', {
            attempt: attempt + 1, textsCount: texts.length,
            error: error instanceof Error ? error.message : String(error)
        });
        // Para errores permanentes (401, 403), wrappear como no-reintentable en BullMQ
        if (status === 401 || status === 403) {
            const permanentErr = new Error(`Embedding auth error (${status}) — check OPENAI_API_KEY`);
            (permanentErr as Error & { unrecoverable?: boolean }).unrecoverable = true;
            throw permanentErr;
        }
        throw error;
    }
```

En el worker, verificar `err.unrecoverable` para mover el job a dead letter sin reintento.

#### Criterio de verificacion

Test: simular 401 de OpenAI en `EmbeddingService` — verificar que el job se mueve a dead letter sin reintentos adicionales y que se loguea `[EmbeddingService] auth error`.

#### Esfuerzo estimado

1 hora (servicio + worker + test). 2 archivos.

---

## Hallazgos fuera de scope (derivados)

- **Cross-ref T2:** `AIService.ts` y `AdvancedAIService.ts` ejecutan queries Prisma sin paginación sobre toda la organización (ej: `prisma.session.findMany` con `include: { StabilityMeasurement, GpsMeasurement }` sin `take`). Potencial N+1 / memoria en orgs grandes. Derivar a T2/T4.
- **Cross-ref T5:** `FleetMindController.test.ts` existe pero no se verificó su cobertura de los flujos de prompt injection. Derivar a T5.

---

## Evaluación de Áreas Limpias

Las siguientes áreas se auditaron y NO generan findings:

### ✅ Modelo de IA — `gpt-4o` es válido

`OpenAIResponsesService` usa `defaultModel = 'gpt-4o'` (línea 194) y todos los callers concretos pasan `model: 'gpt-4o'` explícitamente. El comentario en el archivo menciona "GPT-5" en la documentación (línea 4) pero el código ejecutable usa `gpt-4o` — no hay bug de modelo inválido.

### ✅ CostGuard cubre todas las llamadas a OpenAI Responses API

`OpenAIResponsesService.createResponse()` (líneas 240-291) llama a `aiCostGuard.check()` antes de la llamada al LLM y `aiCostGuard.record()` tras la respuesta. Todos los callers del sistema (FleetMindService, analyzeStability, analyzeTelemetry, etc.) pasan por `createResponse`. El CostGuard tiene límites razonables (50 req/org/hora, 20 req/user/hora, 200 global/hora, $10/día).

### ✅ GPS coords no se embeden en el vector store

`ChunkingService.ts` `formatStabilityEvent()` (líneas 57-68) no incluye `lat` ni `lon` en el texto embebido. Los 6 source tables indexados (AdvancedVehicleKPI, stability_events, SpeedViolation, SugerenciaIA, MaintenanceRecord, evaluations) no incluyen coordenadas GPS en sus chunked representations.

### ✅ Valhalla tiene timeout y fallback documentado

`MapMatchingService.ts` configura `REQUEST_TIMEOUT_MS = 30_000` por chunk y un `globalAbort = AbortSignal.timeout(120_000)` para el conjunto. Cuando Valhalla falla, devuelve `{ valhallaFailed: true }` y el pipeline upstream (SpeedViolationPostProcessor, CanonicalLimitResolver) maneja este flag con fallback a límites OSM/estáticos. El comportamiento no es silencioso — se loguea con `logger.warn`.

### ✅ FleetMind tiene rate limiter en el único endpoint de chat

`fleetmind.routes.ts` línea 35: `router.post('/chat', chatRateLimiter, ...)` con 20 req/min por usuario.

### ✅ AIUsageLog persiste tokens usados en la BD

`OpenAIResponsesService.createResponse()` (líneas 312-324) hace `prisma.aIUsageLog.create()` (fire-and-forget) con `inputTokens`, `outputTokens`, `totalTokens`, `model`, `endpoint`, `organizationId`, `userId`. El schema `AIUsageLog` en `prisma/schema.prisma` línea 2550 confirma el modelo existe. Esto es el mecanismo de cost tracking a largo plazo (complementario al CostGuard que es en-tiempo-real).

### ✅ FleetMind tiene multi-tenant isolation

`FleetMindService.ts` pasa `organizationId` a todas las queries de tool handlers. Cada handler verifica `organizationId: orgId` en el where de Prisma. El vector search en RetrievalService (no auditado directamente, pero el scope de indexación en `IndexingService.fetchPage` filtra por `organizationId`).

---

## Resumen de Findings

| ID | Título | Severity | Action | Status |
|----|--------|----------|--------|--------|
| T7-01 | `/api/ai/*` sin rate limiter | MEDIUM | FIX | OPEN |
| T7-02 | `store: true` en helpers de OpenAIResponsesService | MEDIUM | FIX | OPEN |
| T7-03 | TomTom API key bypassa `config` (3 lecturas directas de `process.env`) | LOW | FIX | OPEN |
| T7-04 | TomTom API key expuesta en URLs logueadas | MEDIUM | FIX | OPEN |
| T7-05 | EmbeddingService falla silenciosamente con errores permanentes (401/403) | MEDIUM | FIX | OPEN |

**v14 closures:**
- T7-01 (v14) — Prompt injection → 400: **CONFIRMED AT HEAD** ✅
- T7-02 (v14) — GPS coords excluidas de OpenAI: **CONFIRMED AT HEAD** ✅
- T7-03 (v14) — CostGuard Redis persist: **CONFIRMED AT HEAD** ✅

**Regresiones:** 0

---

*T7 — AI & External Integrations — v15-KARPATHY — 2026-04-17*
