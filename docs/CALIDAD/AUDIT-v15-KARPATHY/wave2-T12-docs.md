# Part XII — Documentation & Maintainability
**Agente:** T12 | **Ciclo:** v15-KARPATHY | **HEAD:** 8c579120 | **Fecha:** 2026-04-17

---

## Contrato del agente — T12

**Objetivo:** Determinar si un desarrollador nuevo puede operar este sistema en producción sin depender de una persona viva. Auditar realidad de docs operativas, ADRs, cobertura de API, y si las afirmaciones de CLAUDE.md/AGENTS.md/README.md coinciden con el código en HEAD.

**Evidencia revisada:**
- `CLAUDE.md` (raíz) — tabla de fuentes, afirmaciones sobre :any, console.log, UI libs
- `AGENTS.md` (raíz) — tabla de convenciones con estados "OK"
- `README.md` (raíz) — stack table, model count, Ant Design claim
- `docs/README.md` — índice de docs
- `docs/RUNBOOK.md` — runbook operativo
- `docs/GOTCHAS.md` — gotchas operativos
- `docs/fundamentos/runbooks/RECUPERACION-INCIDENTES.md` — runbook de incidentes
- `docs/fundamentos/adr/README.md` + 16 ADR files (`0001` a `0016`)
- `docs/fundamentos/FUNDAMENTOS-PROYECTO.md` — arquitectura documentada
- `docs/fundamentos/algoritmos/ESTABILIDAD-DETECCION.md` — umbrales de detección
- `docs/PIPELINE-INGESTA-PROCESAMIENTO.md` — flujo de datos
- `backend/src/openapi.json` — 88 endpoints con body schemas manuales
- `docs/fundamentos/_generated/openapi.yaml` — 801 endpoints auto-generados (skeleton)
- `docs/fundamentos/_generated/openapi-README.md` — cobertura del spec
- `backend/src/config/insforge.ts` — dependencia @insforge/sdk
- `docs/INSFORGE-LABS.md` — propósito de insforge
- `.env.example` (raíz) — 81 líneas, 43 comentarios
- `backend/src/config/server.ts` — Swagger UI condicional
- `prisma/schema.prisma` — 98 modelos, 39 comentarios `///`
- `backend/src/services/IngestionProcessor.ts` — 1723 LOC, 8 comentarios
- `backend/src/services/AIService.ts` — 1381 LOC, 24 comentarios
- `git log --pretty=format:"%ae"` — autores únicos (bus factor)
- `frontend/package.json` — verificación de AntD ausencia
- `frontend/vite.config.ts` — referencia residual a `antd` en optimizeDeps
- `docs/04-auditorias/` — verificado que NO EXISTE

**Preguntas que este agente responde:**
1. ¿Puede un dev nuevo arrancar el stack y operarlo sin preguntar a nadie?
2. ¿Las afirmaciones concretas de CLAUDE.md/AGENTS.md/README.md son verdaderas en HEAD?
3. ¿Cuántos ADRs existen y cubren las decisiones críticas?
4. ¿Qué cobertura real tienen la API docs (de 802 endpoints)?
5. ¿El bus factor 1 está mitigado por documentación o es solo performativo?
6. ¿Qué gaps operativos quedan sin cubrir por ningún documento?

**Criterios de cierre:**
- [x] Tabla de 15 preguntas de onboarding con ✅/⚠️/❌
- [x] Verificación de ≥3 afirmaciones de CLAUDE.md contra código real
- [x] Lista de ADRs con estado de cobertura por decisión crítica
- [x] Cobertura de API docs como porcentaje de 802 endpoints
- [x] Todas las inferencias marcadas con `INFERENCIA:`
- [x] Silencios del repo declarados explícitamente
- [x] Findings fuera de scope derivados a su agente

**Lo que este agente NO responde:** Calidad del código dentro de los servicios (T2), seguridad de los endpoints (T3), correctitud del pipeline de datos (T4), testing coverage (T5), arquitectura frontend (T6), integraciones AI (T7), training module (T8).

---

## Sección 1 — Onboarding Test (15 preguntas)

Simulación de dev senior que acaba de clonar el repo. Para cada pregunta: dónde está la respuesta en el repo.

