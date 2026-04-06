# Production Fix - Login Issue

## Problema
Login falla en producción con error: `Cannot read properties of undefined`

## Causa Raíz
1. Frontend usa fallback `/api` (ruta relativa)
2. Backend CORS no incluye el dominio de producción
3. Cookie httpOnly no se envía a dominio diferente

---

## Fix 1: Backend (.env)

```bash
# Requerido en producción
CORS_ORIGIN=https://tu-dominio.com

# O múltiples orígenes:
CORS_ORIGIN=https://tu-dominio.com,https://www.tu-dominio.com
```

**Importante:** En producción, `localhost` y `127.0.0.1` son rechazados (línea 342 en `backend/src/config/env.ts`).

---

## Fix 2: Frontend (.env)

```bash
# Requerido en producción
VITE_API_URL=https://tu-dominio.com/api
```

---

## Verificación

```bash
# Backend debe responder
curl -I https://tu-dominio.com/api/health

# Login debe funcionar con cookies
curl -X POST https://tu-dominio.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"test"}' \
  -c cookies.txt -v | grep -i "set-cookie"
```

---

## Notas
- El token JWT se envía como cookie `httpOnly` (línea 32-37 en `backend/src/controllers/AuthController.ts`)
- `credentials: true` está configurado en CORS (línea 361)
- No usar `access_token` en header para login - la cookie se establece automáticamente
