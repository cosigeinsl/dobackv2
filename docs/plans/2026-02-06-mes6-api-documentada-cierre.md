# Mes 6 — API documentada + Cierre

**Objetivo:** OpenAPI 3.0 + Swagger UI, rate limiting en login/register, backup/restore probado y documento final de cierre.

**Referencia:** `docs/00-GENERAL/PLAN-EJECUTABLE-PRS.md` (MES 6 — PR-M6-1, M6-2, M6-3).

---

## PR-M6-1 — OpenAPI 3.0 + Swagger UI

**DoD:** GET /api/docs sirve Swagger UI; 30+ endpoints documentados.

**Tareas:**
1. Añadir dependencias: `swagger-ui-express`, `swagger-jsdoc` (o similar) en backend.
2. Generar/escribir spec OpenAPI 3.0 con al menos 30 endpoints (auth, dashboard, stability, vehicles, notifications, trends, kpis, etc.).
3. Montar ruta GET /api/docs (o /api-docs) que sirva Swagger UI en Express.
4. Excluir /api/docs del rate limit general si aplica; opcional: proteger con auth en producción.

**Verificación:** `curl -s -o Nul -w "%{http_code}" http://localhost:9998/api-docs` → 200 y HTML de Swagger UI.

---

## PR-M6-2 — Rate limiting en endpoints públicos

**DoD:** 429 tras umbral en login **y** register.

**Estado actual:** `authLimiter` ya aplicado a `/api/auth/login` en app.ts y en router auth. **Register** (POST /api/auth/register) no tiene limiter.

**Tareas:**
1. Aplicar rate limit a todo `/api/auth` (login + register): p. ej. `app.use('/api/auth', authLimiter)` en app.ts y quitar el uso duplicado solo en login si queda redundante; o añadir `authLimiter` al handler de register en auth.ts.
2. Verificar que tras N intentos (10 en prod, 30 en dev) se devuelve 429 con mensaje claro.

**Verificación:** Hacer 11+ POST a /api/auth/register (o login) en 15 min → 429.

---

## PR-M6-3 — Backup + restore probado y documentación final

**DoD:** Restore funciona en entorno limpio; documento "qué funciona, qué está oculto, qué falta" actualizado.

**Estado actual:** Existe `docs/INFRAESTRUCTURA/BACKUP-RESTAURACION-BD.md` con backup desde Windows y restore en Docker.

**Tareas:**
1. Probar restore en entorno limpio (o documentar pasos exactos y resultado esperado).
2. Crear o actualizar en `docs/00-GENERAL/` un documento de cierre: **MES6-CIERRE-SISTEMA.md** (o similar) con:
   - Qué funciona (módulos, roles, flujos principales).
   - Qué está oculto o deshabilitado (rutas FAKE, feature flags).
   - Qué falta o es conocido pendiente (deuda técnica, mejoras).

**Verificación:** Restore ejecutado según BACKUP-RESTAURACION-BD.md en BD limpia → app arranca y datos visibles; documento de cierre revisable.

---

## Orden recomendado

1. **M6-1** — Swagger (impacto en desarrolladores, documentación API).
2. **M6-2** — Rate limit register (cambio pequeño, cierra DoD).
3. **M6-3** — Backup/restore + doc cierre (verificación y entrega final).

---

## Resumen de comandos (checklist Mes 6)

```powershell
# M6-1: Swagger UI
curl -s -o Nul -w "%{http_code}" http://localhost:9998/api-docs
# Esperado: 200

# M6-2: Rate limit (script o manual: 11+ requests a POST /api/auth/register)
# Esperado: 429 tras umbral

# M6-3: Backup (desde raíz)
.\scripts\backup\backup-bbdd-desde-windows.ps1 -Comprimir
# Restore según docs/INFRAESTRUCTURA/BACKUP-RESTAURACION-BD.md
```
