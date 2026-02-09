# Mes 6 — Cierre del sistema (qué funciona, qué está oculto, qué falta)

**Fecha:** Febrero 2026  
**Contexto:** Cierre del plan ejecutable de 6 meses (Gate 0, Mes 1–6). Este documento resume el estado del sistema para entrega y mantenimiento.

---

## Qué funciona

### Autenticación y roles
- Login (POST /api/auth/login), registro (POST /api/auth/register), refresh de token.
- Roles: ADMIN, MANAGER, OPERATOR, VIEWER. Filtro por organización en todos los datos.
- Rate limiting en /api/auth (login y register): 429 tras umbral (10 intentos/15 min en prod, 30 en dev).

### Panel de Control (Dashboard)
- KPIs ejecutivos (disponibilidad, tiempos, rotativo, incidencias, km, costes).
- Pestañas: Panel, Estados y Tiempos, Puntos Negros, Velocidad, Sesiones, Visor Operativo, Tendencias.
- Datos reales desde daily_kpi, sesiones y eventos; sin mocks en Perfil ni DailyOperativeReport.

### Estabilidad y telemetría
- Sesiones y eventos de estabilidad; filtros por vehículo, fecha, parque.
- Telemetría v2 (CAN/GPS); mapas y alarmas configurables.
- Eventos críticos (GRAVE/critical) disparan notificaciones in-app a usuarios de la organización.

### Notificaciones
- Centro de notificaciones en header (badge, lista, marcar como leída).
- API: GET /api/notifications, PATCH /api/notifications/:id/read.

### Tendencias y reportes
- GET /api/trends/kpis?period=30|90|365 desde daily_kpi.
- Tab Tendencias en Dashboard con gráficas Recharts.
- Exportación PDF en 1 clic desde Panel, sesiones e IA (según módulo).

### Menú ADMIN (6 bloques MVP)
- Vehículos, Geofences, Usuarios/Org, Ingesta, Diagnóstico, Reportes.
- Config. Sistema (/admin), Observabilidad, Base de Conocimiento, etc.

### Operaciones e ingesta
- Subida de archivos (formulario / FTP); extracción de ID de archivo; creación de vehículo si no existe.
- Ingesta automática; estado visible en frontend.

### Observabilidad y salud
- GET /health y GET /api/health (DB, disk, uptime; Redis si REDIS_URL).
- Logs estructurados (requestId, organizationId, userId, durationMs); LOG_JSON para consola.

### API documentada (Mes 6)
- Swagger UI en **http://localhost:9998/api-docs/** (con barra final). GET /api-docs redirige con 301 a /api-docs/. Spec OpenAPI 3.0; 30+ endpoints documentados (auth, dashboard, stability, vehicles, notifications, trends, kpis, reports, etc.).

### Backup y restauración
- Backup desde Windows: `scripts\backup\backup-bbdd-desde-windows.ps1` (y opción -Comprimir).
- Restauración en Docker: `scripts\backup\restore-backup-en-docker.ps1` (Windows) o `.sh` (Linux).
- Documentación: `docs/INFRAESTRUCTURA/BACKUP-RESTAURACION-BD.md`.

### Tests E2E
- 10 flujos críticos (login, dashboard, sesiones, visor, upload, admin, filtros, tenant, export, navegación protegida). Playwright; script: `npm run test:e2e:critical` (frontend en 5174, backend en 9998).

---

## Qué está oculto o deshabilitado

- Rutas o pantallas FAKE/PARCIAL ocultas del menú hasta que estén listas (accesibles por URL si existen): por ejemplo /admin (página existe pero en HIDE_MENU_PATHS en versiones anteriores; revisar Navigation.tsx para lista actual).
- Módulos de emergencias (Bomberos Madrid) desactivados según reglas del proyecto: emergency dashboard, emergency reports, intelligent alerts (la info se refleja en KPIs).
- Algunas rutas de procesamiento o costes operativos comentadas o no montadas.

---

## Qué falta o es pendiente conocido

- Completar auditoría de dependencias (npm audit) y tratar vulnerabilidades altas si se exige.
- En build de producción: copiar `backend/src/openapi.json` a `dist/src/` para que Swagger UI funcione al ejecutar desde dist (en dev con ts-node funciona desde src).
- Ampliar documentación OpenAPI con más endpoints y ejemplos de request/response si se requiere integración externa.
- Restore en entorno limpio: verificación formal (ej. script o checklist) de que tras restaurar un backup en una BD vacía la app arranca y los datos son coherentes; documentado el procedimiento en BACKUP-RESTAURACION-BD.md.

---

## Comandos de verificación rápida (Mes 6)

```powershell
# Swagger UI (URL correcta: http://localhost:9998/api-docs/ ; /api-docs redirige a /api-docs/)
curl -s -o Nul -w "%{http_code}" http://localhost:9998/api-docs/
# Esperado: 200

# Rate limit (11+ POST a /api/auth/register en 15 min → 429)

# Backup
.\scripts\backup\backup-bbdd-desde-windows.ps1 -Comprimir

# Restore (desde raíz)
.\scripts\backup\restore-backup-en-docker.ps1 .\backups\dobacksoft_backup_YYYYMMDD_HHMMSS.sql.gz
```

---

**Cierre Mes 6:** M6-1 (Swagger), M6-2 (rate limit auth), M6-3 (backup/restore documentado + este documento de cierre). Documento único de cierre: `docs/00-GENERAL/MES6-CIERRE-SISTEMA.md`.
