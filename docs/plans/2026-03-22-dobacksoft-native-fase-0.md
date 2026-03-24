# DobackSoft cliente nativo — Fase 0 (auditoría y arquitectura)

**Rama:** `feature/dobacksoft-native-foundation`  
**Fecha:** 2026-03-22  
**Alcance:** Inventario del monorepo, diagnóstico de `dobacksoft-app`, matriz de paridad respecto a la web, ADR de arquitectura nativa y estrategia iOS/macOS/multiplataforma. Un solo documento de cierre de fase (convención `docs/AGENTS.md`).

---

## 1. Auditoría 1 — Proyecto actual (raíz)

### 1.1 Estructura relevante

| Capa | Ubicación | Rol |
|------|-----------|-----|
| API + servicios | `backend/` (Express, `authenticate` + `requireOrg`) | Backend de producción; puerto dev **9998** |
| Datos | `prisma/schema.prisma` | PostgreSQL + PostGIS |
| Cliente web | `frontend/` (React, Vite, `frontend/src/config/api.ts`) | Superficie funcional principal |
| Contrato HTTP documentado | `backend/src/openapi.json` | OpenAPI 3.0.3 — base para tipos cliente nativos |
| App Apple (iniciativa nativa) | `dobacksoft-app/` | Proyecto Xcode; **no** integrado en workspaces npm |

### 1.2 Dependencias y configuración

- **Raíz** `package.json`: scripts de guardrails, auditoría, Prisma desde raíz; no referencia `dobacksoft-app`.
- **Frontend** `frontend/package.json`: React 18, Vite, TanStack Query, Zustand, MUI, Leaflet/TomTom según páginas.
- **Backend** `backend/package.json`: Express, Prisma, BullMQ, etc.

### 1.3 Relación `dobacksoft-app` ↔ web en producción

- Hoy **no hay** integración: la app es un silo local (Swift/Xcode).
- La paridad funcional se medirá contra **`frontend/src/routes.tsx`** (rutas) y el consumo real de API vía **`frontend/src/config/api.ts`**, servicios en `frontend/src/services/`, y **`backend/src/openapi.json`**.
- **Multi-tenant:** el cliente nativo debe enviar el mismo modelo que la web (`Authorization: Bearer`, `X-Organization-ID` donde aplique, `req.orgId` en servidor — ver `AGENTS.md`).

### 1.4 Deuda y limitaciones conocidas (contexto repo)

- Frontend: deuda documentada de `console.log` y `any` (no empeorar en cliente nativo: usar `Logger` / tipos estrictos en Swift).
- `dobacksoft-app` hasta esta Fase 0 contenía **comentarios/plantilla orientados a WKWebView** en la pestaña “Platform”; se **rechaza** ese enfoque como producto (ver sección 6).

### 1.5 Oportunidades de reutilización

- **Backend y BBDD:** reutilización total como fuente de verdad; no duplicar dominio en el dispositivo.
- **OpenAPI:** candidato a generación de cliente Swift (OpenAPI Generator) o contratos manuales alineados con `openapi.json`.
- **Lógica de negocio crítica:** permanece en servidor; el nativo implementa UX, caché, sincronización y telemetría.

---

## 2. Auditoría 2 — Paridad funcional con la web

**Fuente de rutas:** `frontend/src/routes.tsx` (lista exhaustiva de paths registrados).

**Fuente de endpoints agrupados:** `frontend/src/config/api.ts` (constantes `*_ENDPOINTS`), ampliada por llamadas en `frontend/src/services/` y rutas bajo `/api/*` en backend.

### 2.1 Matriz de paridad (por módulo)

Prioridad: **P0** = cimiento (auth, org, shell); **P1** = núcleo producto DobackSoft; **P2** = operación extendida; **P3** = admin, formación avanzada, herramientas internas.