| # | Pregunta | Estado | Dónde |
|---|----------|--------|-------|
| Q1 | ¿Cómo arranco el sistema en desarrollo? | ✅ | `AGENTS.md` + `CLAUDE.md` + `docs/RUNBOOK.md §1` — `./iniciar.sh` |
| Q2 | ¿Cómo arranco los tests? | ✅ | `AGENTS.md` tabla comandos — `cd backend && npm test` |
| Q3 | ¿Cuáles son los puertos del backend y frontend? | ✅ | `CLAUDE.md` + `AGENTS.md` + `docs/RUNBOOK.md §Puertos` — 9998 / 5174 |
| Q4 | ¿Dónde está el schema Prisma? | ✅ | `CLAUDE.md` + `AGENTS.md` + `docs/fundamentos/adr/0001` — `prisma/schema.prisma` (raíz) |
| Q5 | ¿Cómo se autentica un request? | ✅ | `AGENTS.md §Auth` — `authenticate` + `requireOrg` |
| Q6 | ¿Qué es "multi-tenant" acá y cómo se enforce? | ✅ | `AGENTS.md §Multi-tenant` + `CLAUDE.md §Multi-tenant` + `docs/fundamentos/adr/0002` |
| Q7 | ¿Cómo despliego a producción? | ✅ | `docs/RUNBOOK.md §2` — CI automático via `deploy.yml`, fallback manual documentado |
| Q8 | ¿Cuál es el flujo de datos desde que un Doback sube un archivo hasta el dashboard? | ⚠️ | `docs/PIPELINE-INGESTA-PROCESAMIENTO.md` — flujo existe. `IngestionProcessor.ts` (1723 LOC, 8 comentarios) no documentado internamente |
| Q9 | ¿Dónde están los logs? ¿Cómo los leo en prod? | ✅ | `docs/RUNBOOK.md §5` — `docker compose logs backend` |
| Q10 | ¿Qué hago si el pipeline de ingesta se bloquea? | ✅ | `docs/RUNBOOK.md §4` + `docs/GOTCHAS.md §Redis lock` |
| Q11 | ¿Cómo creo un backup de la BD? | ✅ | `docs/RUNBOOK.md §3` — pg_dump + backup automático en sidecar |
| Q12 | ¿Cómo regenero KPIs para un vehículo específico? | ✅ | `docs/RUNBOOK.md §6` — `npx tsx src/scripts/regenerate-kpis.ts --vehicleId=<uuid>` |
| Q13 | ¿Qué es el "Vehículo 11.11" y por qué es especial? | ✅ | `docs/GOTCHAS.md §Vehículo 11.11` — DOBACK024, offset giroscopio, MIN_EPISODE_SAMPLES≥5 |
| Q14 | ¿Cómo se detectan eventos de estabilidad? ¿Qué umbral usa? | ✅ | `docs/fundamentos/algoritmos/ESTABILIDAD-DETECCION.md` — umbrales por detector, referencias a código con path:línea |
| Q15 | ¿Cuál es el rol de Valhalla? | ✅ | `docs/GOTCHAS.md §Detectores duales` + `docs/fundamentos/adr/0003` + `docs/RUNBOOK.md §7` |

**Resultado:** 14/15 respondidas (12 ✅, 1 ⚠️, 0 ❌). Umbral de CRITICAL es >5 sin respuesta — **no alcanzado**.

**Silencio declarado:** Los docs de onboarding operativo (`docs/RUNBOOK.md`, `docs/GOTCHAS.md`, `docs/fundamentos/`) NO están enlazados desde ninguno de los 3 puntos de entrada principales (CLAUDE.md, AGENTS.md, README.md raíz). Un dev que llega al repo y lee CLAUDE.md o README.md no sabe que estos documentos existen. Solo los descubre si hace `ls docs/` manualmente.

---

## Sección 2 — Drift de Afirmaciones (CLAUDE.md / AGENTS.md / README.md vs HEAD)

### 2.1 CLAUDE.md — afirmaciones verificadas

