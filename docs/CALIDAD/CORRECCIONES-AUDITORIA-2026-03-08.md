# Correcciones aplicadas — Auditoría 2026-03-08

**Fecha:** 2026-03-08  
**Contexto:** Ciclo documentar → verificar → corregir → probar según problemas conocidos en PROMPT_AGENTE_CURSOR.md

---

## 1. Verificación realizada

Se verificó el estado de los problemas documentados en auditorías recientes:

| Problema | Estado verificado | Acción |
|----------|-------------------|--------|
| Rutas sin requireOrg | telemetry, telemetry-v2, sessionsUpload **ya tenían** requireOrg | — |
| mapRoutes POST /static-route | Solo `authenticate`, faltaba `requireOrg` | **Corregido** |
| Endpoint mock con organizationId en query | Ya deshabilitado (comentado desde 2026-01-05) | — |
| console.log en scripts | 20+ scripts con console.log | **Migrado** (sesión 3) |
| Tests backend | Fallos preexistentes (Prisma, modelo evento) | No corregido en esta sesión |

---

## 2. Corrección aplicada

### mapRoutes — POST /static-route

**Archivo:** `backend/src/routes/mapRoutes.ts`

**Problema:** La ruta `POST /api/map/static-route` usaba solo `authenticate` sin `requireOrg`, lo que podría permitir a un MANAGER acceder a datos de otra organización si el handler no filtraba correctamente.

**Corrección:**
```diff
- router.post('/static-route', authenticate, async (req, res) => {
+ router.post('/static-route', authenticate, requireOrg, async (req, res) => {
```

**Resultado:** La ruta ahora asigna `req.orgId` correctamente vía `requireOrg`, garantizando aislamiento multi-tenant.

---

## 3. Build y compilación

| Ámbito | Resultado |
|-------|-----------|
| Backend `npm run build` | ✅ OK (tsc sin errores) |
| Frontend `npm run build` | ✅ OK (vite build completado) |
| Tests backend | ⚠️ Fallos preexistentes (Prisma, modelo evento, timeouts) |

---

## 4. Correcciones adicionales (sesión 2 — 2026-03-08)

### 4.1 console.log → logger en backend/src/scripts

**Archivos corregidos:**
- `autoImport.ts` — Todos los console.log/error sustituidos por logger
- `verificar-rotativo-en-clave3.ts`
- `test-geoprocessing.ts`
- `crear-eventos-prueba-geocercas.ts`
- `testMove.ts`
- `createTestData.ts`
- `verificacion-critica-gps-rotativo.ts`

### 4.2 Tests backend

- **config/database.ts:** Añadido re-export de `prisma` desde `lib/prisma` para que los tests que importan desde `config/database` obtengan el cliente real.
- **auth.ts (helpers):** Corregido `organizationId: 1` → uso de org existente o null; añadido `updatedAt`.
- **setupAfterEnv.ts:** Tabla `Evento` → `GestorDeEvento`; añadido try/catch en truncate.

**Pendiente:** El test `eventos.test.ts` usa `prisma.evento` (modelo inexistente); el modelo correcto es `GestorDeEvento` con estructura distinta. Requiere refactor del test.

---

## 5. Refactor TrainingFireRescueSimulatorPage (2026-03-08)

**Problema:** Componente >300 líneas (960 líneas).

**Solución:** Extracción modular en `frontend/src/pages/training/fireSimulator/`:
- `constants.ts` — Tipos, VEHICLES, UPGRADES, OBSTACLES, HAZARDS, TARGET_ZONE
- `utils.ts` — clamp, formatCurrency, createInitialState, rectanglesOverlap, evaluateMission, loadProgress, saveProgress
- `useFireSimulator.ts` — Hook con lógica de simulación, estado y handlers
- `components/MetricRow.tsx`, `RoadOverlay.tsx` — Subcomponentes reutilizables

