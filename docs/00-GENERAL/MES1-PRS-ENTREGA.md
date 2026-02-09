# MES 1 — PRs implementados (entrega)

**Objetivo Mes 1:** Compilación limpia (backend), 0 debug fetch a localhost, req.orgId como fuente única, menú sin pantallas FAKE/PARCIAL, MANAGER en rolePermissions.

---

## PR-M1-1 — Errores TypeScript blocking (compilación)

**Files changed**
- `backend/src/routes/index.ts`
- `backend/src/services/IngestionService.ts`
- `backend/src/components/Dashboard/DailyOperativeReportTab.tsx` (frontend)
- `backend/src/scripts/create-demo-organization.ts`

**Diff summary**
- **index.ts:** Eliminado import duplicado de `deleteAllVehicleData`.
- **IngestionService.ts:** Método privado renombrado a `getOrCreateVehicleInternal` con tipo de retorno `Promise<{ id: string; name: string }>` y `select: { id: true, name: true }` en findFirst/create; llamada en L496 actualizada.
- **DailyOperativeReportTab.tsx:** Eliminadas props huérfanas (`singleVehicle`, `hideEndDate`, `hidePDFButton` y `/>` suelto); dejado un único `<Box sx={{ p: 3, pt: 1 }}>`.
- **create-demo-organization.ts:** `Vehicle` create con `organizationId: organization.id` y `...(demoPark ? { parkId: demoPark.id } : {})` para resolver TS2322 (parkId).

**Comandos de verificación**
```bash
cd backend && npx tsc --noEmit
# Esperado: exit 0
```

**Riesgo + rollback**  
Bajo. Solo correcciones de tipos y duplicados. Rollback: revertir los cuatro archivos.

**Impacto MANAGER**  
Ninguno. Mini-checklist: sin cambio.

---

## PR-M1-2 — Borrar debug fetch a 127.0.0.1:7242 (y backend)

**Files changed**
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx` (11 líneas eliminadas)
- `frontend/src/services/staticMapService.ts` (7 líneas eliminadas)
- `backend/src/routes/upload-unified.ts`
- `backend/src/routes/upload.ts`
- `backend/src/routes/mapRoutes.ts`
- `backend/src/controllers/TelemetryV2Controller.ts`
- `backend/src/services/upload/UploadPostProcessor.ts`
- `backend/src/services/upload/UnifiedFileProcessorV2.ts`
- `backend/src/services/EventDetectorWithGPS.ts`

**Diff summary**
- Eliminadas todas las llamadas `fetch('http://127.0.0.1:7242/ingest/...')` (y bloques `#region agent log` asociados) en frontend y backend.
- En backend se eliminó también la variable no usada `firstSession` en UploadPostProcessor.
- Queda únicamente el default en `backend/src/utils/debugLogger.ts` (solo se usa si `DEBUG_SERVER_ENDPOINT` está definido).

**Comandos de verificación**
```bash
grep -r "127.0.0.1:7242" frontend/src
# Esperado: SIN OUTPUT

grep -r "127.0.0.1:7242" backend/src --include="*.ts" | grep -v debugLogger
# Esperado: SIN OUTPUT
```

**Riesgo + rollback**  
Bajo. Solo se elimina telemetría de debug. Rollback: restaurar las líneas de fetch (no recomendado en producción).

**Impacto MANAGER**  
Ninguno. Mini-checklist: sin cambio.

---

## PR-M1-3 — req.orgId como única fuente (documentación + extractOrganizationId)

**Files changed**
- `backend/src/middleware/requireOrg.ts`
- `backend/src/middleware/auth.ts`

**Diff summary**
- **requireOrg.ts:** Añadido en comentario: "FUENTE ÚNICA: En handlers usar solo `req.orgId`. No usar `req.user.organizationId`."
- **auth.ts:** En `extractOrganizationId` se asigna además `(req as any).orgId = user.organizationId` para que rutas que aún usen este middleware tengan `req.orgId` disponible.

**Comandos de verificación**
```bash
grep -n "FUENTE ÚNICA\|req.orgId" backend/src/middleware/requireOrg.ts
grep -n "orgId" backend/src/middleware/auth.ts
# Debe verse la documentación y la asignación en extractOrganizationId.
```

**Riesgo + rollback**  
Muy bajo. Solo documentación y una asignación extra. Rollback: quitar la línea y el comentario.

**Impacto MANAGER**  
Ninguno. Mini-checklist: sin cambio.

---

## PR-M1-4 — Reemplazar req.user?.organizationId por req.orgId en handlers

**Files changed**
- Múltiples: `backend/src/routes/index.ts`, `dashboard.ts`, `events.ts`, `processing-stats.ts`, `admin.ts`, `studentExercises.ts`, `telemetry.ts`, `radar.ts`
- Controladores: `DashboardController.ts`, `SessionsUploadController.ts`, `EventoController.ts`, `EventController.ts`, `MantenimientoController.ts`, `IndependentUploadController.ts`, `geofenceRuleController.ts`, `DailyProcessingController.ts`, `BulkDataProcessorController.ts`, `AutomatedReportsController.ts`, `MassUploadController.ts`, `SmartProcessingController.ts`, `ScheduledReportController.ts`, `AlertController.ts`
- Middleware: `organizationAccess.ts`, `authorization.ts`
- **auth.ts:** Comparación en middleware de org cambiada a `(req as any).orgId !== organizacionId`.

