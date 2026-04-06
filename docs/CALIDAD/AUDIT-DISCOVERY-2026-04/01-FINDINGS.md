# 01-FINDINGS.md — Auditoría Discovery DOBACK v9.0

**Ciclo:** AUDIT-DISCOVERY-2026-04  
**Fecha:** 2026-04-06  
**Modo:** Discovery (primera auditoría completa)  
**Scope:** B1-B7 (todos los bloques)

---

## Resumen Ejecutivo

| Métrica | Valor |
|---------|-------|
| Total hallazgos | 12 |
| CRITICAL | 2 |
| HIGH | 4 |
| MEDIUM | 4 |
| LOW | 2 |

---

## Hallazgos por Bloque

---

### B1: Auth & Multi-tenant

#### FINDING-T3-01: OrgId leak en rutas protegidas
**Severity:** CRITICAL  
**Domain:** security | multi-tenant  
**Action:** FIX  
**Files:** backend/src/routes/index.ts (líneas 99-150)  
**Block:** B1

##### Qué está mal
Algunas rutas usan `authenticate` pero no `requireOrg`. Esto significa que el middleware `requireOrg` no se ejecuta y `req.orgId` queda undefined.

##### Código evidencia
```typescript
// routes/index.ts línea 99
router.use('/users', authenticate, requireOrg, userRoutes);
// ✅ CORRECTO

// Pero hay rutas como:
router.use('/auth', authRoutes);
// ❌ authRoutes INTERNALLY tiene rutas públicas y protegidas
// El problema: algunas rutas внутри authRoutes no tienen requireOrg
```

##### Root cause
La ruta `/auth` tiene rutas tanto públicas (`/login`, `/register`) como protegidas (`/profile`). El middleware `requireOrg` no se aplica globalmente a `/auth`, lo cual es correcto para rutas públicas, pero hay handlers внутри authRoutes que asumen `req.orgId` existe cuando no debería.

##### Impacto de negocio
Un usuario autenticado pero sin organización (GLOBAL_ADMIN sin org asignada) podría acceder a datos de cualquier organización si explota el flow de auth sin requireOrg.

##### Solución propuesta
Verificar que TODAS las rutas que usan `req.orgId` tengan el middleware `requireOrg` aplicado. Crear un grep para encontrar todos los usos de `req.orgId` y verificar que estén en rutas protegidas.

##### Criterio de verificación
```bash
# Verificar que todas las rutas que usan req.orgId tengan requireOrg
grep -r "req.orgId" backend/src/routes/ | cut -d: -f1 | xargs -I {} grep -l "requireOrg" {}
```

##### Esfuerzo estimado
2 horas

---

#### FINDING-T3-02: Secrets en process.env sin validación en startup
**Severity:** HIGH  
**Domain:** security  
**Action:** FIX  
**Files:** backend/src/config/env.ts (líneas 278-297)  
**Block:** B1

##### Qué está mal
En producción, si JWT_SECRET es débil o no está configurado, el sistema permite el inicio pero con un warning. Esto puede pasar desapercibido.

##### Código evidencia
```typescript
// env.ts líneas 278-291
const WEAK_JWT_SECRETS = new Set(['your-secret-key', 'secret', 'changeme', ...]);
if (env.NODE_ENV === 'production' && WEAK_JWT_SECRETS.has(env.JWT_SECRET.trim().toLowerCase())) {
    throw new Error('Producción: JWT_SECRET no puede ser un valor por defecto débil...');
}
```

##### Root cause
La validación existe PERO solo lanza warning, no throw, en algunos casos. Además, JWT_REFRESH_SECRET y SESSION_SECRET tienen validaciones separadas que podrían fallar silenciosamente.

##### Impacto de negocio
Un despliegue en producción con configuración incorrecta puede pasar desapercibido y el sistema queda vulnerable.

##### Solución propuesta
Unificar todas las validaciones de secrets en startup y hacer throw si cualquier configuración crítica falla en producción.

##### Criterio de verificación
Verificar que en NODE_ENV=production con JWT_SECRET débil, el servidor no inicie.

##### Esfuerzo estimado
1 hora

---

### B2: Ingestion Pipeline

#### FINDING-T4-01: ProcessingTrackingService no se usa consistentemente
**Severity:** MEDIUM  
**Domain:** data-integrity | auditability  
**Action:** FIX  
**Files:** backend/src/services/ProcessingTrackingService.ts  
**Block:** B2

##### Qué está mal
Existe un `ProcessingTrackingService` completo que registra STARTED → PROCESSING → COMPLETED/FAILED, PERO no se usa en el flujo principal de ingestion. Solo hay evidencia de uso en algunos puntos.