**Resultado:** Página principal reducida a ~250 líneas; lógica y datos en módulos separados.

---

## 6. console.log → logger en scripts/ raíz (2026-03-08)

**Contexto:** Proyecto usa `logger` en lugar de `console.log`. Scripts en raíz no tenían acceso a logger.

**Solución:**
- Creado `scripts/utils/logger.js` — logger mínimo (info/error/warn) para scripts Node.
- Sustituido `console.log` por `logger.info` en scripts prioritarios:
  - `scripts/`: test-kpi-endpoint.js, diagnose-kpi-zeros.js, verify-ingestion-system.js, verificar_datos_directo.ts, check-events-geog.ts, test_sif_calculation.ts, check_frontal_potential.ts, check-si-values.ts, test-postgis-query.ts, verify_sif_implementation.ts, check-manager-org.ts, check-sessions-data.js, check-database-tables.js, verify-original-system.js, check-users.js, test-database-queries.js, fix-user-roles.js, add_sif_column.ts, populate-geog.ts, fix-user-roles-sql.js, fix-roles-direct.js, fix-stability-events-table.js, check_frontal_events.ts, get_org_and_regenerate.ts, verificar_bbdd_comparar.ts, regenerate_events_all.ts, regenerate_events_simple.ts, regenerate_events_via_api.ts, regenerate_events_with_frontal_detection.ts, verificar_bases_datos.ts, populate-geog-backfill.ts, monitor_event_regeneration.ts, recalculate_sif_for_existing_measurements.ts, recalculate_sif_fast_ts.ts, migrate_turn_direction.ts, verificacion_completa_sistema.ts, diagnostico_estado_regeneracion.ts, analyze_turn_direction.ts, verify_turn_direction_units.ts, diagnose_regeneration_issue.ts, test-hotspots-data.ts, check-training-env.ts, comparar-bbdd-exhaustivo.ts
  - `scripts/` (raíz): comparar-bbdd-exhaustivo.ts, diagnostico_estado_regeneracion.ts, analyze_turn_direction.ts, verify_turn_direction_units.ts, test-kpi-with-auth.js
  - `scripts/analisis/`: check-sessions.js, analisis-completo-archivos.js, comparar-analisis-real.js, auditar-cobertura-rotativo.ts, auditar-huecos-gps.ts, analizar-log-completo.ts, check-geocercas-valid.js, auditar-clave3.ts, resumen-rotativo.ts, analizar-sesiones-faltantes.js, analizar-rotativo-distribucion.ts, analizar-sin-clasificar.ts, analizar-rotativo-real.js, analizar-correlacion-rotativo-gps.js, consultar-bd-sql.js, analizar-rechazos-detallado.js, comparacion-final.js, comparar-con-mismo-filtro.js, comparar-sesiones-validas.js, analizar-sesion-especifica.js, analizar-sesion-detallada.js, analizar-todos-rotativos.js, analizar-detalle-eventos.ts, analizar-logs-final.ts, analizar-logs-simple.ts, resumen-bbdd.ts, analizarClave2Faltante.ts, analizarGPSInvalidas.ts, detectar-parques-bomberos.js, analizar-logs-estadisticas.ts, resumen-archivos-base.ts, recalcular-claves.ts, limpiar-cache-violations.ts, depurar-subida-completa.ts, investigar-eventos-graves-faltantes.ts, analisis-profundo-doback028-octubre.ts, auditar-exhaustivo-desde-cero.ts, analisis-flujo-completo-dashboard.ts, verificar-integridad-eventos.ts, probar-consultas-geocercas.ts, investigar-problemas-subida.ts, validar-filtrado-si-050.ts, mejorar-subcategorizacion-eventos.ts, buscar-eventos-velocidad-07-12-25.ts, buscar-eventos-velocidad-vehiculo-especifico.ts, revisar-eventos-bbdd-completo.ts, analizar-log-completo-v2.ts, verificar-consistencia-dashboard.ts, verificar-eventos-bbdd.ts, validar-datos-eventos-v2.ts, limpiar-eventos-si-mayor-050.ts, revisar-geocercas-bbdd.ts, revisar-manual-sin-clasificar.ts, auditoria-completa-sistema.js, auditoria-completa-sistema.ts, diagnostico-tiempos-directo.js, verify-parsers-complete.js, verify-scale-fix.js, verify-kpi-calculations.js, verify-db-structure.js, verify-geocercas.js, verify-column-definitions.js, verificar-eventos-fecha.ts, verificar-clave-2.js, verificar-vehiculo-especifico.js, verificar-dia-8.js, verificar-panel-control.js, ver-geocerca-raw.js, analyze-gps-delays.js, analyze-all-file-types.js, analyze-estabilidad-file.js, analyze-real-column-values.js, procesar-archivos-cmadrid.js, resumen-bbdd.ts, comparar-con-mismo-filtro.js, comparar-sesiones-validas.js, detectar-operaciones-reales.js, verificar-sesiones-cruzando-medianoche.js, consultar-bd-sql.js, check-sessions.js, deep-physics-analysis.js, deep-analyze-estabilidad.js, analizar-correlacion-rotativo-gps.js, detectar-parques-bomberos.js, analizar-logs-simple.ts, analizar-logs-final.ts
  - `scripts/utils/`: verificar-datos-bd.js, inspect-date-range.js, backfill-session-dates.js, fix-stability-events-coords.js, assign-user-org.js, check-hotspots-data.ts, ejecutar-migracion-episodios.ts, verificar-geocercas.js, verificar-geocercas-coordenadas.js, verificar-estados-rotativo-bd.js, regenerar-eventos-completos.js
  - `scripts/auditoria/`: validacion-endpoints.ts, validacion-datos-reales.ts, auditoria-completa.ts, auditoria-profunda-kpis.ts
  - `scripts/setup/`: create_processing_report_table.js, inicializar-datos-administracion.js, reprocess-parser-v2.js
  - `scripts/migrations/`: migrate-user-roles.ts
  - `scripts/demo/`: automated-demo.js, automated-demo-with-analysis.js
  - `scripts/testing/`: create-admin-user.js, listar-sesiones-esperadas.js, limpiar-bd-sesiones.js, test-endpoints-completo.js, reprocess-segments.js, verificar-vehiculos-bd.js, test-event-generation.js, verificar-sistema-subida.js, test-kpis-completo.js, verificar-sesiones-creadas.js, test-kpis-nuevos.js, test-kpi-endpoint-simple.js, check-taller-data.js, validar-calculo-manual.js, test-sistema-completo.js, test-sistema-completo.ts, test-single-session-segments.js, test-stability-values.js, test-rankings.js, test-events-in-db.js