**Diff summary**
- En todos los handlers y rutas se sustituyó `req.user?.organizationId` y `req.user.organizationId` por `req.orgId`.
- Excepción: en `auth.ts` las líneas donde se asigna `req.user = { ... organizationId }` (authenticate) se mantienen; solo la comparación en otro middleware usa `req.orgId`.

**Comandos de verificación**
```bash
grep -rn "req\.user\.organizationId\|req\.user\?\.organizationId" backend/src --include="*.ts"
# Esperado: solo en auth.ts (asignación en authenticate) y en el comentario de requireOrg.ts. Cero en handlers.
```

**Riesgo + rollback**  
Bajo. Requiere que las rutas tengan `requireOrg` (o `extractOrganizationId`) antes del handler para que `req.orgId` exista. Rollback: revertir los reemplazos (no recomendado).

**Impacto MANAGER**  
Positivo: misma fuente de org en toda la API. Mini-checklist: Login, Dashboard, kpis/summary, telemetry-v2/sessions, hotspots/ranking con token → 200 (sin cambio).

---

## PR-M1-5 — Ocultar pantallas FAKE/PARCIAL del menú

**Files changed**
- `frontend/src/components/Navigation.tsx`

**Diff summary**
- Añadida constante `HIDE_MENU_PATHS = ['/admin', '/ai', '/alerts', '/maintenance', '/reports']`.
- En `filteredNavItems` se filtra con `if (HIDE_MENU_PATHS.includes(item.path)) return false`.
- En `filteredNavCategories` (filter de items) se añade la misma condición.
- Las rutas siguen accesibles por URL; solo se ocultan del menú.

**Comandos de verificación**
```bash
grep -n "HIDE_MENU_PATHS" frontend/src/components/Navigation.tsx
# Debe verse la constante y su uso en filteredNavItems y filteredNavCategories.
```

**Riesgo + rollback**  
Bajo. Para volver a mostrar: vaciar `HIDE_MENU_PATHS` o quitar el filtro.

**Impacto MANAGER**  
Ninguno (esas rutas son solo ADMIN). Mini-checklist: sin cambio.

---

## PR-M1-6 — Añadir MANAGER a rolePermissions

**Files changed**
- `backend/src/middleware/permissions.ts`

**Diff summary**
- Añadida entrada `MANAGER` en `rolePermissions` con: `read:vehicles`, `read:sessions`, `write:sessions`, `read:events`, `read:telemetry`, `read:geofences`, `read:reports`, `read:stability`, `read:operational-keys`.
- Comentario: "VIEWER = USER; MANAGER = VIEWER + export/sessions".

**Comandos de verificación**
```bash
grep -A 12 "rolePermissions = {" backend/src/middleware/permissions.ts
# Debe incluir MANAGER con la lista de permisos.
```

**Riesgo + rollback**  
Bajo. Las rutas que usen `requirePermission` con esos permisos pasan a autorizar a MANAGER. Rollback: quitar la entrada MANAGER.

**Impacto MANAGER**  
Positivo: usuario MANAGER puede acceder a rutas protegidas con requirePermission que correspondan a su rol. Mini-checklist: login como MANAGER, dashboard, kpis/summary, telemetry-v2/sessions, hotspots/ranking → 200.

---

## PR-M1-7 — Eliminar .catch(()=>{}) en core FE (sesiones, mapa estático)

**Files changed**
- Cubierto por PR-M1-2: al eliminar los `fetch` de debug se eliminaron sus `.catch(()=>{})` en `SessionsAndRoutesView.tsx` y `staticMapService.ts`.

**Diff summary**
- No quedan `.catch(() => {})` silenciosos en esos archivos (los que había iban asociados a los fetch eliminados en M1-2).

**Comandos de verificación**
```bash
grep -rn "\.catch(()\s*=>\s*{}" frontend/src/components/sessions/ frontend/src/services/staticMapService.ts
# Esperado: 0 resultados
```

**Riesgo + rollback**  
N/A. DoD cumplido por M1-2.

**Impacto MANAGER**  
Ninguno.

---

## PR-M1-8 — Seed script con demo dataset (estado)

**Archivos existentes**
- `backend/src/database/seeds/initial.ts`: crea org Cosigein, admin, parque, vehículos (DOBACK001–003).
- `backend/src/scripts/create-demo-organization.ts`: crea org "demo", usuario demo@demo.com / demo123 (MANAGER), parque y vehículos de ejemplo.

**Comandos documentados**
- Seed inicial (si se integra en pipeline): ejecutar la función `seedInitialData(prisma)` desde código o script que importe `initial.ts`.
- Demo para pruebas MANAGER:
  ```bash
  cd backend && npx ts-node src/scripts/create-demo-organization.ts
  ```
  Luego login con demo@demo.com / demo123.