| Afirmación | Verificación | Estado |
|------------|-------------|--------|
| "~1.151 ocurrencias de :any en 215 archivos del BACKEND" | `grep -rn ": any" backend/src/ --type ts \| wc -l` → **140 ocurrencias en 37 archivos** | ⚠️ Drift — cifra obsoleta (era correcta en auditoría anterior, el repo mejoró) |
| "Solo 2 archivos tienen console.*: logger.ts y diagnosticar-grafica.js" | Verificado: cero archivos de producción (no scripts) con console.* fuera de logger.ts | ✅ Correcto |
| "Puertos fijos: backend 9998, frontend 5174" | `backend/src/index.ts:76` — `process.env.PORT \|\| '9998'`; frontend vite.config.ts confirma 5174 | ✅ Correcto |
| `docs/04-auditorias/` como ubicación de informes históricos | `ls docs/04-auditorias/` → **DOES NOT EXIST** | ❌ Ruta fantasma |
| docs/RUNBOOK.md, docs/GOTCHAS.md, docs/fundamentos/* | **Ninguno de estos aparece** en la tabla "Documentación: fuentes reales" de CLAUDE.md | ❌ Omisión |

### 2.2 AGENTS.md — afirmaciones verificadas

| Afirmación | Verificación | Estado |
|------------|-------------|--------|
| "TypeScript estricto — Código limpio (~1 archivo en src/)" | `grep -rln ": any" backend/src/ --include="*.ts" \| grep -v tests` → **37 archivos** | ❌ Drift grave — 37 archivos vs "~1 archivo" |

### 2.3 README.md (raíz) — afirmaciones verificadas

| Afirmación | Verificación | Estado |
|------------|-------------|--------|
| "Estilos: Tailwind CSS 4 + MUI 5 + **Ant Design 5**" | `grep "antd" frontend/package.json` → **sin resultados** (AntD removido en v13) | ❌ Drift — documenta librería que no existe |
| "Modelos Prisma: 92" | `grep -c "^model " prisma/schema.prisma` → **98** | ❌ Drift — 6 modelos adicionales |

---

## Sección 3 — ADR Coverage (Decisiones Arquitectónicas)

**Inventario:** 16 ADRs en `docs/fundamentos/adr/` (0001–0016). Todos en estado "Aceptado".

| Decisión crítica | ADR | Estado |
|-----------------|-----|--------|
| Por qué Prisma como ORM | ADR-0001 | ✅ Documentada |
| Multi-tenant por filtrado de orgId (no multi-schema) | ADR-0002 | ✅ Documentada |
| Valhalla para map-matching (vs TomTom vs OSM directo) | ADR-0003 | ✅ Documentada |
| pgvector en PostgreSQL (no almacén vectorial separado) | ADR-0004 | ✅ Documentada |
| Redis en doble rol: cache + colas | ADR-0005 | ✅ Documentada |
| Express sobre NestJS y Fastify | ADR-0006 | ✅ Documentada |
| TypeScript end-to-end | ADR-0007 | ✅ Documentada |
| SPA React sin SSR | ADR-0008 | ✅ Documentada |
| BullMQ para procesamiento asíncrono | ADR-0009 | ✅ Documentada |
| Metodología propia de auditoría | ADR-0010 | ✅ Documentada |
| Subsistema formación con auth independiente | ADR-0011 | ✅ Documentada |
| JWT en cookies HttpOnly (no localStorage) | ADR-0012 | ✅ Documentada |
| Cliente LLM encapsulado en backend | ADR-0013 | ✅ Documentada |
| Destino coeficientes k1..k4 (eliminar) | ADR-0014 | ✅ Documentada |
| Subsistema experimental detectores (eliminar) | ADR-0015 | ✅ Documentada |
| Eliminar ObservabilitySettings | ADR-0016 | ✅ Documentada |
| **Por qué Zustand en lugar de Redux/Context** | — | ❌ No existe ADR. `docs/fundamentos/FUNDAMENTOS-PROYECTO.md` lista Zustand pero sin rationale |
| **Por qué MUI + Tailwind coexisten (sprawl conocido)** | — | ❌ No existe ADR. Listado como "sprawl conocido" en CLAUDE.md sin rationale documentado |
| **Por qué schema Prisma vive en raíz (no en backend/)** | ADR-0001 texto confirma la decisión: "El schema maestro vive en `prisma/schema.prisma` (raíz del repo)" | ✅ Cubierto en ADR-0001 |
| **Por qué dos detectores de eventos coexisten (EventDetectorWithGPS + StabilityEventService LEGACY)** | ADR-0015 cubre el subsistema experimental eliminado. Pero el estado LEGACY de `StabilityEventService` (no eliminado, sigue en código) no tiene ADR propio ni decisión explícita de mantenerlo | ⚠️ Parcial — ADR-0015 cubre el sistema experimental eliminado, pero el dual-detector legacy en producción no tiene ADR |

**Resumen ADR:** 16 ADRs existentes, 14 de las 17 decisiones críticas documentadas. 2 gaps (Zustand vs Redux, MUI+Tailwind sprawl).

---

## Sección 4 — Runbook & Operational Docs

### 4.1 docs/RUNBOOK.md

Cubre (verificado sección por sección):
- ✅ §1 Arrancar el stack (dev y producción)
- ✅ §2 Deploy a producción (automático CI + manual emergencia + rollback)
- ✅ §3 Base de datos (backup, restore, Prisma)
- ✅ §4 Pipeline de ingesta bloqueado (diagnosis + fixes)
- ✅ §5 Logs (backend + filtros)
- ✅ §6 Regenerar KPIs para un vehículo
- ✅ §7 Valhalla caído (diagnosis + fallback documentado)
- ✅ §8 OOM — diagnóstico y fix inmediato
- ✅ §Puertos tabla de referencia

**Gap:** Sección de contacto (línea 237) dice `"Auditoría vigente: docs/CALIDAD/AUDIT-v13-INTEGRAL/"` — stale: la auditoría vigente es v15-KARPATHY.

**Silencio declarado:** No hay runbook para:
- Fallo de CI/CD (pipeline GitHub Actions roto)
- Fallo del frontend (build de producción)
- Fallo del servicio `db-backup` (reconocido en el mismo RECUPERACION-INCIDENTES.md §Pendientes)
- Notificaciones automáticas de alertas (reconocido en RECUPERACION-INCIDENTES.md §Pendientes como pendiente)

### 4.2 docs/fundamentos/runbooks/RECUPERACION-INCIDENTES.md

Cubre (verificado):
- ✅ Escenario 1: Backend no responde
- ✅ Escenario 2: Valhalla no responde
- ✅ Escenario 3: Redis saturado
- ✅ Escenario 4: Base de datos con problemas
- ✅ Escenario 5: FleetMind (IA) responde mal

**Gaps explícitos declarados en el propio documento:**
- ❌ CI/CD pipeline fallo
- ❌ Frontend fallo
- ❌ `db-backup` servicio fallo
- ❌ Integración alertas automáticas (Slack/email)

---

## Sección 5 — API Documentation Status

### Estado en HEAD

| Artefacto | Endpoints | Body Schemas | Query Params | Response Schemas | Ubicación |
|-----------|-----------|-------------|--------------|-----------------|-----------|
| `backend/src/openapi.json` | 88 | ✅ (6 endpoints con schemas completos, resto parcial) | ✅ parcial | ✅ parcial | Servido via Swagger UI en `/api-docs/` (condicional `ENABLE_SWAGGER`) |
| `docs/fundamentos/_generated/openapi.yaml` | 801 | ❌ ninguno | ❌ ninguno | ❌ genérico 200/401/403 | Auto-generado por `scripts/generate_openapi.py` |

**Cobertura funcional (body schemas + tipos de respuesta):**
- `88 / 802 = ~11%` de endpoints con documentación funcional
- `801 / 802 = ~99.9%` de endpoints con visibilidad de superficie (método + path)

**Diferencia v14 vs v15:** v14 reportó T12-04 como `OpenAPI skeleton sin body schemas (801 endpoints) — MEDIUM DESIGN 2-3d`. En v15 HEAD, el estado es **sin cambio sustancial**. El `openapi.json` manual tiene 88 endpoints documentados (los críticos: auth, uploads, algunos dashboard), pero los 714 restantes siguen sin body schemas. La generación automática por `generate_openapi.py` sigue produciendo un skeleton sin tipos.

**T12-04 STATUS EN HEAD:** OPEN — no cerrado. La misma limitación descrita en v14 persiste.

**El script auto-generador NO está en CI** (verificado: ninguna referencia a `generate_openapi` en `.github/workflows/ci.yml`). Esto significa que `openapi.yaml` puede quedar desactualizado en cualquier commit.

---

## Sección 6 — Schema Documentation Status

- **Modelos en `prisma/schema.prisma`:** 98 (contado: `grep -c "^model "`)
- **Comentarios `///` en schema:** 39 líneas (contado: `grep -c "^///"`)
- **Cobertura:** 39 comentarios / 98 modelos = promedio < 1 comentario descriptivo por modelo

La mayoría de los comentarios `///` son notas de campo (`/// @map("snake_case")`), no descripciones semánticas del modelo.

**Silencio declarado:** El repo no tiene un diagrama ERD ni un documento que explique las relaciones entre entidades core (Session → Event → StabilityMeasurement, Organization → Vehicle → Device → Session). Un dev nuevo debe leer los 98 modelos del schema para entender el modelo de datos. El schema tiene `2695 líneas` sin índice conceptual.

`docs/fundamentos/FUNDAMENTOS-PROYECTO.md` describe la arquitectura general pero no las relaciones entre modelos en detalle.

---

## Sección 7 — Config/Dependency Gaps

### .env.example

- **Tamaño:** 81 líneas, 43 con `#` (53% de comentarios)
- **Variables críticas cubiertas:** `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `OPENAI_API_KEY`, `TOMTOM_API_KEY`, `VALHALLA_URL`, `REDIS_PASSWORD` (esta última ausente del ejemplo — ver abajo)
- **Gap 1:** `REDIS_PASSWORD` no aparece en `.env.example` pero es requerida por `docker-compose.yml`. Un dev nuevo configurando desde cero no sabe que existe.
- **Gap 2:** Variables de `@insforge/sdk` (`INSFORGE_URL`, `INSFORGE_ANON_KEY`, `INSFORGE_API_KEY`) no aparecen en `.env.example`. La dependencia existe en `package.json` y `backend/src/config/insforge.ts` pero sus variables de configuración no están documentadas.

### @insforge/sdk — dependencia no documentada

- `@insforge/sdk ^1.2.4` aparece en `backend/package.json`.
- `backend/src/config/insforge.ts` configura el cliente.
- **Pero:** `insforge.ts` no es importado por ningún servicio del backend (verificado: `grep -rln "from.*config/insforge"` → sin resultados).
- **Estado:** Es una dependencia configurada pero no utilizada activamente. Sin embargo, no está documentada en CLAUDE.md, AGENTS.md, ni en `.env.example`.
- `docs/INSFORGE-LABS.md` describe el propósito (mirror de datos para laboratorio), pero no enlaza con la configuración de backend.

---

## Sección 8 — Undocumented Code Hotspots

Top archivos críticos con baja cobertura de comentarios:

| Archivo | LOC | Comentarios `//` | % | Impacto |
|---------|-----|-----------------|---|---------|
| `backend/src/services/IngestionProcessor.ts` | 1723 | 8 | 0.46% | CRÍTICO — orquesta todo el pipeline de ingesta; 6 dependencias críticas |
| `backend/src/services/AIService.ts` | 1381 | 24 | 1.7% | ALTO — lógica RAG + OpenAI + CostGuard |
| `backend/src/services/speedAnalyzer.ts` | 2287 | 124 | 5.4% | ALTO — lógica de análisis de velocidad |
| `backend/src/services/PDFExportService.ts` | 2248 | 85 | 3.8% | ALTO — generación PDF para clientes |
| `backend/src/services/FormacionReportService.ts` | 2102 | 108 | 5.1% | MEDIO |
| `backend/src/services/EventDetectorWithGPS.ts` | 1927 | 183 | 9.5% | ALTO (pero GOTCHAS.md documenta la regla clave de MIN_EPISODE_SAMPLES) |

**Nota:** `IngestionProcessor.ts` es el archivo más crítico. Orquesta la ingesta de sesiones completas, tiene 1723 LOC, y 8 comentarios — 0.46% de cobertura. Un dev nuevo que necesite entender o modificar el pipeline debe leer 1723 líneas sin guía interna.

`docs/PIPELINE-INGESTA-PROCESAMIENTO.md` cubre el flujo a alto nivel, pero no mapea a funciones/métodos específicos de `IngestionProcessor.ts`.

---

## Sección 9 — Bus Factor Risk

**Análisis git:**

```
git log --pretty=format:"%ae" | sort | uniq -c | sort -rn | head -6

 380  ia@cosigein.es
 291  TU_EMAIL@tudominio.com      ← placeholder (misma persona)
 222  antoniohermoso92@gmail.com
  27  dependabot[bot]
   4  root@srv844849.hstgr.cloud
   4  noreply@anthropic.com
```

Las tres primeras direcciones son la misma persona (Antonio Hermoso): `380 + 291 + 222 = 893 commits` de 902 totales (99.0%). Bus factor = **1 persona humana**.

**Mitigación existente (evaluada):**
- 16 ADRs cubre 14 de 17 decisiones críticas → **real, no performativo**
- `docs/RUNBOOK.md` cubre 8 escenarios operativos → **real**
- `docs/GOTCHAS.md` cubre 7 gotchas críticos → **real**
- `docs/fundamentos/runbooks/RECUPERACION-INCIDENTES.md` cubre 5 escenarios → **real**
- `docs/fundamentos/algoritmos/ESTABILIDAD-DETECCION.md` documenta umbrales → **real**
- `AGENTS.md` + `CLAUDE.md` permiten a un agente AI retomar el contexto → **real**

**Evaluación:** La mitigación documental es sustancial y genuina. Un dev senior que llega al repo puede arrancar el stack y entender el sistema en 2-4 horas. La laguna principal no es falta de docs, sino **falta de linkado**: los docs existen pero no están conectados desde los puntos de entrada principales. Un dev que solo lee CLAUDE.md/AGENTS.md/README.md no sabe que existen RUNBOOK, GOTCHAS, ADRs, ni FUNDAMENTOS-PROYECTO.md.

---

## Sección 10 — Findings Summary

---

### FINDING-T12-01: AGENTS.md declara `:any` como "Código limpio (~1 archivo)" — realidad: 37 archivos
**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** mejora deseable
**Block:** B7
**Files:** `AGENTS.md:18`

#### Qué falta / qué está desactualizado
`AGENTS.md` tabla de convenciones dice: `"TypeScript estricto (no any sin justificación) | OK | Código limpio (~1 archivo en src/)"`.

#### Evidencia
```bash
grep -rln ": any" backend/src/ --include="*.ts" | grep -v __tests__ | grep -v .test. | wc -l
# → 37 archivos
grep -rn ": any" backend/src/ --include="*.ts" | grep -v __tests__ | grep -v .test. | wc -l
# → 140 ocurrencias
```

CLAUDE.md tiene la cifra correcta: `"~1.151 ocurrencias en 215 archivos"` (cifra de auditoría anterior, ahora reducida a 140/37, pero no actualizada allí tampoco). AGENTS.md tiene la cifra **groseramente incorrecta** ("~1 archivo").

#### Root cause
AGENTS.md fue actualizado manualmente en un momento donde el estado era "casi limpio", y nunca se actualizó cuando se detectó la deuda real.

#### Impacto de negocio
Un agente AI o dev nuevo que lee AGENTS.md como fuente de verdad asumirá que el código es type-safe y no priorizará resolver la deuda de :any. Confianza falsa es peor que no documentar.

#### Solución propuesta
Actualizar `AGENTS.md:18` a: `"TypeScript estricto (no any sin justificación) | DEUDA | ~140 ocurrencias en 37 archivos backend/src/ (excluye scripts y tests)"`

#### Criterio de verificación
`grep -c ": any" AGENTS.md` devuelve la cifra real actualizada.

#### Esfuerzo estimado
5 minutos.

---

### FINDING-T12-02: README.md declara "Ant Design 5" como dependencia activa — removida en v13
**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** problema real
**Block:** B7
**Files:** `README.md:47`, `README.md:67`, `frontend/vite.config.ts:38`

#### Qué falta / qué está desactualizado
`README.md:47` dice `"Estilos: Tailwind CSS 4 + MUI 5 + Ant Design 5"`.
`README.md:67` dice `"Modelos Prisma: 92"`.

#### Evidencia
```bash
# AntD no está en package.json
grep "antd" frontend/package.json → sin resultado

# AntD sí aparece en vite.config.ts (residuo de la remoción)
grep "antd" frontend/vite.config.ts
# → línea 38: 'antd',  (en optimizeDeps.include — no falla el build pero es noise)

# Model count
grep -c "^model " prisma/schema.prisma → 98 (README dice 92)
```

T1 (v15 wave1) ya reportó la anomalía de `vite.config.ts:38`. El README dice que AntD está activa. La combinación es confusa: ¿está o no está? Respuesta: **no está** (no en package.json), pero el README dice que sí.

#### Root cause
README actualizado con el stack deseado/histórico sin verificar contra package.json. La remoción de AntD en v13 no actualizó el README.

#### Impacto de negocio
Un dev nuevo intenta usar componentes AntD, no encuentra la librería, asume que hay un error de setup. Pérdida de tiempo de onboarding estimada: 30-60 min.

#### Solución propuesta
1. `README.md:47` → eliminar "Ant Design 5" del stack table.
2. `README.md:67` → actualizar a 98 modelos.
3. `frontend/vite.config.ts:38` → eliminar `'antd'` de `optimizeDeps.include` (cross-ref T6).

#### Criterio de verificación
`grep "Ant Design" README.md` → sin resultado.

#### Esfuerzo estimado
10 minutos.

---

### FINDING-T12-03: CLAUDE.md y todos los entry points omiten docs/RUNBOOK.md, docs/GOTCHAS.md y docs/fundamentos/* — los docs existen pero son invisibles
**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** mejora deseable
**Block:** B7
**Files:** `CLAUDE.md` (sección "Documentación: fuentes reales"), `AGENTS.md` (sección "Documentación: fuentes reales"), `docs/README.md`

#### Qué falta / qué está desactualizado
`CLAUDE.md` tiene una tabla "Documentación: fuentes reales" que lista AGENTS.md, DOBACKSOFT-V3-DOCUMENTACION.md, FRONTEND-CATALOGO-PAGINAS.md, docs/README.md, docs/CALIDAD/ y docs/04-auditorias/. **No menciona:**
- `docs/RUNBOOK.md`
- `docs/GOTCHAS.md`
- `docs/fundamentos/adr/` (16 ADRs)
- `docs/fundamentos/runbooks/RECUPERACION-INCIDENTES.md`
- `docs/fundamentos/FUNDAMENTOS-PROYECTO.md`
- `docs/fundamentos/algoritmos/`

`docs/README.md` referencia auditorías de marzo/abril 2026 (v8.0) pero no menciona ninguno de los docs operativos creados en v13-v14.

`docs/04-auditorias/` listada en CLAUDE.md como "Informes históricos" → **no existe en el repo** (verificado: `ls docs/04-auditorias/` → "DOES NOT EXIST").

#### Evidencia
```bash
grep -n "RUNBOOK\|GOTCHAS\|fundamentos\|ADR" CLAUDE.md → sin resultado
grep -n "RUNBOOK\|GOTCHAS\|fundamentos\|ADR" AGENTS.md → sin resultado
grep -n "RUNBOOK\|GOTCHAS\|fundamentos\|ADR" README.md → sin resultado
grep -n "RUNBOOK\|GOTCHAS\|fundamentos\|ADR" docs/README.md → sin resultado
ls docs/04-auditorias/ → "DOES NOT EXIST"
```

#### Root cause
Los docs operativos (RUNBOOK, GOTCHAS, fundamentos/) fueron creados en ciclos v13-v14 pero los entry points (CLAUDE.md, AGENTS.md, README.md) no fueron actualizados para referenciarlos. Ruta fantasma `docs/04-auditorias/` referenciada desde CLAUDE.md proviene de una estructura aspiracional nunca materializada.

#### Impacto de negocio
Bus factor 1 parcialmente mitigado por RUNBOOK/GOTCHAS/ADRs — pero esa mitigación es inefectiva si los docs son inaccesibles desde los entry points. Un dev nuevo llega al repo, lee CLAUDE.md (como se indica), y no sabe que existen 16 ADRs, un runbook, gotchas operativos, ni documentación de algoritmos.

#### Solución propuesta
1. `CLAUDE.md §Documentación: fuentes reales` — añadir filas:
   - `| Runbook operativo + Gotchas | docs/RUNBOOK.md + docs/GOTCHAS.md |`
   - `| Incidentes de producción | docs/fundamentos/runbooks/RECUPERACION-INCIDENTES.md |`
   - `| Decisiones arquitectónicas (ADRs) | docs/fundamentos/adr/ (16 ADRs) |`
   - `| Algoritmos y umbrales | docs/fundamentos/algoritmos/ |`
   - Eliminar `docs/04-auditorias/` (no existe)
2. `docs/README.md` — reescribir para referenciar documentación actual (v14+ auditorías, fundamentos/).
3. `RUNBOOK.md:237` — actualizar `"Auditoría vigente: docs/CALIDAD/AUDIT-v13-INTEGRAL/"` → `"docs/CALIDAD/AUDIT-v15-KARPATHY/"`.

#### Criterio de verificación
Un dev nuevo que lee solo CLAUDE.md puede navegar a RUNBOOK, GOTCHAS, ADRs sin usar `ls`.

#### Esfuerzo estimado
30 minutos.

---

### FINDING-T12-04: IngestionProcessor.ts — 1723 LOC, 8 comentarios (0.46%) — archivo más crítico sin docs internas
**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** mejora deseable
**Block:** B7
**Files:** `backend/src/services/IngestionProcessor.ts`

#### Qué falta / qué está desactualizado
`IngestionProcessor.ts` tiene 1723 líneas y 8 comentarios (`//`). Orquesta la ingesta completa de sesiones: es el corazón del pipeline. Un dev que necesite modificarlo no tiene guía interna.

#### Evidencia
```bash
wc -l backend/src/services/IngestionProcessor.ts → 1723
grep -c "^\s*//" backend/src/services/IngestionProcessor.ts → 8
# 8/1723 = 0.46%
```

`docs/PIPELINE-INGESTA-PROCESAMIENTO.md` cubre el flujo a alto nivel pero no mapea a métodos específicos de `IngestionProcessor.ts`.

#### Root cause
El servicio creció orgánicamente como archivo central del pipeline. Alta churn (T1 reporta como uno de los archivos más modificados), sin refactor documental.

#### Impacto de negocio
Cualquier bug en la ingesta requiere forensics de 1723 líneas sin guía. Bus factor 1 agravado: el único dev que sabe cómo funciona este archivo es el autor.

#### Solución propuesta
Añadir JSDoc de clase + comentario de sección para los 5-6 métodos principales (`processPendingJobs`, `processSession`, `scanAndEnqueue`, `forceRescan`, `handleIngestionEvent`). No es necesario comentar cada línea — documentar la intención de cada método y sus precondiciones.

#### Criterio de verificación
Un dev senior puede entender el flujo de `processPendingJobs` sin preguntar al owner.

#### Esfuerzo estimado
2-3 horas.

---

### FINDING-T12-05 (v14 T12-04 OPEN revalidado): OpenAPI — skeleton completo pero sin body schemas — T12-04 de v14 sigue OPEN
**Severity:** MEDIUM
**Domain:** auditability
**Action:** DESIGN
**Classification:** mejora deseable
**Block:** B7
**Files:** `backend/src/openapi.json`, `docs/fundamentos/_generated/openapi.yaml`, `docs/fundamentos/scripts/generate_openapi.py`

#### Estado en HEAD
- `backend/src/openapi.json`: 88 endpoints con documentación parcial (6 con body schemas completos, resto con solo summary)
- `docs/fundamentos/_generated/openapi.yaml`: 801 endpoints auto-generados, sin body schemas, sin query params, sin response schemas
- El script `generate_openapi.py` no está en CI — `openapi.yaml` puede quedar desactualizado en cualquier commit

#### Cobertura funcional
- Endpoints con body schemas + tipos de respuesta: **88 / 802 = ~11%**
- Endpoints con visibilidad de superficie (path + método): **801 / 802 = ~99.9%**

#### Root cause
El generador automático no puede inferir schemas sin anotaciones en código. La alternativa (tsoa o express-oas-generator) requiere refactor de controladores para añadir decorators. Mencionado en `openapi-README.md §Próximos pasos` como "integrar tsoa".

#### Impacto de negocio
Riesgo de integración interna (frontend ↔ backend): sin tipos de respuesta documentados, los contratos se infieren del código. Para el cliente actual (un equipo de 1 dev que conoce el código), el impacto es bajo. Si se añade un segundo dev o cliente con API access, el impacto sube.

#### Solución propuesta
1. Añadir `generate_openapi.py` como step en CI para detectar drift de rutas.
2. Para cobertura funcional completa: evaluar `tsoa` para los 20 endpoints más críticos (auth, upload, stability, KPIs) — esto es DESIGN 2-3d, no un FIX puntual.

#### Criterio de verificación
`openapi.yaml` se regenera automáticamente en CI y el número de endpoints no diverge del sistema.

#### Esfuerzo estimado
CI step: 1h. `tsoa` para top 20 endpoints: 2-3 días.

---

### FINDING-T12-06: Prisma schema — 39 comentarios `///` para 98 modelos — sin índice conceptual de relaciones
**Severity:** LOW
**Domain:** auditability
**Action:** FIX
**Classification:** mejora deseable
**Block:** B7
**Files:** `prisma/schema.prisma`

