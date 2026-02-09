# GATE 0 — PRs implementados (entrega)

**Convención HTTP:** Sin token → 401; Token válido sin org resoluble → 403; Endpoints dev-only en producción → 404; Cross-org → 404 (o 403 consistente).

---

## PR-G0-4 — Eliminar forja de token en requireAuth (P0)

**Files changed**
- `backend/src/middleware/auth.ts`

**Diff summary**
- requireAuth deja de usar `process.env.JWT_SECRET || 'secret'`.
- Usa `config.jwt.secret` (misma fuente que `authenticate`).
- Si `config.jwt.secret` está vacío o no definido, responde 500 con mensaje "Configuración de servidor incompleta" en lugar de validar con un literal.
- Añadido comentario indicando que no hay fallback a literal.

**Comandos de verificación**
```bash
grep -R "JWT_SECRET\s*\|\|\s*'secret'" backend/src --include="*.ts"
# Esperado: SIN OUTPUT
```

**Riesgo + rollback**  
Riesgo bajo: cualquier ruta que use `requireAuth` pasa a depender del secret de `config` (ya usado por `authenticate`). Si en algún entorno no se carga `config` o `JWT_SECRET` no está definido, esas rutas devolverán 500 hasta configurar el secret. Rollback: revertir el cambio en `auth.ts` y volver a usar `process.env.JWT_SECRET || 'secret'` (no recomendado en producción).

**Impacto MANAGER / mini-checklist**
- Login (token OK): sin cambio; login usa `authenticate`.
- Dashboard: sin cambio.
- /api/kpis/summary, /api/telemetry-v2/sessions, /api/hotspots/ranking: usan `authenticate`+`requireOrg`, no `requireAuth`. Sin impacto.  
Tras este PR las rutas que solo usaban `requireAuth` (p. ej. upload-unified antes de G0-5) pasan a depender del secret correcto una vez aplicado G0-5.

---

## PR-G0-2 — Blindar create-superadmin (P0)

**Files changed**
- `backend/src/routes/auth.ts`

**Diff summary**
- Añadida función `devOnlyWithSecret(req, res)`: en `NODE_ENV === 'production'` responde 404; en dev exige header `X-Internal-Seed-Secret` igual a `INTERNAL_SEED_SECRET`; si no, 404.
- Handler de `POST /create-superadmin` llama a `devOnlyWithSecret` al inicio y retorna si devuelve false.

**Comandos de verificación**
```bash
# Producción (o sin header en dev):
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/auth/create-superadmin
# Esperado: 404

grep -n "create-superadmin" backend/src/routes/auth.ts
# Debe verse la ruta y la comprobación devOnlyWithSecret
```

**Riesgo + rollback**  
Riesgo bajo. En producción el endpoint deja de existir (404). En dev hay que definir `INTERNAL_SEED_SECRET` y enviar el header para crear superadmin. Rollback: quitar la llamada a `devOnlyWithSecret` y dejar el handler como antes (vulnerable).

**Impacto MANAGER**  
Ninguno; es endpoint de setup. Mini-checklist MANAGER: sin cambio.

---

## PR-G0-3 — Blindar create-test-organization (P0)

**Files changed**
- `backend/src/routes/auth.ts`

**Diff summary**
- Mismo `devOnlyWithSecret` que en G0-2.
- Handler de `POST /create-test-organization` llama a `devOnlyWithSecret` al inicio.

**Comandos de verificación**
```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/auth/create-test-organization
# Esperado: 404 en prod (o en dev sin secret)
```

**Riesgo + rollback**  
Igual que G0-2. Impacto MANAGER: ninguno.

---

## PR-G0-1 — Proteger processing.ts (P0)

**Files changed**
- `backend/src/routes/processing.ts`