**DoD plan:** "npm run seed crea 1 org, usuarios, 10 vehículos, 30 sesiones". No existe actualmente un único comando `npm run seed` en package.json; el demo crea org + usuario + vehículos (sesiones/eventos se generan por subida o ingesta). Se deja como mejora futura: añadir script `"seed": "ts-node src/scripts/create-demo-organization.ts"` o unificar con `initial.ts` si se desea un solo punto de entrada.

**Impacto MANAGER**  
Positivo si se ejecuta create-demo-organization: permite probar flujo MANAGER con org aislada.

---

## PR-M1-9 — npm audit (estado; audit fix aplicado)

**Backend (post `npm audit fix`)**
- Quedan 2 high: tar y @mapbox/node-pre-gyp (sin fix automático sin romper dependencias).
- Se corrigieron diff, fast-xml-parser, jspdf y cadena @aws-sdk/*.

**Frontend (post `npm audit fix`)**
- Quedan 6 (2 moderate, 4 high): lodash (TomTom, "No fix available"), rollup/@antv/g2plot (fix con `--force` = breaking), xlsx ("No fix available"). Se corrigieron diff, jspdf, lodash-es, undici.

**Excepciones documentadas**
- Backend: tar viene de @mapbox/node-pre-gyp; actualizar cuando el paquete padre lo permita.
- Frontend: lodash (TomTom), xlsx sin parche; rollup/@antv/g2plot requiere `npm audit fix --force` (cambio breaking). Revisar en Mes 2 o al actualizar TomTom/sustituir xlsx.

**Impacto MANAGER**  
Ninguno directo. Dependencias con parche aplicado donde fue posible.

---

## Mini-checklist MANAGER (obligatorio tras Mes 1)

Tras aplicar todos los PRs Mes 1:

1. **Login (token OK)** — Sin cambio; login usa POST /api/auth/login.
2. **Dashboard /dashboard carga sin error fatal** — Sin cambio.
3. **GET /api/kpis/summary con token** → 200 — Sin cambio; usa req.orgId.
4. **GET /api/telemetry-v2/sessions con token** → 200 — Sin cambio.
5. **GET /api/hotspots/ranking con token** → 200 — Sin cambio.
6. **Usuario MANAGER** — Mismo checklist; requirePermission autoriza según rolePermissions.MANAGER.
7. **Menú** — ADMIN no ve enlaces a /admin, /ai, /alerts, /maintenance, /reports (siguen accesibles por URL).

Si alguno falla, revisar el PR que haya tocado esa ruta o el menú.

---

## Verificación GATE de salida Mes 1

- [x] `tsc --noEmit` exit 0 en backend (frontend puede tener deuda previa).
- [x] 0 debug fetch a 127.0.0.1:7242 en frontend y en handlers backend (solo debugLogger con env opcional).
- [x] Handlers usan solo req.orgId (grep req.user.organizationId solo en auth/requireOrg).
- [x] Menú oculta /admin, /ai, /alerts, /maintenance, /reports.
- [x] MANAGER en rolePermissions con permisos para 8 pantallas.
- [x] `npm audit fix` ejecutado en backend y frontend; excepciones (tar, lodash/TomTom, xlsx, rollup) documentadas (M1-9).
- [ ] Seed unificado documentado o script único (M1-8 opcional).

---

## Resumen de archivos modificados (Mes 1)

| Archivo | PR |
|---------|-----|
| backend/src/routes/index.ts | M1-1, M1-4 |
| backend/src/services/IngestionService.ts | M1-1 |
| backend/src/scripts/create-demo-organization.ts | M1-1 |
| frontend/src/components/Dashboard/DailyOperativeReportTab.tsx | M1-1 |
| frontend/src/components/sessions/SessionsAndRoutesView.tsx | M1-2, M1-7 |
| frontend/src/services/staticMapService.ts | M1-2, M1-7 |
| backend/src/routes/upload-unified.ts, upload.ts, mapRoutes.ts | M1-2 |
| backend/src/controllers/TelemetryV2Controller.ts | M1-2 |
| backend/src/services/upload/UploadPostProcessor.ts, UnifiedFileProcessorV2.ts | M1-2 |
| backend/src/services/EventDetectorWithGPS.ts | M1-2 |
| backend/src/middleware/requireOrg.ts | M1-3 |
| backend/src/middleware/auth.ts | M1-3, M1-4 |
| backend/src/controllers/DashboardController.ts, SessionsUploadController, Evento, Event, Mantenimiento, IndependentUpload, geofenceRule, DailyProcessing, BulkDataProcessor, AutomatedReports, MassUpload, SmartProcessing, ScheduledReport, Alert | M1-4 |
| backend/src/routes/dashboard.ts, events.ts, processing-stats.ts, admin.ts, studentExercises.ts, telemetry.ts, radar.ts | M1-4 |
| backend/src/middleware/organizationAccess.ts, authorization.ts | M1-4 |
| frontend/src/components/Navigation.tsx | M1-5 |
| backend/src/middleware/permissions.ts | M1-6 |
| docs/00-GENERAL/MES1-PRS-ENTREGA.md | Entrega (este documento) |
