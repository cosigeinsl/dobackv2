# MES 6 — Entrega (PRs implementados)

**Objetivo Mes 6:** API documentada (OpenAPI 3.0 + Swagger UI), rate limiting en login y register, backup/restore documentado y documento de cierre del sistema.

---

## PR-M6-1 — OpenAPI 3.0 + Swagger UI

**Archivos**
- `backend/src/openapi.json` (nuevo, spec con 30+ endpoints)
- `backend/src/routes/index.ts` (mount de Swagger UI en /docs)
- `backend/package.json` (swagger-ui-express, @types/swagger-ui-express)

**Resumen**
- La URL correcta de Swagger UI es **http://localhost:9998/api-docs/** (con barra final). GET /api-docs redirige con 301 a /api-docs/ para que los assets (swagger-ui.css, etc.) carguen correctamente. La spec OpenAPI 3.0 documenta auth, dashboard, stability, vehicles, notifications, trends, kpis, parks, observability, reports, ingestion, upload, geofences, alerts, maintenance, diagnostics, telemetry, users.
- Carga de spec desde `src/openapi.json` (en producción copiar a dist/src si se ejecuta desde dist).

**Comandos de verificación**
```powershell
curl -s -o Nul -w "%{http_code}" http://localhost:9998/api-docs/
# Esperado: 200 (en /api-docs devuelve 301 redirect a /api-docs/)
```

**DoD**
- [x] GET /api-docs/ sirve Swagger UI; GET /api-docs redirige a /api-docs/.
- [x] 30+ endpoints documentados en la spec.

---

## PR-M6-2 — Rate limiting en endpoints públicos (login y register)

**Archivos**
- `backend/src/app.ts`

**Resumen**
- `app.use('/api/auth/login', authLimiter)` sustituido por `app.use('/api/auth', authLimiter)`.
- Login y register (y el resto de /api/auth/*) comparten el mismo límite: 10 intentos / 15 min en producción, 30 en desarrollo. Respuesta 429 con mensaje claro.

**Comandos de verificación**
```powershell
# Hacer 11+ POST a /api/auth/register (o login) en 15 min desde la misma IP → 429
```

**DoD**
- [x] 429 tras umbral en login y register.

---

## PR-M6-3 — Backup + restore y documentación final

**Archivos**
- `docs/INFRAESTRUCTURA/BACKUP-RESTAURACION-BD.md` (ya existía; procedimiento de backup y restore)
- `docs/00-GENERAL/MES6-CIERRE-SISTEMA.md` (nuevo)

**Resumen**
- Backup: `scripts\backup\backup-bbdd-desde-windows.ps1` (y -Comprimir). Restore: `scripts\backup\restore-backup-en-docker.ps1` (Windows) o `.sh` (Linux). Documentado en BACKUP-RESTAURACION-BD.md.
- MES6-CIERRE-SISTEMA.md describe: qué funciona (módulos, roles, flujos), qué está oculto o deshabilitado, qué falta o es pendiente, y comandos de verificación rápida.

**DoD**
- [x] Restore documentado y procedimiento claro.
- [x] Documento de cierre actualizado (qué funciona, oculto, falta).

---

## Resumen de comandos (checklist Mes 6)

```powershell
# Swagger UI (backend en 9998). URL correcta: http://localhost:9998/api-docs/ (con barra); /api-docs redirige a /api-docs/
curl -s -o Nul -w "%{http_code}" http://localhost:9998/api-docs/
# Esperado: 200

# Backup (desde raíz del proyecto)
.\scripts\backup\backup-bbdd-desde-windows.ps1 -Comprimir

# Restore (desde raíz)
.\scripts\backup\restore-backup-en-docker.ps1 .\backups\dobacksoft_backup_YYYYMMDD_HHMMSS.sql.gz
```

---

**Cierre Mes 6:** M6-1, M6-2, M6-3 implementados. Documentos: `docs/00-GENERAL/MES6-ENTREGA.md`, `docs/00-GENERAL/MES6-CIERRE-SISTEMA.md`.
