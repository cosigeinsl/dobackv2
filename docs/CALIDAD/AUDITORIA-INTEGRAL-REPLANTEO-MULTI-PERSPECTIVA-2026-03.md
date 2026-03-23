# Auditoría integral + replanteo desde cero — multi-perspectiva (marzo 2026)

**Tipo:** auditoría transversal (no solo código: producto, datos, seguridad, operación, QA, docs, dependencias, IA/privacidad).  
**Metodología:** skill instalada **`yonatangross/orchestkit@audit-full`** (`.agents/skills/audit-full/`) + **10 exploraciones en paralelo** (agentes especializados por dominio), síntesis humana en este documento.

**Alcance del repo:** DobackSoft V3 — backend Express, frontend React/Vite, Prisma/PostGIS, Docker, formación (training), ingesta masiva.

---

## 1. Resumen ejecutivo (lo que más duele)

| # | Hallazgo | Perspectiva | Severidad |
|---|----------|-------------|-----------|
| 1 | **CI enmascara fallos** (`|| echo`, `continue-on-error` en lint front) | QA | **Crítica** |
| 2 | **LFI por query `path`** en descarga/lectura de ficheros (`fileSearchController`) | Seguridad | **Crítica** |
| 3 | **`DELETE FROM stability_events` sin WHERE** (efecto global multi-tenant) | Datos / tenant | **Crítica** |
| 4 | **Sin rate limit global** en `/api` (solo auth); `security.ts` no aplicado en `server.ts` que arranca | Backend / seguridad | **Alta** |
| 5 | **Observabilidad:** métricas mock + detalle de log ficticio; **delete-all sessions** expuesto | Operación / producto | **Alta** |
| 6 | **Fallback `SYSTEM_ORG_ID`** en upload si falta org | Multi-tenant | **Alta** |
| 7 | **Documentación vs código:** Redux documentado; estado real **Zustand + Query + Context** | DX / agentes | **Alta** (desinformación) |
| 8 | **Migraciones Prisma** renombradas/sustituidas → riesgo drift entre entornos | Datos | **Alta** |
| 9 | **Triple UI** (MUI + Ant + Tailwind) + doble mapa (TomTom + Leaflet) + mucho `any` | Frontend / mantenimiento | **Media-Alta** |
| 10 | **CSRF desactivado por defecto**; JWT en `localStorage` (XSS) | Seguridad | **Media** |

Lo anterior **no invalida** el producto comercial: define **dónde invertir** para que una “auditoría integral” tenga sentido frente a un greenfield teórico.

---

## 2. Perspectivas (síntesis por eje)

### 2.1 Backend / API / multi-tenant

- Entrada real: **`config/server.ts`** (no confundir con `app.ts` divergente).
- **`requireOrg` + `req.orgId`:** en general bien; excepciones: geocercas, rutas montadas sin cadena uniforme, fallbacks de org.
- **Superficie:** `/health`, auth, CSRF token, posible `test-simple` en auth, Swagger condicionado.
- **Greenfield:** una sola app, rate limit global, nunca operar sin org válida, router por dominio con tests de “no mount sin auth”.

### 2.2 Frontend / UX / stack

- **React 18 + Vite 6 + Tailwind 4**; **React Query**; **Zustand** en stores puntuales; **sin Redux activo** en código.
- Riesgos: bundle, tres sistemas de componentes, URLs TomTom repetidas fuera de `api.ts`.
- **Greenfield:** una estrategia UI; mapas: una fuente de verdad de URLs; tipar caminos críticos.

### 2.3 Datos / Prisma / SQL

- Tenant vía `Organization`; mucho volumen cuelga de **`Session`** (sin `organizationId` en tablas hijas) → consultas deben siempre enlazar sesión+org.
- **Raw unsafe** en varios servicios → revisión y parametrización.
- **Greenfield:** RLS o `organizationId` denormalizado en tablas masivas; cero SQL destructivo global.

### 2.4 Infra / Docker / operación

- Dos mundos: **host + `./iniciar.sh`** vs **compose completo** (Postgres 5433, Valhalla lento, Redis).
- Riesgos: imágenes `:latest`, secretos en ejemplos/CI, Postgres/Redis expuestos en host.
- **Greenfield:** tags semver, secretos externos, PostGIS en CI donde el schema lo exija.

### 2.5 Testing / QA

- **Backend:** muchos tests Jest; **sin umbrales** de cobertura en críticos.
- **Frontend:** `npm test` no es suite UI; **E2E fuera de CI**.
- **Greenfield:** el rojo debe romper el pipeline; smoke E2E o mínimo `build:check` en gate.

