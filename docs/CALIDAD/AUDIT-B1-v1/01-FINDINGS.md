# Findings — B1: Auth & Multi-tenant

**Ciclo:** B1-v1 | **Commit:** `f8851f4b` | **Fecha:** 2026-04-03 | **Modo:** Discovery

## Resumen

| Total | CRITICAL | HIGH | MEDIUM | LOW |
|-------|----------|------|--------|-----|
| **5** | 0 | 2 | 2 | 1 |

| Por Action | FIX | REFACTOR | DESIGN | ACCEPT |
|-----------|-----|----------|--------|--------|
| | 2 | 2 | 1 | 0 |

---

## Cross-Validation Notes

- **Contradicción resuelta:** T3 backend dijo "OAuth token NOT in URL — httpOnly cookie". T3F frontend dijo "token IS in URL". **Verificación manual:** Backend fue arreglado (auth.routes.ts:164-173 usa httpOnly cookie). Frontend tiene código muerto (AuthContext.tsx:24-67) que busca `?token=` pero nunca lo recibe. **Resultado:** No es CRITICAL — es código legacy muerto. Reclasificado a LOW/FIX.

---

## Findings

### FINDING-B1-01: API Keys almacenadas en texto plano en la base de datos
**Severity:** HIGH
**Domain:** security
**Action:** FIX
**Block:** B1
**Files:** `backend/src/routes/modules/auth.routes.ts` (lines 95-101), `backend/src/middleware/apiKeyAuth.ts` (lines 77-79), `backend/src/config/passport.ts` (lines 51-61)

#### Que esta mal
Las API keys se almacenan como texto plano en la tabla `Organization`. El lookup es por igualdad directa (`findUnique({ where: { apiKey } })`), lo que confirma que no hay hashing. Si la base de datos se compromete, TODAS las API keys quedan expuestas de inmediato.

#### Codigo evidencia
```typescript
// apiKeyAuth.ts:77-79 — Lookup por igualdad directa (solo funciona con plaintext)
const org = await prisma.organization.findUnique({
    where: { apiKey }
});

// auth.routes.ts:95-101 — Generacion sin hashing
const organization = await prisma.organization.create({
    data: {
        name: `Org-${Date.now()}`,
        apiKey: `org-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        updatedAt: new Date()
    }
});

// passport.ts:51-61 — OAuth registration tambien genera plaintext
organization = await prisma.organization.create({
    data: {
        name: 'Organizacao Principal',
        apiKey: `org-${Date.now()}-${Math.random().toString(36).substring(7)}`,
    }
});
```

#### Root cause
API keys implementadas como strings aleatorios sin hashing. El patron de lookup (igualdad directa) solo funciona con texto plano.

#### Impacto de negocio
Si la DB se compromete, un atacante obtiene acceso programatico a TODAS las organizaciones sin fuerza bruta. No hay audit trail de key leaks ni mecanismo de rotacion.

#### Solucion propuesta
1. Hashear API keys con bcrypt antes de almacenar
2. Mostrar la key RAW solo una vez al crearla (en response body)
3. Cambiar lookup: iterar orgs y usar `bcrypt.compare()` — o almacenar un prefijo no-hasheado para lookup rapido + hash para validacion
4. Agregar timestamp de creacion/rotacion y ultimo uso

#### Criterio de verificacion
- `SELECT apiKey FROM "Organization"` NO retorna texto legible
- POST /api/organizations/:id/api-keys devuelve key solo al crear
- Requests con API key vieja siguen funcionando (bcrypt.compare)

#### Esfuerzo estimado
8-12 horas (migracion, cambio de lookup, adaptacion de clientes)

---

### FINDING-B1-02: Servicios de auth duplicados en frontend con keys de localStorage inconsistentes
**Severity:** HIGH
**Domain:** security
**Action:** REFACTOR
**Block:** B1
**Files:** `frontend/src/services/auth.ts` (lines 20-22), `frontend/src/api/auth.ts` (lines 77-79), `frontend/src/contexts/AuthContext.tsx` (line 32)

#### Que esta mal
Tres implementaciones de auth en frontend usan keys DIFERENTES de localStorage para el mismo token:

| Archivo | Key para access token |
|---------|----------------------|
| `services/auth.ts` | `'auth_token'` |
| `api/auth.ts` | `'access_token'` |
| `AuthContext.tsx` (OAuth) | `'auth_token'` |

Si un usuario inicia sesion via `api/auth.ts`, el token se guarda como `'access_token'`. Pero `AuthContext` y `authService` leen `'auth_token'` — retorna null. Auth rota silenciosamente.

#### Codigo evidencia
```typescript
// services/auth.ts:20-22
private readonly TOKEN_KEY = 'auth_token';
private readonly REFRESH_TOKEN_KEY = 'refresh_token';