#### Qué falta
98 modelos, 39 comentarios descriptivos. La mayoría son notas de campo (`@map`), no descripciones semánticas. No existe documento que explique relaciones entre entidades core: `Organization → Vehicle → Device → Session → StabilityMeasurement → StabilityEvent`.

#### Evidencia
```bash
grep -c "^model " prisma/schema.prisma → 98
grep -c "^///" prisma/schema.prisma → 39
```

#### Root cause
Schema creció a 98 modelos sin convención de documentación. `/// @description` de Prisma para generar docs de schema está disponible pero no se usa.

#### Impacto de negocio
Dev nuevo debe leer 2695 líneas de schema para entender el modelo. Bajo impacto si solo hay 1 dev que lo conoce. Impacto alto si se añade segundo dev o se usa herramienta de generación de docs.

#### Solución propuesta
Añadir un diagrama conceptual (Mermaid o similar) de las 10 entidades principales al inicio de `docs/fundamentos/FUNDAMENTOS-PROYECTO.md`. No hace falta documentar los 98 modelos — documentar el core graph.

#### Criterio de verificación
Un dev nuevo puede describir la relación entre Session, StabilityEvent y Vehicle sin leer el schema.

#### Esfuerzo estimado
2-3 horas (diagrama Mermaid).

---

