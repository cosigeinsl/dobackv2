# Principios de calidad — DobackSoft (StabilSafe V3)

**Propósito:** Criterios que una auditoría de codebase (p. ej. ln-620) debe considerar. Detalle en [AGENTS.md](../../AGENTS.md) y reglas de usuario.

## Arquitectura y organización

- Multi-tenant: datos filtrados por organización; handlers usan solo `req.orgId`.
- Auth: `authenticate` + `requireOrg` en rutas protegidas; no `requireAuth` legacy.
- Menú V3 fijo: Panel, Estabilidad, Telemetría, IA, Geofences, Operaciones, Reportes, Admin, Base Conocimiento, Mi Cuenta. No añadir módulos fuera.
- Roles: ADMIN (acceso total), MANAGER (solo su org). No exponer datos entre organizaciones.

## Código y configuración

- URLs y API: siempre desde `frontend/src/config/api.ts`; nunca hardcodear.
- Logging: usar `logger` (utils/logger); nunca `console.log` en código de producto.
- TypeScript estricto; evitar `any` sin justificación.
- Inicio: único con `iniciar.ps1`; puertos 9998 (backend) y 5174 (frontend) fijos.

## Flujo de valor

- Subida → Procesamiento → Visualización → Comparación → Exportación PDF en 1 clic.
- Comparadores: solo entre sesiones de estabilidad o solo CAN/GPS en Telemetría.

## Seguridad y cumplimiento

- Endpoints públicos: login, register, refresh-token, health. Resto detrás de auth.
- Rate limiting en `/api/auth`; filtrado por organización en todos los datos.

## Definition of Done (por cambio)

- `tsc` sin errores en backend/frontend según lo tocado.
- Sin secretos ni URLs sensibles en repo.
- Health 200 en backend.
- Migraciones Prisma en estado limpio si se toca schema.