| Módulo (agrupación) | Rutas web representativas | APIs / contratos (`api.ts` y afines) | Complejidad UI | Prioridad nativo | Bloqueantes / notas |
|---------------------|----------------------------|--------------------------------------|----------------|------------------|---------------------|
| Auth y sesión | `/login`, `/register`, `/login-simple` | `POST /api/auth/*`, refresh, cookies/Bearer en OpenAPI | Media | **P0** | Flujos JWT; almacenamiento seguro (Keychain) |
| Panel / inicio | `/`, `/inicio`, `/dashboard`, `/dashboard/*` | `DASHBOARD_ENDPOINTS`, `SPEED_*`, `HOTSPOT_*`, `SESSION_*` | Alta (KPIs, gráficos) | **P1** | Charts nativos o biblioteca; TV Wall opcional más tarde |
| Vehículos | `/vehicles`, `/gestion-flota` | Vehículos vía `api` services + `/api/vehicles` (backend) | Media | **P1** | Listados y filtros; alineación con permisos |
| Estabilidad | `/stability`, `/stability/*` | `STABILITY_ENDPOINTS` | Alta (mapas, series) | **P1** | Mapas: MapKit vs SDK; volúmenes de datos |
| Telemetría | `/telemetry`, `/telemetry/*` | Servicios telemetría + CAN/GPS (backend) | Alta (mapa, tiempo real, replay) | **P1** | WebSockets; rendimiento; TomTom/Leaflet → decisión mapas nativos |
| IA | `/ai`, `/ai/*` | `AI_ENDPOINTS` | Media–Alta | **P2** | Chat y streaming si aplica |
| Geofences | `/geofences`, `/geofences-legacy` | Rutas geofences en backend | Alta (mapa + dibujo) | **P2** | PostGIS ya en servidor; UI polígonos nativa |
| Operaciones | `/operations`, `/events`, `/alerts`, `/maintenance`, `/route-analysis` | Eventos, alertas, mantenimiento | Media | **P2** | — |
| Reportes | `/reports`, `/reports/*`, `/automated-reports` | `REPORTS_ENDPOINTS`, PDF | Alta (PDF) | **P2** | Generación servidor; visor PDF nativo |
| Administración | `/administration`, `/admin`, `/admin/*` | Users/orgs, ingestión admin | Media–Alta | **P3** | Rol ADMIN |
| Ingesta | `/ingestion`, `/upload`, `/upload-*`, `/upload-session` | `INGESTION_ENDPOINTS`, uploads multipart | Alta (archivos grandes) | **P2** | Background upload, reintentos |
| Observabilidad / diagnóstico | `/observability`, `/diagnostics`, `/system-status`, `/debug/*` | Endpoints observability + health | Media | **P3** | Principalmente ADMIN / soporte |
| Base de conocimiento | `/knowledge-base` | Contenido KB API | Baja–Media | **P3** | Permiso KNOWLEDGE |
| Formación (legacy UI) | `/formacion`, `/formacion/*`, `/login-formacion` | `FORMATION_REPORT_ENDPOINTS`, flujos propios | Alta | **P3** | Org y flags `formacionHabilitada` |
| Training (kiosk) | `/training`, `/training/*` | `TRAINING_ENDPOINTS` | Alta | **P3** | JWT `training_token` separado |
| Cuenta / ajustes | `/perfil`, `/profile`, `/settings`, `/notificaciones` | Usuario y preferencias | Baja | **P0–P1** | Tras login |

**Enumeración completa de paths:** mantener `routes.tsx` como checklist vivo; esta tabla prioriza el alcance para no confundir “demo vacía” con “paridad total” (proyecto por fases).

### 2.2 Contrato API central

- **`frontend/src/config/api.ts`:** grupos `DASHBOARD_*`, `STABILITY_*`, `REPORTS_*`, `AI_*`, `INGESTION_*`, `TRAINING_*`, `DEVICE_*`, `SPEED_*`, `HOTSPOT_*`, `SESSION_*`, `GEOCODING_*`, `FORMATION_*`, `MAINTENANCE_MODE_*`, `MAP_CONFIG` / claves TomTom/Google (en nativo: **sin** prefijos `VITE_`; usar configuración por esquema Xcode / xcconfig).
- **`backend/src/openapi.json`:** referencia para rutas y esquemas; mantener sincronizado en evoluciones.

---

## 3. Auditoría 3 — Arquitectura técnica objetivo (ADR)

### 3.1 Decisión: cliente nativo + backend existente

- **Se mantiene** Node + Express + Prisma + PostgreSQL como única fuente de verdad de datos.
- **No** se introduce un segundo backend salvo necesidad futura documentada (p. ej. BFF solo para agregación móvil o push).
- El cliente nativo implementa: **presentación**, **estado local**, **caché**, **reintentos**, **telemetría**, **sincronización selectiva**; no replica reglas de negocio multi-tenant.