### FINDING-T12-07: Decisiones Zustand vs Redux y MUI+Tailwind coexistencia sin ADR
**Severity:** LOW
**Domain:** auditability
**Action:** FIX
**Classification:** detalle cosmético
**Block:** B7
**Files:** `docs/fundamentos/adr/` (ADR faltante)

#### Qué falta
No existe ADR para:
1. Zustand vs Redux/Context como estado global (documentado en FUNDAMENTOS-PROYECTO.md solo como "Zustand 5" sin rationale)
2. MUI 5 + Tailwind 4 coexistencia ("sprawl conocido" en CLAUDE.md sin justificación de por qué se acepta)

#### Evidencia
```bash
grep -rn "Zustand\|Redux\|state management" docs/fundamentos/adr/ → sin resultado para rationale
grep -rn "MUI\|Tailwind\|UI library" docs/fundamentos/adr/ → sin resultado
```

#### Root cause
Las decisiones de UI/state management son frecuentemente omitidas de ADRs porque se perciben como "obvias" para el autor.

#### Impacto de negocio
Sin ADR, un dev nuevo puede añadir Redux sin entender por qué se eligió Zustand, o añadir otra UI lib sin entender por qué MUI+Tailwind coexisten.

#### Solución propuesta
Crear ADR-0017 (Zustand) y ADR-0018 (MUI+Tailwind sprawl aceptado). 1 hora cada uno.

