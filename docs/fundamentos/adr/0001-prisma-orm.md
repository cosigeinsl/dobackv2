# ADR-0001: Prisma como ORM

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo de una decisión tomada al inicio del proyecto)
**Autor:** Antonio Hermoso González

## Contexto

El sistema opera sobre PostgreSQL con un modelo de datos amplio (99 entidades) y una invariante crítica de aislamiento multi-tenant. Necesitamos una capa de acceso a datos que:

1. Permita tipado estático extremo a extremo entre schema de BD y código
2. Tenga un sistema de migraciones versionadas integrado en el flujo de despliegue
3. Soporte las extensiones nativas que usamos (PostGIS, pgvector)
4. No se convierta en cuello de botella de rendimiento

## Decisión

Adoptar **Prisma 6.x** como ORM único del backend. El schema maestro vive en `prisma/schema.prisma` (raíz del repo, fuera de `backend/`), como fuente única de verdad desde la que se generan migraciones y cliente tipado.

## Alternativas consideradas

- **TypeORM**: Más maduro en ecosistema Node/TS, decoradores sobre clases. Contras: experiencia de desarrollador inferior en schemas complejos, migraciones menos robustas, performance histórica con muchos joins problemática.
- **Sequelize**: Veterano. Contras: tipado débil en TypeScript (requiere tipings manuales); API más verbose; menos integración con el flujo actual.
- **Knex + type-guards manuales**: Control total, ligereza máxima. Contras: perdemos tipado automático, las migraciones las tendríamos que gestionar aparte y a mano, escribiríamos mucho código repetitivo.
- **Drizzle ORM**: Alternativa moderna. Contras (al momento de la decisión): menos maduro, ecosistema en crecimiento, incertidumbre sobre estabilidad a medio plazo.

## Consecuencias

### Positivas

- Schema único que genera migraciones Y cliente tipado → detecta errores en tiempo de compilación
- Migraciones integradas en el flujo de despliegue (`prisma migrate`)
- DX excepcional: autocompletado completo de entidades y relaciones
- Soporte nativo para extensiones raw de PostgreSQL (hay `queryRaw` cuando hace falta)

### Negativas

- Bloqueo con PostgreSQL como motor: migrar a otro SGBD implica reescritura importante
- Generación del cliente requiere un paso explícito (`prisma:generate`) después de cada cambio
- Para consultas muy complejas (agregados especializados, geoespaciales PostGIS) hay que recurrir a `queryRaw`, perdiendo el tipado
- Overhead del cliente generado no es despreciable en arranque en frío

### Seguimiento

- Observar tiempos de `prisma:generate` en CI — si crece por encima de 30 s, optimizar
- Monitorizar si la proporción de `queryRaw` vs queries tipadas crece (señal de que el modelo se ha vuelto hostil al ORM)

## Referencias

- Schema maestro: [`prisma/schema.prisma`](../../../prisma/schema.prisma)
- Conexión: [`backend/src/config/database.ts`](../../../backend/src/config/database.ts)