**Uso en nuevos scripts:**
```js
const logger = require('./utils/logger');  // desde scripts/
logger.info('mensaje');
logger.error('error');
```

---

## 7. Migración console.log → logger (sesión 3 — 2026-03-08)

**Scripts migrados en esta sesión:**
- `scripts/testing/`: testDebugClavesMejoradas.ts, verify-fase1-chatgpt.ts, verify-fase2-postgis.ts, limpiar-bd-sesiones.js, test-rankings.js, test-kpi-endpoint-simple.js, validar-calculo-manual.js, verificar-vehiculos-bd.js, reprocess-segments.js, inspect-dashboard-dom.js
- `scripts/analisis/`: validar-filtrado-si-050.ts, analizarGPSInvalidas.ts, recalcular-claves.ts, investigar-eventos-graves-faltantes.ts, investigar-problemas-subida.ts, auditar-exhaustivo-desde-cero.ts, buscar-eventos-velocidad-07-12-25.ts, verify-kpi-calculations.js, verify-geocercas.js, verify-parsers-complete.js, analizar-detalle-eventos.ts
- `scripts/auditoria/`: auditoria-profunda-kpis.ts
- `scripts/test/`: test-sesion-inestable.ts

**Excluidos por diseño:** setup-browser-login.js, browser-automated-tests.js (scripts de consola del navegador), migrate-operational-keys-browser.js (consola navegador), scripts/historico/, *.ps1, detectar-console-logs.ps1.