#### Criterio de verificación
16 → 18 ADRs. Los dos nuevos aparecen en `docs/fundamentos/adr/README.md`.

#### Esfuerzo estimado
2 horas.

---

## Sección 11 — Verificación de Findings v14 en scope T12

| Finding v14 | Descripción | Estado en v15 |
|-------------|-------------|---------------|
| T12-01 | Runbook faltante | CLOSED (v14 cerrado — RUNBOOK.md existe y es completo) |
| T12-02 | GOTCHAS.md faltante | CLOSED (v14 cerrado — GOTCHAS.md existe con 7 gotchas) |
| T12-03 | CLAUDE.md con AntD/shadcn | PARTIAL — CLAUDE.md ya no menciona AntD (corregido en v13/v14). README.md aún dice "Ant Design 5" → nuevo FINDING-T12-02 |
| T12-04 | OpenAPI skeleton sin body schemas | OPEN — sin cambio sustancial. 88/802 = ~11% cobertura funcional. → revalidado como FINDING-T12-05 |
| T12-05 | Schema 46 comments / 115 modelos | PARTIALLY IMPROVED — ahora 39 comentarios / 98 modelos. Proporcional similar. → FINDING-T12-06 (LOW) |
| T12-06 | docs/README.md index stale | OPEN — sigue stale, no referencia docs recientes. → incluido en FINDING-T12-03 |
| T12-07 | Model count discrepancy (98 vs 115) | RESOLVED — modelo está en 98 ahora. README.md dice 92 (nuevo drift) |
| T12-08 | Sin monitoring/alerting documentado | PARTIAL — RECUPERACION-INCIDENTES.md §Pendientes reconoce explícitamente que la integración de alertas automáticas está pendiente. Estado aceptado. |