// api/auth.ts:77-79
private setTokens(access_token: string, refresh_token: string): void {
    localStorage.setItem('access_token', access_token);
    localStorage.setItem('refresh_token', refresh_token);
}

// AuthContext.tsx:32 — OAuth flow guarda como 'auth_token'
localStorage.setItem('auth_token', oauthToken);
```

#### Root cause
Multiples servicios de auth construidos en momentos distintos. Migracion de impl vieja incompleta. No hay single source of truth para storage keys.

#### Impacto de negocio
- Auth silenciosamente rota dependiendo del flujo de login usado
- Race conditions en token refresh (dos servicios refrescando en paralelo)
- Usuarios reportan "se me cierra la sesion" sin causa aparente

#### Solucion propuesta
1. Consolidar toda la auth en `services/auth.ts` (AuthService) como unica fuente
2. Eliminar `api/auth.ts` y `services/authService.ts`
3. Exportar constantes de keys desde un solo lugar (`tokenStore.ts`)
4. Actualizar todos los imports

#### Criterio de verificacion
- `grep -r "'access_token'" frontend/src/` retorna 0 resultados
- `grep -r "'auth_token'" frontend/src/` solo en tokenStore.ts o auth.ts
- Login via email + login via OAuth + token refresh usan las mismas keys
- No hay localStorage keys huerfanas despues de login

#### Esfuerzo estimado
4-6 horas (refactor imports, eliminar archivos, testear todos los flujos)

---

### FINDING-B1-03: ADMIN cross-org access sin audit trail en base de datos
**Severity:** MEDIUM
**Domain:** multi-tenant
**Action:** DESIGN
**Block:** B1
**Files:** `backend/src/middleware/requireOrg.ts` (lines 94-110)

#### Que esta mal
Cuando un usuario ADMIN accede a datos de otra organizacion via header `X-Organization-ID`, el acceso se loguea en Winston (archivo de logs) pero NO se registra en una tabla de audit en la base de datos. Los logs de Winston rotan, se pierden, y no son consultables por compliance.

#### Codigo evidencia
```typescript
// requireOrg.ts:96-110
if (user.role === 'ADMIN') {
    finalOrgId = requestedOrgId;
    logger.debug('ADMIN accede a otra organizacion', {...});
    logger.warn('ADMIN cross-org access', {
        adminUserId: user.id,
        adminEmail: user.email,
        sourceOrgId: userOrgId,
        targetOrgId: requestedOrgId,
        endpoint: req.method + ' ' + req.originalUrl
    });
}
```

#### Root cause
El cross-org access se implemento con logging operativo (Winston) pero sin audit trail persistente. No existe tabla AuditLog en el schema Prisma.

#### Impacto de negocio
- Compliance: No se puede demostrar que accesos cross-org fueron autorizados
- Insider threat: Un ADMIN comprometido puede exfiltrar datos sin dejar rastro permanente
- Nota: El riesgo real depende de cuantos ADMIN hay y el modelo de amenazas del deployment

#### Solucion propuesta
Esto requiere una DECISION ARQUITECTONICA antes de implementar:

**Opcion A (minima):** Agregar tabla AuditLog y registrar cross-org access con timestamp, actor, target org, endpoint. 8-10h.

**Opcion B (robusta):** Opcion A + requerir header `X-Admin-Confirm: true` para cross-org + alerta si fuera de horario. 12-16h.

**Opcion C (enterprise):** Separar GLOBAL_ADMIN de ORG_ADMIN + approval workflow. 20-30h.

#### Criterio de verificacion
- Tabla AuditLog existe en schema Prisma
- Cada cross-org access crea un registro en AuditLog
- Se puede consultar: "mostrar todos los accesos cross-org del usuario X en rango Y"

#### Esfuerzo estimado
Depende de opcion elegida (8-30 horas)

---

### FINDING-B1-04: Password minimum de 6 caracteres por debajo de estandar OWASP
**Severity:** MEDIUM
**Domain:** security
**Action:** FIX
**Block:** B1
**Files:** `backend/src/controllers/AuthController.ts` (lines 200-204), `backend/src/routes/modules/auth.routes.ts` (lines 84-86)

#### Que esta mal
El minimo de password es 6 caracteres. OWASP recomienda 8. No hay validacion de complejidad (mayusculas, numeros, caracteres especiales).

#### Codigo evidencia
```typescript
// AuthController.ts:200-204
if (newPassword.length < 6) {
    return res.status(400).json({
        success: false,
        message: 'La nueva contrasena debe tener al menos 6 caracteres'
    });
}