### Sesión 5 — Guardrails migrados (2026-03-08)

**Scripts guardrails migrados:**
- `run-guardrails.ts`, `auto-fix-simple.js`, `scan-simple.js`
- `scanners/`: scan-all.ts, scan-component-size.ts, scan-organization-id.ts, scan-console-logs.ts, scan-hardcoded-urls.ts
- `auto-fix/`: fix-console-logs.ts, fix-hardcoded-urls.ts, apply-fixes.ts
- `ci/`: install-hooks.ts, pre-commit.ts

### Sesión 4 — Migración adicional (2026-03-08)

**Scripts migrados:**
- `scripts/`: test-kpi-with-auth.js
- `scripts/auditoria/`: validacion-endpoints.ts
- `scripts/setup/`: create_processing_report_table.js
- `scripts/analisis/`: limpiar-eventos-si-mayor-050.ts, verify-db-structure.js, detectar-violaciones-arquitectura.js, analisis-flujo-completo-dashboard.ts, verificar-eventos-fecha.ts, detectar-operaciones-reales.js, analizarDebugVsArchivos.ts, diagnostico-tiempos-directo.js, auditoria-completa-sistema.js, analyze-estabilidad-file.js, analyze-gps-delays.js, verificar-sesiones-cruzando-medianoche.js
- `scripts/utils/`: check-hotspots-data.ts, verificar-geocercas.js, backfill-session-dates.js, regenerar-eventos-completos.js, verificar-datos-bd.js, verificar-geocercas-coordenadas.js, verificar-estados-rotativo-bd.js, ejecutar-migracion-episodios.ts
- `scripts/testing/`: test-google-maps.js, test-single-session-segments.js, audit-ui-playwright.js, audit-micro-macro-completa.js

---

## 8. Migración backend/ a logger (sesión 6 — 2026-03-08)

**Contexto:** Script de migración masiva había introducido errores (imports rotos, `const const`, rutas incorrectas).

**Correcciones aplicadas:**
- **backend/ (raíz):** Corregido `const const` en verificar-distribucion-vehiculos.js, verificar-distribucion-si.js.
- **backend/scripts/:** Corregidos imports rotos (logger insertado en medio de `import X from 'mod'`):
  - audit-schema-consistency.ts, generateDemoData.ts, test-websocket-client.ts, checkSuperAdmin.ts, run-analyze-stale-tables.ts, validate-post-upload.ts, audit-case-studies-org.ts, createTestOrganization.ts, create-or-update-admin.ts
- **backend/scripts/:** Sustituido `require('./scripts/utils/logger')` → `require('./utils/logger')` en ~45 archivos (ruta correcta desde backend/scripts/).

**Rutas de logger:**
- `backend/` (raíz): `require('./scripts/utils/logger')`
- `backend/scripts/`: `require('./utils/logger')` (usa backend/scripts/utils/logger.js)
- `backend/src/scripts/`: `import { logger } from '../utils/logger'`

---

## 9. Estado final migración console.log → logger (sesión 6)

**Verificado:**
- `const const` corregido en backend (0 ocurrencias restantes).
- Rutas en `backend/scripts/`: todas usan `require('./utils/logger')` (0 rutas incorrectas).
- Scripts en `backend/` (raíz) y `backend/scripts/` migrados.

**Migrados en sesión 7 (prisma + checkUser):**
- `backend/prisma/seed-training.ts`, `seed.ts`, `upload-simulation.ts`, `seed-system-user.ts` — importan `logger` desde `../src/utils/logger`.
- `backend/checkUser.js` — usa `require('./scripts/utils/logger')`.