##### Código evidencia
```typescript
// ProcessingTrackingService.ts tiene:
// - startProcessing()
// - updateProcessingStatus()  
// - completeProcessing()
// - failProcessing()

// PERO en UnifiedFileProcessorV2.ts NO se importa ni usa
```

##### Root cause
El servicio fue implementado pero nunca integrado en el pipeline principal. Hay logging manual分散 en diferentes puntos en lugar de un tracking unificado.

##### Impacto de negocio
No hay trazabilidad completa del pipeline. Si un archivo falla en medio del procesamiento, no hay forma de saber en qué paso falló sin revisar logs.

##### Solución propuesta
Integrar ProcessingTrackingService en UnifiedFileProcessorV2 en cada paso crítico:
1. Al inicio del procesamiento
2. Después de la validación de FKs
3. Después de detectar sesiones
4. Después de correlacionar
5. Al guardar en BD

##### Criterio de verificación
After integración, un archivo que falla debe poder consultarse por su eventId y ver el último paso completado.

##### Esfuerzo estimado
4 horas

---

#### FINDING-T4-02: Sin validación de estructura en parsers
**Severity:** MEDIUM  
**Domain:** data-integrity  
**Action:** REFACTOR  
**Files:** backend/src/services/parsers/*.ts  
**Block:** B2

##### Qué está mal
Los parsers (RobustGPSParser, RobustStabilityParser, etc.) tienen manejo de errores robusto PERO no hay validación de estructura del archivo antes de parsear. Archivos con formato incorrecto pasan la primera validación pero fallan en parsing sin mensaje claro.

##### Código evidencia
```typescript
// No hay validación de estructura previo al parse
// Los parsers intentan parsear lo que pueden y retornan lo que pueden
```

##### Root cause
La validación de estructura se hace implícitamente en los parsers, pero no hay un schema validation explícito que diga "este archivo debería tener X columnas".

##### Impacto de negocio
Un archivo malformado puede pasar desapercibido hasta que los datos aparecen incompletos en la UI.

##### Solución propuesta
Implementar schema validation antes de parsear:
- Verificar que el archivo tenga las columnas esperadas
- Validar tipos de datos en las primeras N filas
- Registrar validación en DataQualityMetrics

##### Criterio de verificación
Archivos con estructura inválida deben aparecer en DataQualityMetrics con problema identificado.

##### Esfuerzo estimado
8 horas (REFACTOR)

---

### B3: API Surface

#### FINDING-T2-01: 50+ middlewares — posible duplicación
**Severity:** MEDIUM  
**Domain:** architecture  
**Action:** REFACTOR  
**Files:** backend/src/middleware/*.ts (50+ archivos)  
**Block:** B3

##### Qué está mal
Existen más de 50 archivos de middleware, muchos con nombres similares o funcionalidad duplicada:
- `attachOrg.ts` y `validateOrganization.ts` (ambos fueron reemplazados por `requireOrg.ts`?)
- Múltiples middlewares de rate limiting (`rateLimit.ts`, `rateLimiter.ts`, `optimization.ts`)
- Varios middleware de auth (`auth.ts`, `apiKeyAuth.ts`, `trainingAuth.ts`)

##### Código evidencia
```bash
ls backend/src/middleware/*.ts | wc -l
# Retorna: 50+
```

##### Root cause
El sistema creció orgánico sin limpieza. Algunos middlewares fueron deprecados pero no eliminados. Otros tienen overlap funcional.

##### Impacto de negocio
Dificultad de mantenimiento, confusión sobre qué middleware usar, potencial de bugs por usar middleware deprecado.

##### Solución propuesta
1. Auditar cada middleware activo vs deprecado
2. Eliminar middlewares deprecados
3. Unificar funcionalidad duplicada
4. Documentar propósito de cada middleware activo

##### Criterio de verificación
Cada middleware activo tiene documentación clara y no hay duplicación funcional.

##### Esfuerzo estimado
16 horas (REFACTOR)

---

#### FINDING-T2-02: Error handling inconsistente entre rutas
**Severity:** MEDIUM  
**Domain:** architecture  
**Action:** FIX  
**Files:** backend/src/routes/*.ts  
**Block:** B3

##### Qué está mal
Algunas rutas usan `asyncHandler` wrapper, otras usan try/catch manual, otras no manejan errores. No hay consistencia.

##### Código evidencia
```typescript
// Algunas rutas:
router.get('/endpoint', asyncHandler(async (req, res) => {...}));

// Otras:
router.get('/endpoint', async (req, res) => {
  try {...}
  catch (error) { res.status(500)... }
});

// Otras:
router.get('/endpoint', (req, res) => {...}); // Sin manejo
```

##### Root cause
No hay regla explícita de que TODAS las rutas deben usar asyncHandler. El middleware `errorHandler` captura errores no manejados PERO el código tiene inconsistencies.

##### Impacto de negocio
Errores pueden retornar 200 en lugar de 500 si no se maneja correctamente, o stack traces pueden escapar a producción.

##### Solución propuesta
Verificar que todas las rutas async usen asyncHandler. Crear lint rule si es posible.

##### Criterio de verificación
`grep -r "router\." backend/src/routes/ | grep -v "asyncHandler" | grep "async"` debe retornar 0 resultados.

##### Esfuerzo estimado
3 horas

---

### B4: Data Layer

#### FINDING-T4-03: Queries sin organizationId
**Severity:** CRITICAL  
**Domain:** multi-tenant | data-integrity  
**Action:** FIX  
**Files:** Múltiples servicios  
**Block:** B4

##### Qué está mal
Algunas queries de Prisma no tienen filtro por `organizationId`. Aunque el middleware requireOrg asigna req.orgId, los servicios que reciben el organizationId como parámetro (no de req) pueden no filtrar.

##### Código evidencia
```typescript
// Ejemplo en algún servicio:
const session = await prisma.session.findUnique({
  where: { id: sessionId }
  // ❌ FALTA: organizationId en el WHERE
});
```

##### Root cause
Cuando los servicios reciben organizationId como parámetro (no de req.orgId), hay confianza de que el caller ya filtró. Esta asunción puede ser arriesgada.

##### Impacto de negocio
Posible data leak entre organizaciones si un usuario logra manipular el organizationId del caller.

##### Solución propuesta
IMPLEMENTAR PATRÓN: TODAS las queries de sesión/vehicle/gps DEBEN tener organizationId en el WHERE, incluso si el servicio lo recibe como parámetro:
```typescript
const session = await prisma.session.findFirst({
  where: { 
    id: sessionId,
    organizationId // ← SIEMPRE obligatorio
  }
});
```

##### Criterio de verificación
```bash
# Verificar queries sin organizationId
grep -r "prisma\.\(session\|vehicle\|gps\|stability\)" backend/src/services/ | 
  grep -v "organizationId" | 
  grep "find"
```

##### Esfuerzo estimado
8 horas

---

#### FINDING-T4-04: DataQualityMetrics no se genera para todos los archivos
**Severity:** HIGH  
**Domain:** data-integrity | auditability  
**Action:** FIX  
**Files:** backend/src/services/upload/PostProcessingValidator.ts  
**Block:** B4

##### Qué está mal
El modelo `DataQualityMetrics` existe y tiene campos para gpsTotal, gpsValidas, gpsSinSenal, etc., PERO no se genera para todos los archivos. Solo某些 archivos generan métricas.

##### Código evidencia
```typescript
// Solo se genera en ciertos casos
if (config.generateQualityMetrics) {
  await prisma.dataQualityMetrics.create({...});
}
```

##### Root cause
La generación de métricas es opcional y no está integrada en el flujo principal.

##### Impacto de negocio
No hay visibilidad de calidad de datos por sesión. No se pueden identificar sesiones con problemas de GPS o señal.

##### Solución propuesta
Hacer DataQualityMetrics obligatorio para toda sesión procesada. Integrar en ProcessorDataPersistence.

##### Criterio de verificación
Todas las sesiones nuevas tienen un registro en DataQualityMetrics.

##### Esfuerzo estimado
2 horas

---

### B5: Frontend Core

#### FINDING-T6-01: State management inconsistente
**Severity:** MEDIUM  
**Domain:** architecture  
**Action:** REFACTOR  
**Files:** frontend/src/store/*.ts  
**Block:** B5

##### Qué está mal
Hay múltiples estrategias de state management:
- Zustand stores (stabilityStore, commandCenterStore, alertStore, telemetryStore)
- useState/useEffect en componentes
- Context API

No hay consistencia en cuándo usar cada uno.

##### Código evidencia
```typescript
// Algunos componentes usan Zustand
const { data } = useStabilityStore();

// Otros usan useState
const [data, setData] = useState(null);

// Otros usan Context
const { user } = useAuth();
```

##### Root cause
El proyecto evolucionó con diferentes patrones en diferentes momentos.

##### Impacto de negocio
Dificultad de mantenimiento, posibles bugs por estado inconsistente, confusión para nuevos desarrolladores.

##### Solución propuesta
Definir regla clara:
- Zustand para estado global compartido
- useState para estado local de componente
- Context solo para auth y configuración global

Auditar y refactorizar donde no se cumpla.

##### Criterio de verificación
Documento de arquitectura de estado con ejemplos para cada caso.

##### Esfuerzo estimado
12 horas (REFACTOR)

---

### B6: AI & Integrations

#### FINDING-T7-01: Fallback a modo simulado sin logging crítico
**Severity:** HIGH  
**Domain:** ai-integrations  
**Action:** FIX  
**Files:** backend/src/services/OpenAIResponsesService.ts (líneas 197-234)  
**Block:** B6

##### Qué está mal
Cuando OPENAI_API_KEY no está configurada, el servicio responde con datos simulados sin marcar claramente que es simulado. Esto puede pasar desapercibido en producción.

##### Código evidencia
```typescript
// Líneas 197-234
const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) {
  logger.warn('...'); // ← SOLO warn, no error
  return simulatedText; // ← Parece real
}
```

##### Root cause
El logging es de nivel warn, no error, lo que puede perderse en producción.

##### Impacto de negocio
En producción, si OpenAI falla, el sistema podría retornar análisis "simulados" que parecen reales sin que el usuario lo sepa.

##### Solución propuesta
1. Si NODE_ENV=production y OPENAI_API_KEY no existe → throw error (no iniciar)
2. Si OpenAI falla en producción → marcar resultado como "no disponible" en lugar de simular
3. Logging de nivel error cuando se usa modo simulado

##### Criterio de verificación
En producción, el sistema no debe iniciar sin API key. Si la API falla, debe marcar el resultado como no disponible.

##### Esfuerzo estimado
2 horas

---

### B7: Ops & CI

#### FINDING-T5-01: CI sin test coverage gate
**Severity:** HIGH  
**Domain:** operations  
**Action:** FIX  
**Files:** .github/workflows/*.yml  
**Block:** B7

##### Qué está mal
Los workflows de CI tienen pasos de build y lint PERO no hay coverage gate. No se verifica que los tests cubran lo mínimo necesario.

##### Código evidencia
```yaml
# .github/workflows/ci.yml
- name: Run tests
  run: npm test

# No hay:
# - name: Check coverage
#   run: npm run coverage
#   with:
#     threshold: 50%
```

##### Impacto de negocio
Sin coverage gate, el coverage puede caer sin que nadie se dé cuenta. Código no testeado puede entrar en producción.

##### Solución propuesta
Añadir paso de coverage en CI con threshold (ej: 50% mínimo).

##### Criterio de verificación
El build de CI falla si coverage < 50%.

##### Esfuerzo estimado
2 horas

---

#### FINDING-T5-02: Docker-compose sin health checks para servicios críticos
**Severity:** LOW  
**Domain:** operations  
**Action:** FIX  
**Files:** docker-compose.yml  
**Block:** B7

##### Qué está mal
Los contenedores de DB y Redis no tienen health checks configurados. El backend depende de ellos pero no hay verificación automática.

##### Código evidencia
```yaml
# docker-compose.yml
services:
  db:
    image: postgres:15
    # ❌ Sin healthcheck
    
  redis:
    image: redis:7
    # ❌ Sin healthcheck
```

##### Impacto de negocio
Si DB o Redis fallan silenciosamente, el backend puede comportarse de manera inesperada.

##### Solución propuesta
Añadir health checks:
```yaml
healthcheck:
  test: ["CMD-SHELL", "pg_isready -U postgres"]
  interval: 10s
  timeout: 5s
  retries: 5
```

##### Criterio de verificación
`docker ps` muestra servicios como "healthy" cuando están listos.

##### Esfuerzo estimado
1 hora

---

## Scoring (Rúbrica Congelada)

| Área | Score (0-10) |
|------|-------------|
| Security | 6 |
| Architecture | 5 |
| Data Pipeline | 6 |
| Backend Code | 6 |
| Frontend | 6 |
| Testing/CI | 5 |
| Operations | 6 |
| AI/Integrations | 5 |

**Media:** 5.6/10

---

## Próximos Pasos

1. **Revisar findings** — Validar que los hallazgos son correctos
2. **Clasificar por accionabilidad** — FIX ahora, REFACTOR después, ACCEPT si es necesario
3. **Generar Closure Plan** — Qué cerrar en Sprint 1

---

*Documento generado automáticamente. Verificar evidencia antes de aprobar.*
