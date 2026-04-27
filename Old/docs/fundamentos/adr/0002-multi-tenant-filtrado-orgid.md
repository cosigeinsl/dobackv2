# ADR-0002: Multi-tenant por filtrado de `orgId` (no multi-schema)

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El sistema debe dar servicio simultáneo a múltiples organizaciones (tenants) con aislamiento estricto de datos. Esta es **la invariante más crítica** del sistema: una brecha compromete a la vez la confianza operativa de todas las organizaciones cliente.

Hay tres patrones clásicos de multi-tenancy en sistemas SaaS:

1. **Database-per-tenant**: cada organización en su propia BD
2. **Schema-per-tenant**: cada organización en su propio schema dentro de la misma BD
3. **Shared-database shared-schema con filtrado**: todas las organizaciones en las mismas tablas, filtrado por columna `organizationId`

## Decisión

Adoptar el patrón **shared-database shared-schema con filtrado por `organizationId`**. Cada entidad de negocio (vehículos, sesiones, eventos, geocercas, etc.) tiene clave foránea a `Organization`, y todas las consultas se filtran por esa columna a nivel de aplicación mediante el middleware `requireOrg`.

Protección adicional:
- `req.orgId` se resuelve en un único sitio (`backend/src/middleware/requireOrg.ts`)
- Ningún controlador o servicio lee `req.query.organizationId` o `req.body.organizationId` en lógica de negocio
- Las pruebas `multitenancy.unit.test.ts` y `multitenancy.integration.test.ts` verifican la invariante y están diseñadas para fallar ante cualquier regresión

## Alternativas consideradas

- **Database-per-tenant**: Aislamiento máximo, coste operativo prohibitivo. Con N organizaciones tendríamos N bases que mantener, migrar y respaldar. Descartado por operabilidad.
- **Schema-per-tenant**: Aislamiento fuerte sin el coste operativo del anterior. Contras: Prisma no gestiona multi-schema de forma natural, requiere `SET search_path` por conexión y complicaría el pool de conexiones; migraciones se multiplican por N. Descartado por complejidad.
- **Row-Level Security de PostgreSQL** (complementaria): Delegar el filtrado a la BD. Habría sido una capa adicional de defensa pero introduce acoplamiento fuerte al SGBD y dificulta el debugging. Descartado por ahora, reabierto si las auditorías futuras lo exigen.

## Consecuencias

### Positivas

- Un único schema, una única base, una única migración. Simplicidad operativa total
- Una sola conexión pool que sirve a todas las organizaciones
- Reportes cross-tenant son triviales para administradores (ADMIN)
- Respaldos simples: un único `pg_dump`

### Negativas

- **El aislamiento depende íntegramente del código**: un `findMany()` sin `where: { organizationId }` filtra mal en silencio. Esto es lo que motiva la doble cobertura de tests de tenancy
- Rendimiento: si una organización tiene volúmenes enormes, el rendimiento de consultas para el resto puede verse afectado (requiere índices adecuados sobre `organizationId`)
- Mayor riesgo de auditoría si se exige demostrar aislamiento ante regulador: hay que mostrar el código en lugar de apuntar a un schema separado

### Seguimiento

- Revisar cada 3 meses el coverage de las pruebas de tenancy
- Si el volumen de datos de una organización individual se vuelve dominante, considerar particionado por `organizationId` a nivel PostgreSQL
- Si aparece requisito normativo estricto (p. ej. datos sanitarios federados), reabrir la decisión hacia schema-per-tenant

## Referencias

- Middleware: [`backend/src/middleware/requireOrg.ts`](../../../backend/src/middleware/requireOrg.ts)
- Tests: `backend/src/__tests__/unit/multitenancy.unit.test.ts`, `backend/src/__tests__/integration/multitenancy.integration.test.ts`
- Convenciones: [`CLAUDE.md`](../../../CLAUDE.md) (sección Multi-tenant)
- Referencia académica: Bezemer & Zaidman (2010), "Multi-tenant SaaS applications: maintenance dream or nightmare?"
