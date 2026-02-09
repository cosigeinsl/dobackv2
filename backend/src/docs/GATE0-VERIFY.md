# GATE 0 — Verificación de evidencia

**Fecha:** 6 feb 2026  
**Convención HTTP:** Sin token → 401; Token válido sin org resoluble → 403; Endpoints dev-only en producción → 404; Cross-org → 404.

---

## Endpoints P0 verificados

| Endpoint | Método | Comando curl (sin token) | Expected code | Nota |
|----------|--------|--------------------------|---------------|------|
| create-superadmin | POST | `curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/auth/create-superadmin` | **404** (prod) | En dev solo con X-Internal-Seed-Secret |
| create-test-organization | POST | `curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/auth/create-test-organization` | **404** (prod) | Idem |
| processing/stats | GET | `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9998/api/processing/stats` | **401** (si processing.ts montado) | En index.ts actual no se monta processing.ts; processingTracking está en /api/processing y ya tiene auth |
| processing/reset | POST | `curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/processing/reset` | **401** sin token; **404** en prod con token (dev-only) | Idem |
| upload-unified/quality/:id | GET | `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9998/api/upload-unified/unified/quality/123` | **401** | |
| clean-all-sessions | POST | `curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/clean-all-sessions` | **401** | |

---

## DoD Gate 0

```bash
# 1) Sin fallback a literal 'secret'
grep -R "JWT_SECRET\s*\|\|\s*'secret'" backend/src --include="*.ts"
# Esperado: SIN OUTPUT

# 2) create-superadmin en producción
# Con NODE_ENV=production:
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/auth/create-superadmin
# Esperado: 404

# 3) create-test-organization en producción
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/auth/create-test-organization
# Esperado: 404

# 4) processing (si está montado bajo /api/processing desde processing.ts)
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9998/api/processing/stats
# Esperado: 401 (si la app monta processing.ts; si solo monta processingTracking, /api/processing/stats puede ser 401 igual por processingTracking)

# 5) upload-unified sin token
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9998/api/upload-unified/unified/quality/123
# Esperado: 401

# 6) clean-all-sessions sin token
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:9998/api/clean-all-sessions
# Esperado: 401

# 7) Sin req.query.organizationId en middlewares
grep -R "req\.query\.organizationId" backend/src/middleware --include="*.ts"
# Esperado: SIN OUTPUT
```

---

## Mini-checklist MANAGER (tras Gate 0)

- [ ] Login (token OK)
- [ ] Dashboard /dashboard carga sin error fatal
- [ ] GET /api/kpis/summary con token → 200
- [ ] GET /api/telemetry-v2/sessions con token → 200
- [ ] GET /api/hotspots/ranking con token → 200

Si alguno falla, revisar PRs anteriores antes de dar por cerrado Gate 0.
