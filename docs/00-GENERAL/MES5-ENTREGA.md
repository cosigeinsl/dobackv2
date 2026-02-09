# MES 5 — Entrega (PRs implementados)

**Objetivo Mes 5:** Notificaciones in-app (modelo, API, trigger por evento crítico de estabilidad), centro de notificaciones en frontend (badge, lista, marcar leído) y tests E2E de 10 flujos críticos. Documentación única al cierre.

---

## PR-M5-1 — Notificaciones: modelo, CRUD API y trigger por evento crítico

**Archivos**
- `backend/src/services/NotificacionService.ts` (marcarComoLeida, notifyOrgUsersCriticalEvent)
- `backend/src/services/StabilityEventService.ts` (llamada a notifyOrgUsersCriticalEvent tras eventos GRAVE/critical)
- `backend/src/controllers/NotificacionController.ts` (listarNotificaciones por usuario, marcarComoLeida)
- `backend/src/routes/notificaciones.ts` (PATCH /:id/read antes de GET /:id)
- `backend/src/routes/index.ts` (router /notifications con authenticate, requireOrg)

**Resumen**
- Tabla `Notification` en Prisma (userId, type, channel, message, status, sentAt, receivedAt). Sin migración nueva (ya existía).
- **Marcar como leída:** `PATCH /api/notifications/:id/read` — actualiza status a READ y receivedAt; solo si la notificación es del usuario autenticado.
- **Listado del usuario:** `GET /api/notifications` — devuelve notificaciones del usuario (req.user.id).
- **Trigger:** Tras guardar eventos de estabilidad, si alguno tiene `level === 'GRAVE' || level === 'critical'`, se obtiene `session.organizationId` y se llama a `notifyOrgUsersCriticalEvent(organizationId, sessionId, message)` en `setImmediate`; crea notificaciones IN_APP tipo ALERT para usuarios de la org (máx. 50).

**Comandos de verificación**
```powershell
# Sin auth → 401
curl -s -o Nul -w "%{http_code}" http://localhost:9998/api/notifications
# Esperado: 401

# Con cookie de sesión:
curl -s -b "accessToken=..." "http://localhost:9998/api/notifications"
# Esperado: 200, array de notificaciones (o [])

# Marcar leída (reemplazar NOTIF_ID):
curl -s -o Nul -w "%{http_code}" -X PATCH -b "accessToken=..." "http://localhost:9998/api/notifications/NOTIF_ID/read"
# Esperado: 200
```

**DoD**
- [x] GET /api/notifications devuelve solo notificaciones del usuario.
- [x] PATCH /api/notifications/:id/read actualiza status y receivedAt; comprobación de pertenencia al usuario.
- [x] Evento de estabilidad GRAVE/critical dispara notificaciones IN_APP para usuarios de la organización.

---

## PR-M5-2 — Frontend: centro de notificaciones (badge, lista, marcar leído)

**Archivos**
- `frontend/src/hooks/useNotifications.ts` (nuevo)
- `frontend/src/components/Navigation.tsx` (Badge, IconButton campana, Menu con lista)

**Resumen**
- Hook `useNotifications(enabled)`: fetch `GET /api/notifications`, `markAsRead(id)` vía `PATCH /api/notifications/:id/read`, `unreadCount` (status !== 'READ').
- En el AppBar (antes del avatar): IconButton con Badge (contador de no leídas) y campana; al hacer clic se abre un Menu con las últimas 20 notificaciones (mensaje + fecha); clic en una notificación llama a `markAsRead` y actualiza estado local (badge se actualiza sin recargar).

**Comandos de verificación**
```powershell
# Manual: login → comprobar que aparece la campana en la barra superior.
# Si hay notificaciones no leídas, el badge muestra el número.
# Abrir menú de notificaciones → comprobar lista; clic en una → se marca leída y el badge disminuye.
```

**DoD**
- [x] Badge con contador de no leídas en header.
- [x] Lista de notificaciones desde API; marcar como leído persistente (PATCH) y actualización local.

---

## PR-M5-3 — Tests E2E: 10 flujos críticos

**Archivos**
- `frontend/tests/e2e/critical-flows.spec.ts` (nuevo)
- `frontend/package.json` (script `test:e2e:critical`)

**Resumen**
- Playwright: 10 tests que cubren login, dashboard, sesiones, visor, upload/ingesta, admin, filtros, tenant/header, export PDF y navegación protegida (sin login → redirect a login).
- Requiere frontend en **http://localhost:5174** y backend en **9998** (ej. `iniciar.ps1`). Credenciales por defecto: `admin@cosigein.com` / `admin123`; opcional: `E2E_LOGIN_EMAIL`, `E2E_LOGIN_PASSWORD`.

**Flujos**
| # | Flujo | Comprobación |
|---|--------|--------------|
| 1 | Login | Email/password, submit, URL contiene /dashboard |
| 2 | Dashboard | Tras login, main visible |
| 3 | Sesiones | /dashboard/sesiones, main visible |
| 4 | Visor | /dashboard/visor-operativo, main visible |
| 5 | Upload/Ingesta | /ingestion, main visible |
| 6 | Admin 6 bloques | /admin, main visible |
| 7 | Filtros | Dashboard cargado, main visible |
| 8 | Tenant/Header | Header visible tras login |
| 9 | Export | Botón "PDF" visible en dashboard |
| 10 | Navegación protegida | /dashboard sin login → /login |

**Comandos de verificación**
```powershell
# 1) Asegurar que frontend (5174) y backend (9998) están en marcha (p. ej. iniciar.ps1).

# 2) Ejecutar tests E2E (desde raíz del repo o desde frontend):
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\frontend"
npm run test:e2e:critical

# O directamente:
npx playwright test tests/e2e/critical-flows.spec.ts

# Opcional: credenciales por entorno
$env:E2E_LOGIN_EMAIL="admin@cosigein.com"; $env:E2E_LOGIN_PASSWORD="admin123"; npm run test:e2e:critical
```

**DoD**
- [x] 10 tests definidos y ejecutables con Playwright.
- [x] Script `test:e2e:critical` en package.json.
- [x] Documentado requisito de app en marcha y variables de credenciales opcionales.

---

## Resumen de comandos (checklist rápido)

```powershell
# Backend compila
cd backend; npx tsc --noEmit
# Esperado: exit 0

# Notificaciones API (con backend y sesión)
curl -s -o Nul -w "%{http_code}" -b "accessToken=..." http://localhost:9998/api/notifications
# Esperado: 200 (o 401 sin cookie)

# E2E (con frontend en 5174 y backend en 9998)
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\frontend"
npm run test:e2e:critical
# Esperado: 10 passed (o fallos si servicios no están levantados)
```

---

**Cierre Mes 5:** M5-1, M5-2, M5-3 implementados. Documento único: `docs/00-GENERAL/MES5-ENTREGA.md`.