**Diff summary**
- Import de `authenticate` y `requireOrg`; `router.use(authenticate)` y `router.use(requireOrg)` al inicio.
- `/stats`: todas las cuentas y `findFirst` filtradas por `organizationId: orgId` (req.orgId).
- `/sessions`: `findMany` con `where: { organizationId: orgId }`.
- `/reset`: en producción responde 404; en dev exige `X-Internal-Seed-Secret`; solo borra sesiones y mediciones de la org del usuario (por `sessionIds` de esa org).
- `/report/:type` (json): `groupBy` y cuentas con `where: { organizationId: orgId }`.
- `/validate-sessions`: `findMany` con `where: { organizationId: orgId }`.
- Rutas `/logs`, `/start`, `/stop`: protegidas por auth; sin filtro org (logs son de archivos locales; start/stop son control de script).

**Comandos de verificación**
```bash
grep -n "router.use" backend/src/routes/processing.ts
# Debe aparecer authenticate y requireOrg antes de las rutas.

# Si processing.ts está montado en /api/processing:
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9998/api/processing/stats
# Esperado: 401

curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/processing/reset
# Esperado: 401 sin token; 404 en prod con token (dev-only)
```

**Riesgo + rollback**  
Si algún entry point monta `processing.ts`, pasa a requerir auth y org; reset en prod es 404. Rollback: quitar los `router.use` y los `where` por org (no recomendado).

**Impacto MANAGER**  
Solo si se usa la UI que llame a `/api/processing/*`; normalmente no. Mini-checklist MANAGER: sin cambio si no se usa processing.

---

## PR-G0-5 — upload-unified: authenticate + requireOrg (P0)

**Files changed**
- `backend/src/routes/upload-unified.ts`

**Diff summary**
- Sustituido `requireAuth` y `extractOrganizationId` por `authenticate` y `requireOrg`.
- Uso de `(req as any).orgId` en lugar de `(req as any).organizationId` en el handler de upload.
- GET `/unified/quality/:sessionId`: se comprueba que la sesión exista y pertenezca a `req.orgId` antes de devolver DataQualityMetrics; si no, 404.

**Comandos de verificación**
```bash
grep -n "requireAuth" backend/src/routes/upload-unified.ts
# Esperado: 0 resultados

curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9998/api/upload-unified/unified/quality/123
# Esperado: 401
```

**Riesgo + rollback**  
Rutas de upload-unified pasan a validar usuario en BD y org; calidad por sesión queda acotada a la org. Rollback: volver a `requireAuth` y `extractOrganizationId` y quitar la comprobación de sesión por org.

**Impacto MANAGER**  
Positivo: mismo token y org que el resto de la app. Mini-checklist: Login, Dashboard, kpis/summary, telemetry-v2/sessions, hotspots/ranking siguen con 200 con token (sin cambio).

---

## PR-G0-6 — requireOrg en clean-all-sessions (P1)

**Files changed**
- `backend/src/routes/index.ts`

**Diff summary**
- Añadido `requireOrg` a la cadena de `POST /clean-all-sessions`: `authenticate, requireOrg, async (req, res) => ...`.

**Comandos de verificación**
```bash
grep -n "clean-all-sessions" backend/src/routes/index.ts
# La línea debe incluir requireOrg

curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/clean-all-sessions
# Esperado: 401
```

**Riesgo + rollback**  
Bajo. Quien no tenga org resoluble recibirá 403. Rollback: quitar `requireOrg` del array de middlewares.

**Impacto MANAGER**  
Sin impacto en lectura; solo refuerza que clean-all-sessions exige org. Mini-checklist: sin cambio.

---

## PR-G0-7 + PR-G0-8 — Eliminar fallbacks a req.query.organizationId (P1)

**Files changed**
- `backend/src/middleware/export.ts`
- `backend/src/middleware/search.ts`
- `backend/src/middleware/stats.ts`
- `backend/src/middleware/reports.ts`
- `backend/src/middleware/documentation.ts`
- `backend/src/middleware/realtime.ts`
- `backend/src/middleware/config.ts`

**Diff summary**
- En todos se eliminó el fallback `?? (req.query.organizationId != null ? String(req.query.organizationId) : undefined)`.
- organizationId queda como `(req as any).orgId ?? (req as any).user?.organizationId ?? undefined`. Si no hay org (p. ej. requireOrg no corrió), las rutas que usen estos middlewares pueden recibir undefined y responder 403 o error según el handler.