### 2.6 Seguridad (aplicación)

- **P0:** anclar lecturas de fichero a prefijo bajo uploads/storage; no `path` arbitrario.
- **P0:** CSRF en prod + secretos fuertes sin fallback débil en rutas calientes.
- Subidas legacy: sanitizar nombres (`../`).

### 2.7 Pipeline negocio (subida → sesión)

- Núcleo: **`UnifiedFileProcessorV2`** + `organizationId`; ingesta carpeta vía **jobs Prisma + cron**, no BullMQ.
- BullMQ: **reportes**, no ingesta core.
- **Training:** frontera explícita (JWT/formación vs panel comercial).
- **Greenfield:** un solo happy path HTTP; cola durable con idempotencia para post-procesos pesados.

### 2.8 Documentación / SSOT

- Corregir **Redux → Zustand + React Query** en `CLAUDE.md` y `frontend/AGENTS.md`.
- Unificar convención **auditorías:** `docs/CALIDAD/` vs `docs/04-auditorias/`.
- **Greenfield:** `AGENTS.md` = reglas; `docs/00-GENERAL/` = stack vivo; `CLAUDE.md` = índice corto.

### 2.9 IA / observabilidad / privacidad

- Parte de IA es **mock**; OpenAI preparado con herramientas costosas — acotar antes de exponer.
- Observabilidad mezcla datos reales y **fixtures** → riesgo de decisiones basadas en métricas falsas.
- GPS/CAN = datos personales sensibles; cualquier envío a terceros (OpenAI) implica DPA y minimización.

### 2.10 Dependencias / licencias

- **Puppeteer en frontend:** probable bulto innecesario; alinear con Playwright.
- **Redis + ioredis** en backend: consolidar cliente.
- Revisar **`xlsx`** vs **ExcelJS** por licencia comercial/GPL según paquete exacto.

---

## 3. Replanteo “desde cero” (visión, no roadmap de sprint)

Si se rediseñara el sistema **hoy** manteniendo el mismo negocio:

1. **Un servicio API** con middleware único: auth, org, rate limit, auditoría.
2. **Ingesta:** cola + workers con idempotencia; transacciones donde sesión + artefactos críticos deben ir juntos.
3. **Datos:** tenant en fila o RLS; prohibido borrado/UPDATE global sin filtro org.
4. **Front:** un design system; mapas con contrato claro (proveedor por pantalla); BFF o cookies httpOnly si se prioriza XSS.
5. **CI:** fallar en rojo; E2E mínimo en trunk o nightly obligatorio.
6. **Observabilidad:** solo métricas reales o etiquetadas como “demo”; operaciones destructivas con doble confirmación y rol.

Eso **no obliga** a reescribir: es el **norte** para priorizar deuda.

---

## 4. Priorización cruzada sugerida (90 días tipo)

| Fase | Acciones |
|------|----------|
| **Semanas 1–2** | Cerrar LFI; acotar o eliminar DELETE global de `stability_events`; endurecer CI (quitar máscaras en tests/build críticos). |
| **Semanas 3–4** | Rate limit global; revisar `SYSTEM_ORG_ID` y endpoints geocerca; alinear docs Redux/Zustand. |
| **Mes 2** | CSRF prod; sanitizar upload legacy; observabilidad: quitar mock de métricas o aislar “demo”. |
| **Mes 3** | Política migraciones; reducir `RawUnsafe`; plan UI/charts; Redis unificado; auditoría `xlsx`. |

---

## 5. Trazabilidad (agentes / skill)

- **Skill:** `npx skills add yonatangross/orchestkit@audit-full` → `.agents/skills/audit-full/`.
- **Exploraciones paralelas (10):** backend API tenant; frontend stack; Prisma/SQL; Docker/CI; testing CI; seguridad LFI/JWT/CSRF; pipeline ingesta; docs SSOT; IA/observabilidad/GDPR; dependencias/licencias.

---

## 6. Relación con auditorías previas

Complementa y **prioriza** hallazgos ya conocidos (p. ej. `AUDITORIA-EXTERNA-CODIGO-2026-03.md`, deuda `console.log`/`any`) con **vectores nuevos** (LFI, DELETE global, CI rojo/verde falso). No sustituye el DoD del proyecto: lo **refuerza** con criterio de auditoría integral.

---

*Documento de síntesis; los agentes no modificaron código. Validar rutas citadas antes de parches en producción.*
