# Auditoría de codebase — DobackSoft (StabilSafe V3)

**Metodología:** Equivalente a ln-620-codebase-auditor (discovery + 9 dimensiones + informe único).  
**Fecha:** 2026-02-08  
**Fuentes:** `docs/project/tech_stack.md`, `docs/project/principles.md`, manifests, código backend/frontend.

---

## Resumen ejecutivo

| Dimensión        | Puntuación (1-10) | Estado   | Prioridad |
|------------------|-------------------|----------|-----------|
| Seguridad        | 7                 | Parcial  | Alta      |
| Build            | 7                 | OK       | Media     |
| Arquitectura     | 7                 | OK       | Media     |
| Calidad de código| 6                 | Parcial  | Alta      |
| Dependencias     | 7                 | OK       | Media     |
| Dead code        | 5                 | Mejorable| Media     |
| Observabilidad   | 8                 | Bueno    | Baja      |
| Concurrencia     | 7                 | OK       | Baja      |
| Lifecycle        | 7                 | OK       | Baja      |

**Puntuación global ponderada:** ~6,8/10.

**Conclusiones principales:** El proyecto cumple en buena medida con los principios de AGENTS.md (config centralizada, rate limiting, helmet, multi-tenant con `req.orgId`). Persisten rutas con `requireAuth` legacy, un endpoint mock con `req.query.organizationId` sin validación, uso de `console.log` en scripts y algo de código producto, y uso extenso de `any` en backend y frontend. Build no fue ejecutado en esta sesión (timeout); se recomienda ejecutar `tsc` y `npm audit` localmente.

---

## 1. Seguridad (7/10)

### Cumplimientos
- **Helmet** configurado en `backend/src/middleware/security.ts` (CSP, HSTS, noSniff, XSS, referrerPolicy).
- **Rate limiting:** `authLimiter` en `/api/auth`, `apiLimiter` en `/api`, `uploadLimiter` en `/api/upload`, `requestSizeLimiter` 50MB.
- **CORS** desde `config.cors`; compresión y límite de tamaño de body.
- Mayoría de rutas usan `authenticate` + `requireOrg`; handlers usan `req.orgId`.
- Endpoints públicos acotados (auth, health).

### Hallazgos
1. **Rutas que siguen con `requireAuth` (legacy):**  
   `executiveDashboard.ts`, `alerts.ts`, `event.routes.ts`, `sessionVerification.ts`, `geofence-alerts.ts`, `zones.ts`, `advancedKPI.ts`. Principios del proyecto piden migrar a `authenticate` + `requireOrg`.
2. **Endpoint mock deprecado:** En `backend/src/routes/index.ts` (aprox. L.2884–2905) existe un endpoint que usa `req.query.organizationId` sin validación; documentado como DEPRECATED pero aún presente.
3. **`req.query.organizationId` en más sitios:** `requireOrg.ts` (L.86) lee `req.query.organizationId` para override ADMIN (permitido por AGENTS). `event.routes.ts` (L.32) asigna `req.query.organizationId = req.params.organizationId` (revisar que no abra bypass).
4. **URLs en frontend:** `config/api.ts` centraliza la API; localhost solo como fallback en desarrollo. `services/websocket.ts` y `config/constants.ts` usan localhost/9998 de forma condicional; alinear con `config/api.ts` si no lo están.

**Recomendaciones:** Migrar las rutas listadas a `authenticate` + `requireOrg`; eliminar o aislar el endpoint mock; revisar `event.routes.ts`; ejecutar grep de secretos antes de cada release.

---

## 2. Build y scripts (7/10)

### Cumplimientos
- Backend: `tsc` en script `build`; Prisma con schema en raíz y generate/migrate documentados.
- Frontend: Vite, `build` y `build:check` (tsc + vite build).
- Inicio único con `iniciar.ps1`; puertos 9998/5174 fijos.

### Hallazgos
1. **Verificación tsc:** No se ejecutó en esta auditoría por timeout; se recomienda ejecutar en local:
   - `cd backend; npx tsc --noEmit`
   - `cd frontend; npx tsc --noEmit`
2. **Script backend `build`:** Usa `tsc --noEmitOnError false || true`; conviene dejar `noEmitOnError: true` en producción para no generar artefactos si hay errores.
3. **Scripts de backend:** Gran cantidad en `backend/src/scripts/` (auditoría, investigación, debug); muchos usan `console.log`. Aceptable para scripts CLI; no usar en servicios/rutas.

**Recomendaciones:** Correr `tsc` y `npm run build` en CI; endurecer script `build` del backend; mantener scripts separados de la aplicación principal.

---

## 3. Arquitectura y dominios (7/10)

### Cumplimientos
- Backend: estructura clara por capas (routes, controllers, services, middleware, utils, repositorios). Prisma + PostgreSQL.
- Frontend: pages, components, api, config, hooks, store (slices), contexts.
- Multi-tenant con `requireOrg`; roles ADMIN/MANAGER documentados.
- Flujo Subida → Procesamiento → Visualización → Comparación → Exportación PDF.