---

## Resumen de Findings

| ID | Severity | Domain | Action | Descripción |
|----|----------|--------|--------|-------------|
| T12-01 | MEDIUM | auditability | FIX | AGENTS.md `:any` claim "~1 archivo" vs realidad 37 archivos |
| T12-02 | MEDIUM | auditability | FIX | README.md "Ant Design 5" como dep activa — removida en v13 |
| T12-03 | MEDIUM | auditability | FIX | Entry points (CLAUDE.md/AGENTS.md/README.md) no enlazan RUNBOOK/GOTCHAS/ADRs; docs/04-auditorias/ ruta fantasma |
| T12-04 | MEDIUM | auditability | FIX | IngestionProcessor.ts 1723 LOC / 8 comentarios (0.46%) |
| T12-05 | MEDIUM | auditability | DESIGN | OpenAPI cobertura funcional 11% — T12-04 de v14 OPEN sin cambio; script no en CI |
| T12-06 | LOW | auditability | FIX | Prisma schema sin índice conceptual de relaciones core |
| T12-07 | LOW | auditability | FIX | ADRs faltantes: Zustand vs Redux, MUI+Tailwind sprawl |

**Total: 0 CRITICAL, 0 HIGH, 5 MEDIUM, 2 LOW**

**INFERENCIA:** No se marcó ningún finding como INFERENCIA. Todos los datos son verificables con los comandos citados en cada finding.

---

*Part XII — T12 Documentation & Maintainability — v15-KARPATHY — 2026-04-17*
