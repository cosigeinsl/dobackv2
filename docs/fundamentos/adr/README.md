# Architecture Decision Records (ADRs)

> Registro retroactivo de las decisiones arquitectónicas clave del proyecto. Cada ADR captura qué se decidió, por qué, qué alternativas se descartaron y qué consecuencias aceptamos.

**Principio:** una vez aceptado, un ADR es **inmutable**. Si la decisión cambia en el futuro, se crea un nuevo ADR que supersede al anterior (marcando el antiguo con `Superseded por ADR-YYYY`).

## Formato

Basado en [MADR](https://adr.github.io/madr/) simplificado. Ver [`0000-template.md`](./0000-template.md).

## Estados posibles

- **Propuesto** — en discusión, no aplicado todavía
- **Aceptado** — decisión vigente
- **Deprecated** — abandonado sin reemplazo directo
- **Superseded por ADR-YYYY** — reemplazado por otro ADR

## Índice de ADRs

| # | Título | Estado |
|---|--------|--------|
| [0001](./0001-prisma-orm.md) | Prisma como ORM | Aceptado |
| [0002](./0002-multi-tenant-filtrado-orgid.md) | Multi-tenant por filtrado de `orgId` (no multi-schema) | Aceptado |
| [0003](./0003-valhalla-map-matching.md) | Valhalla para map-matching | Aceptado |
| [0004](./0004-pgvector-en-postgres.md) | pgvector en PostgreSQL (no almacén vectorial separado) | Aceptado |
| [0005](./0005-redis-doble-rol.md) | Redis en doble rol: cache + colas | Aceptado |
| [0006](./0006-express-sobre-alternativas.md) | Express sobre NestJS y Fastify | Aceptado |
| [0007](./0007-typescript-end-to-end.md) | TypeScript extremo a extremo | Aceptado |
| [0008](./0008-spa-sin-ssr.md) | SPA React sin renderizado en servidor | Aceptado |
| [0009](./0009-bullmq-procesamiento-asincrono.md) | BullMQ para procesamiento asíncrono | Aceptado |
| [0010](./0010-metodologia-auditoria-5-fases.md) | Metodología propia de auditoría en 5 fases | Aceptado |
| [0011](./0011-subsistema-formacion-desacoplado.md) | Subsistema de formación con autenticación independiente | Aceptado |
| [0012](./0012-jwt-httponly-cookies.md) | JWT en cookies HttpOnly (no localStorage) | Aceptado |
| [0013](./0013-encapsulacion-llm-en-backend.md) | Cliente LLM encapsulado en backend | Aceptado |
| [0014](./0014-coeficientes-k-calculo-sif.md) | Destino de los coeficientes `k1..k4` — Opción B (eliminar) | Aceptado — **ejecutado 2026-04-16** |
| [0015](./0015-subsistema-experimental-detectores.md) | Destino del subsistema experimental — Opción A (eliminar) | Aceptado — ejecutado 2026-04-16 |
| [0016](./0016-eliminar-observability-settings.md) | Eliminar `ObservabilitySettings` del schema | Aceptado — **ejecutado 2026-04-16** (cadena completa FE+BE) |
| [0017](./0017-velocidad-promedio-ponderada-tiempo.md) | `velocidadPromedio` como media ponderada por tiempo | Aceptado — **ejecutado 2026-04-17** |
| [0018](./0018-corroboracion-gps-eventos-estabilidad.md) | Corroboración GPS de eventos de estabilidad | **Propuesto** — pendiente aprobación de dirección |

## Cómo añadir un nuevo ADR

1. Copiar `0000-template.md` con el siguiente número secuencial
2. Rellenar todas las secciones del template
3. Añadir la entrada en la tabla de arriba (estado: **Propuesto**)
4. Discutir/revisar; cuando se acepta → cambiar estado a **Aceptado**
5. Si supersede a uno anterior → marcar el anterior y añadir referencia