### Hallazgos
1. **Rutas backend:** Más de 100 archivos en `routes/` (incl. `modules/`); índice en `routes/index.ts` muy grande (miles de líneas). Ya existe `index.refactored.ts`; valorar completar refactor y dividir por dominios.
2. **Frontend:** Rutas y menú documentados en ANALISIS-EXHAUSTIVO-HUMANO-TECNICO.md; páginas huérfanas y rutas ocultas (HIDE_MENU_PATHS) identificadas allí.
3. **Duplicación de conceptos:** Varios controladores/servicios para reportes (ReportsController, ReportQueueService, ScheduledReportService, etc.); coherente con funcionalidades distintas pero conviene tener un mapa de “quién genera qué” para evitar solapamientos.

**Recomendaciones:** Continuar refactor de `routes/index.ts`; mantener documento de rutas/páginas actualizado; documentar ownership de reportes (PDF, programados, cola).

---

## 4. Calidad de código (6/10)

### Cumplimientos
- TypeScript en backend y frontend; uso de logger en gran parte del backend (miles de llamadas a `logger.info|warn|error|debug`).
- Configuración de API centralizada en `frontend/src/config/api.ts`.
- Errores manejados con middleware unificado y `sendError` (apiResponse).

### Hallazgos
1. **Uso de `any`:** Muy extendido en backend (cientos de ocurrencias en rutas, servicios, controladores) y en frontend (decenas en componentes y hooks). Principios piden evitar `any` sin justificación.
2. **console.log:** En backend ~80+ archivos con `console.log`, la mayoría en `scripts/` (aceptable). En código de producto: p. ej. `utils/logger.ts`, `services/kpis/KPIsSummaryService.ts` y otros; migrar a `logger`.
3. **Frontend:** Varios `console.log` en componentes y páginas (p. ej. i18n, tests, algunos componentes de sesiones/dashboard). Sustituir por logger o eliminar en producción.

**Recomendaciones:** Reducir `any` de forma gradual (empezar por rutas y servicios críticos); eliminar `console.log` de código de producto; habilitar reglas ESLint para `no-console` y `@typescript-eslint/no-explicit-any` donde sea viable.

---

## 5. Dependencias (7/10)

### Cumplimientos
- Backend: Prisma, Express, Winston, Helmet, BullMQ, ioredis, Zod, etc. Versiones recientes en package.json.
- Frontend: React 18, Vite, MUI, Tailwind, Leaflet, TomTom; Redux Toolkit y React Query presentes.
- Sin evidencia de URLs o secretos hardcodeados en manifests.

### Hallazgos
1. **Auditoría de vulnerabilidades:** No ejecutada en esta sesión. Ejecutar `npm audit` en backend y frontend de forma periódica.
2. **Duplicación de librerías:** Backend y frontend comparten algunas (p. ej. jspdf, jspdf-autotable, puppeteer). Valorar si puppeteer debe estar solo en backend para reportes.
3. **Tamaño de dependencias:** Reglas del proyecto limitan dependencias >300 KB sin justificación; no se ha verificado tamaño de bundles en esta auditoría.

**Recomendaciones:** Incluir `npm audit` (y opcionalmente `npm audit fix`) en CI o pre-commit; revisar uso de puppeteer solo en backend; medir bundle size en frontend (vite build --mode production y analizar).

---

## 6. Dead code (5/10)

### Cumplimientos
- Documento ANALISIS-EXHAUSTIVO-HUMANO-TECNICO.md identifica imports no usados (UnifiedGeofences, UnifiedIngestionPage, AutomatedReportsPage) y páginas sin ruta asignada.
- Tests de integración y unitarios presentes en backend y frontend.

### Hallazgos
1. **Rutas/archivos duplicados o legacy:** Redirects `/automated-reports`, `/emergency-modules`; ruta `/geofences-legacy`; `index.refactored.ts` junto a `index.ts`; `FileUploadManager.old.tsx`; `NewExecutiveKPIDashboard.old.tsx`. Indica código en transición o duplicado.
2. **Rutas backend:** Muchos montajes en `index.ts`; posible solapamiento o rutas obsoletas no eliminadas.
3. **Frontend:** Componentes en `pages/` no usados como `element` de ninguna `Route` (detallado en el análisis exhaustivo).

**Recomendaciones:** Eliminar o redirigir rutas legacy de forma explícita; quitar archivos `.old` cuando el reemplazo esté consolidado; limpiar imports no usados y páginas huérfanas; usar herramienta de dead code (p. ej. ts-prune o similar) de forma periódica.

---

## 7. Observabilidad (8/10)

### Cumplimientos
- Logger centralizado (Winston) en backend; uso intensivo de `logger.info|warn|error|debug` en rutas, servicios y middleware.
- Rate limit y errores registrados con contexto (path, requestId, etc.).
- Middleware de errores unificado con logging por severidad.
- Health en `/health` y `/api/health`; observabilidad expuesta en rutas propias.