// auth.routes.ts:84-86
if (password.length < 6) {
    return sendValidationError(res, 'La contrasena debe tener al menos 6 caracteres');
}
```

#### Root cause
Convenience constraint legacy. Combinado con rate limit dev de 200 attempts/15min, passwords cortas son vulnerables a brute force.

#### Impacto de negocio
Cuentas de usuario comprometibles por fuerza bruta, especialmente en development mode con rate limits altos.

#### Solucion propuesta
1. Subir minimo a 8 caracteres
2. Agregar validacion: al menos 1 mayuscula + 1 numero
3. Mantener consistencia en todos los endpoints que validan password

#### Criterio de verificacion
- POST /auth/register rechaza passwords < 8 chars con 400
- POST /auth/change-password rechaza passwords < 8 chars con 400
- `grep -r "length < 6" backend/src/` retorna 0 resultados para passwords

#### Esfuerzo estimado
2 horas

---

### FINDING-B1-05: Codigo muerto de captura OAuth token en URL (frontend)
**Severity:** LOW
**Domain:** security
**Action:** FIX
**Block:** B1
**Files:** `frontend/src/contexts/AuthContext.tsx` (lines 24-67)

#### Que esta mal
El frontend tiene codigo que busca `?token=` en la URL para capturar tokens OAuth. Pero el backend ya fue arreglado (auth.routes.ts:164-173) y ahora envia el token via httpOnly cookie, NO en la URL. Este codigo es MUERTO — nunca se ejecuta en el flujo actual. Pero su presencia es un riesgo: si alguien reactiva el token en URL por error, el frontend lo capturaria sin cuestionarlo.

#### Codigo evidencia
```typescript
// AuthContext.tsx:24-67
const urlParams = new URLSearchParams(window.location.search);
const oauthToken = urlParams.get('token');

if (oauthToken) {
    logger.info('Token de Google OAuth detectado en URL');
    localStorage.setItem('auth_token', oauthToken);
    localStorage.setItem('refresh_token', oauthToken); // MISMO token para ambos
    // ... decode, store, redirect
}
```

```typescript
// auth.routes.ts:164-173 — Backend YA envia por cookie, no URL
res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000
});
res.redirect(`${frontendUrl}/dashboard`); // Sin ?token=
```

#### Root cause
El backend fue corregido pero el frontend no se limpio. El codigo muerto permanece por migracion incompleta.

#### Impacto de negocio
Bajo actualmente (codigo no se ejecuta). Riesgo futuro si alguien revierte el backend.

#### Solucion propuesta
Eliminar el bloque `if (oauthToken)` completo (lineas 24-67) de AuthContext.tsx.

#### Criterio de verificacion
- `grep -r "urlParams.get('token')" frontend/src/` retorna 0 resultados
- OAuth login sigue funcionando (via httpOnly cookie)

#### Esfuerzo estimado
30 minutos

---

## Areas limpias (verificadas)

| Area | Estado | Evidencia |
|------|--------|-----------|
| JWT Algorithm | OK | HS256 enforced (auth.ts:57) |
| Token Blocklist | OK | TokenBlocklistService valida revocacion (auth.ts:93-98) |
| CSRF Protection | OK | Double-submit pattern correcto con httpOnly cookie (csrf.ts) |
| Multi-tenant en handlers | OK | requireOrg setea req.orgId, controllers lo usan (requireOrg.ts:133-140) |
| Org boundary checks | OK | Controllers validan orgId (UserController.ts:46-50) |
| Password hashing | OK | bcrypt con 10 rounds (auth.ts:256) |
| OAuth redirect | OK | Token en httpOnly cookie, no URL (auth.routes.ts:164-173) |
| Rate limiting | OK | Auth endpoints rate-limited (20 prod, 200 dev) |
| Non-ADMIN cross-org | OK | Bloqueado con 403 (requireOrg.ts:111-126) |
| usePermissions hook | OK | Delega correctamente a authService |
| CSRF token caching | OK | Cached in memory, invalidated on login/logout |