**Comandos de verificación**
```bash
grep -R "req\.query\.organizationId" backend/src/middleware --include="*.ts"
# Esperado: solo requireOrg.ts (línea 84), que es el único lugar permitido para ADMIN. El resto: 0 en export, search, stats, reports, documentation, realtime, config.
```

**Nota:** En `requireOrg.ts` sigue usándose `req.query.organizationId` para permitir a ADMIN cambiar de org; es el comportamiento deseado y está documentado.

**Riesgo + rollback**  
Las rutas que usen estos middlewares deben ir detrás de `requireOrg` para que `req.orgId` esté definido. Si alguna ruta no tiene requireOrg, podría recibir organizationId undefined. Rollback: restaurar el fallback a query en cada middleware (aumenta riesgo de bypass tenant).

**Impacto MANAGER**  
Ninguno si las rutas de export/search/stats/reports/documentation/realtime/config van con requireOrg. Mini-checklist: sin cambio.

---

## PR-G0-9 — Checklist Gate 0 (evidencia)

**Files changed**
- `backend/src/docs/GATE0-VERIFY.md` (creado)

**Diff summary**
- Añadido documento con lista de endpoints P0, comandos curl, códigos esperados (401/404) y DoD (grep de secret, curl de endpoints, grep de req.query.organizationId).
- Incluye mini-checklist MANAGER (login, dashboard, kpis/summary, telemetry-v2/sessions, hotspots/ranking).

**Comandos de verificación**
- El archivo existe: `backend/src/docs/GATE0-VERIFY.md`.
- Ejecutar los comandos del propio documento y comprobar salidas.

**Riesgo + rollback**  
Solo documentación. Rollback: borrar el archivo.

**Impacto MANAGER**  
Ninguno.

---

## Mini-checklist MANAGER (obligatorio tras Gate 0)

Tras aplicar todos los PRs:

1. **Login (token OK)** — Sin cambio; login usa POST /api/auth/login.
2. **Dashboard /dashboard carga sin error fatal** — Sin cambio; rutas de dashboard no modificadas.
3. **GET /api/kpis/summary con token** → 200 — Sin cambio; ya usa authenticate + requireOrg.
4. **GET /api/telemetry-v2/sessions con token** → 200 — Sin cambio.
5. **GET /api/hotspots/ranking con token** → 200 — Sin cambio.

Si alguno falla, no dar por cerrado Gate 0 y revisar el PR que haya tocado esa ruta (en Gate 0 no se ha tocado ninguna de estas rutas).

---

## Errores TypeScript preexistentes (fuera de Gate 0)

Al ejecutar `npx tsc --noEmit` en backend siguen apareciendo errores **anteriores** a Gate 0 (plan Mes 1):

- `src/routes/index.ts`: identificador duplicado `deleteAllVehicleData`.
- `src/services/IngestionService.ts`: función duplicada `getOrCreateVehicle`, propiedad `name` en tipo `{ id: string }`.
- `src/scripts/create-demo-organization.ts`: incompatibilidad de tipo en `Vehicle` (parkId).

Estos no se han corregido en Gate 0; corresponden a **PR-M1-1** del plan ejecutable.

---

## Resumen de archivos modificados (Gate 0)

| Archivo | PR |
|---------|-----|
| backend/src/middleware/auth.ts | G0-4 |
| backend/src/routes/auth.ts | G0-2, G0-3 |
| backend/src/routes/processing.ts | G0-1 |
| backend/src/routes/upload-unified.ts | G0-5 |
| backend/src/routes/index.ts | G0-6 |
| backend/src/middleware/export.ts | G0-7 |
| backend/src/middleware/search.ts | G0-7 |
| backend/src/middleware/stats.ts | G0-7 |
| backend/src/middleware/reports.ts | G0-8 |
| backend/src/middleware/documentation.ts | G0-8 |
| backend/src/middleware/realtime.ts | G0-8 |
| backend/src/middleware/config.ts | G0-8 |
| backend/src/docs/GATE0-VERIFY.md | G0-9 (nuevo) |