### 3.2 Capas recomendadas (Swift)

| Capa | Contenido |
|------|-----------|
| **App** | `@main`, composición, contenedor de dependencias, feature flags |
| **Features** | Módulos por dominio (Auth, Panel, Estabilidad, …); coordinators |
| **Domain** | Entidades y casos de uso; sin UI ni URLs |
| **Data** | Repositorios; implementaciones remotas + locales |
| **Networking** | `URLSession`, decodificación, errores, refresh token; tipos generados desde OpenAPI opcional |
| **Persistence** | Keychain (secretos), Core Data o SQLite (GRDB) para caché y colas offline |
| **Telemetry** | `os.log` + proveedor (Crashlytics/Sentry/etc. — elección en Fase 4) |
| **Shared** | DTOs/contratos compartidos entre targets |

### 3.3 Autenticación y sesiones

- Alineación con OpenAPI: `POST /api/auth/login`, Bearer JWT, refresh si el backend lo expone.
- **Keychain** para tokens; nunca UserDefaults para secretos.
- Headers de organización coherentes con la web (`X-Organization-ID` cuando el contrato lo requiera).

### 3.4 Base de datos en dispositivo

- **No** es copia del esquema Prisma completo: solo **caché** (sesiones recientes, listas, assets) y **cola offline** donde el producto lo justifique.

---

## 4. Auditoría 4 — Estrategia nativa y multiplataforma

### 4.1 iOS y macOS (corto plazo)

- **Swift + SwiftUI** con módulos **Swift Package Manager** compartidos (`Core`, `Networking`, `Features`, …).
- **iOS:** navegación por tabs/stack según tamaño.
- **macOS:** `NavigationSplitView`, teclado y ventanas; mismo paquete de dominio/red.

### 4.2 Futuro (Android u otros)

- Contrato estable: **HTTP + JSON** y, idealmente, **OpenAPI** como SSOT de rutas y modelos.
- Un segundo cliente (p. ej. Kotlin) consumiría las mismas APIs sin cambiar PostgreSQL ni reglas en servidor, salvo extensiones acordadas.

### 4.3 Ubicación en el repositorio (Fase 0)

- Mantener el código nativo bajo **`dobacksoft-app/`** (ya presente en el workspace) y evolucionar hacia paquetes SPM dentro de ese árbol o `dobacksoft-app/Packages/` en Fase 1.

---

## 5. Evaluación del esqueleto actual en `dobacksoft-app`

| Aspecto | Estado |
|---------|--------|
| WKWebView embebido | **No implementado**; solo texto/comentarios previos |
| Navegación por tabs | `MainTabView` + `AppTab` — válido como base UX |
| Tema | `EnterpriseTheme` — reutilizable |

**Acción tomada en código:** la pestaña “Platform” pasa a mensajería **nativa** (shell de producto), eliminando referencias a “web workspace” / WKWebView en `PlatformView` y `PlatformViewModel`.

---

## 6. Riesgos y mitigaciones

| Riesgo | Mitigación |
|--------|------------|
| Superficie web muy grande | Matriz P0–P3 y entregas por milestone |
| Mapas y claves (TomTom/Google) | Política de secretos nativa (xcconfig, no hardcode) |
| Desalineación OpenAPI ↔ código | CI: validar generación o revisiones en PRs que toquen API |
| Duplicar lógica de negocio en Swift | Revisiones de arquitectura; reglas en backend |

---

## 7. Siguientes pasos (Fase 1)

1. Estructurar **SPM** (`DobackSoftCore`, `DobackSoftNetworking`, …) y target **macOS** además de iOS si aplica.
2. **CI** mínima: build + tests unitarios vacíos en rama.
3. **Aislar** por completo cualquier idea de “cargar la web”; la UI es SwiftUI end-to-end para módulos acordados.

---

## 8. Referencias

- `AGENTS.md` (raíz) — multi-tenant, auth, puertos 9998/5174.
- `frontend/src/routes.tsx` — inventario de pantallas.
- `frontend/src/config/api.ts` — grupos de endpoints.
- `backend/src/openapi.json` — contrato HTTP.
- `docs/CALIDAD/ESTADO-WIP-AGENTES-2026-03-22.md` — contexto WIP local (coordinar merges con `main`).