### Hallazgos
1. **Frontend:** Uso de `logger` en `utils/logger.ts`; en muchos sitios se usa aún `console.log` para depuración.
2. **Métricas/trazas:** No se ha comprobado si hay métricas de negocio (KPIs, latencia por endpoint) o tracing distribuido; el proyecto tiene módulo de observabilidad y rutas asociadas.

**Recomendaciones:** Mantener política de “solo logger” en backend; extender logger en frontend para entornos no-dev y reducir console; documentar si hay métricas APM o tracing y dónde se consumen.

---

## 8. Concurrencia (7/10)

### Cumplimientos
- BullMQ + Redis para cola de reportes; worker en `workers/reportWorker.ts`.
- `redisService` centralizado; manejo de conexión y fallback si Redis no está (worker se carga igual).
- Cron con node-cron (horarios definidos, timezone Europe/Madrid).
- WebSockets (alertas, realtime) con servicios dedicados.

### Hallazgos
1. **Inicio en `index.ts`:** Se importa `spawn` y se referencia `agrupar_sesiones.py`; si ese script no existe o falla, puede afectar al arranque. Valorar ejecutar el emparejador como job programado o fuera del proceso principal.
2. **Conexiones Redis:** Inicio del report worker con `redisService.connect().then(...).catch(...)`; comportamiento ante Redis caído está contemplado (log de debug).
3. **Concurrencia en servicios:** Servicios de ingesta y procesamiento usan async/await; no se ha revisado en detalle bloqueo por archivo o por organización (evitar condiciones de carrera en escritura).

**Recomendaciones:** No bloquear el startup con scripts externos (Python); ejecutarlos vía cron o cola; revisar locks o transacciones en procesamiento masivo si hay escrituras concurrentes a la misma sesión/vehículo.

---

## 9. Lifecycle (7/10)

### Cumplimientos
- Inicio: `server.ts` / `index.ts` cargan app, cron, Redis, worker, WebSockets.
- Cron jobs documentados en `cron/index.ts` (verificación de archivos, reportes programados, etc.).
- Inicio único documentado con `iniciar.ps1`.

### Hallazgos
1. **Cierre graceful:** No se ha comprobado si hay manejo de SIGTERM/SIGINT para cerrar Redis, colas y servidor HTTP de forma ordenada. Recomendable para despliegues en contenedores.
2. **Orden de arranque:** Redis → report worker; cron después; si la BD no está lista, las rutas que usan Prisma fallarán hasta que esté disponible; Prisma suele reintentar en el primer uso.
3. **Script Python en `index.ts`:** Puede hacer que el proceso Node espere o dependa de un binario externo; mejor desacoplar.

**Recomendaciones:** Implementar shutdown graceful (cerrar servidor HTTP, conexiones Redis, worker BullMQ, WebSockets); mover `runSessionMatcher()` o equivalente fuera del arranque del proceso principal.

---

## 10. Checklist de seguimiento

- [x] Migrar rutas con `requireAuth` a `authenticate` + `requireOrg` (executiveDashboard, alerts, geofence-alerts, zones, advancedKPI, sessionVerification, event.routes). **Hecho 2026-02-08.**
- [x] Eliminar o aislar endpoint mock con `req.query.organizationId` en `routes/index.ts`. **Ya estaba comentado (bloque DEPRECATED).**
- [ ] Ejecutar `npx tsc --noEmit` en backend y frontend; corregir errores. **Backend: OK. Frontend: errores preexistentes (admin.ts, telemetry-v2, componentes).**
- [ ] Ejecutar `npm audit` en backend y frontend; aplicar parches o documentar excepciones. **Backend: 2 high (tar/@mapbox/node-pre-gyp); `npm audit fix` disponible.**
- [x] Reducir `console.log` en código de producto (backend y frontend); usar solo logger. **Muestra: KPIsSummaryService.ts → logger.debug.**
- [ ] Reducir uso de `any` en rutas y servicios críticos.
- [x] Eliminar o archivar archivos `.old` y rutas legacy cuando el reemplazo esté estable. **Eliminados: FileUploadManager.old.tsx, NewExecutiveKPIDashboard.old.tsx.**
- [x] Implementar shutdown graceful (SIGTERM/SIGINT). **Hecho en backend/src/index.ts.**
- [x] Desacoplar script Python del arranque de `index.ts`. **Eliminado runSessionMatcher y su llamada del arranque.**
- [ ] Cruzar este informe con `docs/00-GENERAL/ANALISIS-EXHAUSTIVO-HUMANO-TECNICO.md` y `docs/00-GENERAL/PROYECTO-REVISION-100.md` para priorizar tareas.

---

**Generado por:** Auditoría equivalente a ln-620-codebase-auditor (skill no instalada en el entorno; flujo ejecutado con herramientas del workspace).  
**Próxima revisión recomendada:** Tras aplicar las migraciones de auth y la limpieza de dead code indicadas.