**Archivos con console.log restantes (excluidos o de bajo impacto):**
- `backend/_fix-broken-migration.js` — script temporal de corrección.
- `backend/src/utils/logger.ts`, `backend/scripts/utils/logger.js` — implementaciones del logger.
- `backend/src/__tests__/**` — tests (console permitido en tests).

---

## 10. Refactor eventos.test.ts (sesión 8 — 2026-03-08)

**Completado:**
- Test adaptado a `prisma.gestorDeEvento` y API real (`/api/eventos` → GestorDeEventoController).
- Respuestas: `{ success, data }` en lugar de array directo.
- Rutas: POST create, GET list, GET :id, PUT :id, DELETE :id, POST :id/evaluar.
- `GestorDeEventoService.crearEvento`: añadido `updatedAt` y uso de `createdById`/`organizationId` directos.
- `GestorDeEventoService.actualizarEvento`: mapeo `nombre`→`name`, `descripcion`→`description`, `vehiculos`→`vehicles`.

**Nota:** Los tests pueden mostrar errores de `setupAfterEnv` (truncate con nombres de tabla/columna) si la BD de test no coincide con el schema actual.

---

## 11. Pendientes documentados

1. **Health check:** Verificar manualmente tras ejecutar `.\iniciar.ps1`:
   ```powershell
   Invoke-RestMethod -Uri "http://localhost:9998/health" -Method Get
   ```
   Respuesta esperada: `{ status: "OK", timestamp: "...", message: "Backend funcionando correctamente" }`.
   *Última verificación (2026-03-08): backend no estaba en ejecución; ejecutar `.\iniciar.ps1` antes.*

---

## 12. Artificial World - estado trazado en esta línea de trabajo

**Alcance conseguido:**
- Creada `apps/artificial-world/` como app separada en `Vite` + `React` + `TypeScript`.
- Implementado `World Reveal` como primera pieza funcional del spin-off.
- Añadido snapshot local del repo con fuentes reales de `docs`, `frontend`, `backend` y `scripts`.
- Incorporados nodos interactivos, contradicciones derivadas, subproyectos y modo `forensic`.
- Añadida evidencia forense con fragmentos contextualizados y razon de relevancia por nodo.

**Estado real:**
- `Artificial World` ya existe como MVP funcional inicial y caso emblematico sobre `DobackSoft`.
- No existe todavia comparacion multi-repo real, memoria viva persistente, coordinacion real de agentes ni despliegue privado.

**Alineacion documental:**
- Actualizado `docs/00-GENERAL/ARTIFICIAL-WORLD-SSOT.md` para reflejar el estado real.
- Actualizado `docs/artificial-world/README.md` para mantener la entrada publica alineada con el SSOT.

### Fase siguiente - Modo Astillero Auditable

**Ampliaciones implementadas sobre la base inicial:**
- Comparacion entre superficies internas del sistema.
- Comparacion contra perfil de referencia controlado y versionable.
- Comparacion contra repositorios publicos reales fijados en snapshot.
- Soporte para multiples referencias seleccionables en la UI.
- Memoria persistente local inicial en navegador para guardar sesiones comparativas y restaurar contexto.

**Formalizacion del modo de trabajo:**
- Creado `docs/artificial-world/MODO_ASTILLERO_AUDITABLE.md` como definicion operativa del modo.

**Verificacion:**
- `apps/artificial-world`: `npm run build` ✅
- `apps/artificial-world`: `npm run lint` ✅

---

## 13. Referencias

- `docs/00-INICIO/PROMPT_AGENTE_CURSOR.md` — Problemas conocidos
- `docs/00-GENERAL/PROYECTO-REVISION-100.md` — Mapa de rutas
- `AGENTS.md` — Reglas multi-tenant y auth
