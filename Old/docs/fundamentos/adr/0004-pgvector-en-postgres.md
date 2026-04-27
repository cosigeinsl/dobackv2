# ADR-0004: pgvector en PostgreSQL (no almacén vectorial separado)

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El subsistema FleetMind implementa un patrón RAG (Retrieval-Augmented Generation) sobre los datos operativos de cada organización. Este patrón requiere:

1. Almacenar embeddings vectoriales de documentos y eventos
2. Realizar búsqueda por similitud semántica (distancia en espacio vectorial) ante una consulta
3. Preservar el aislamiento multi-tenant del contenido indexado

La pregunta es: ¿almacén vectorial dedicado o extensión de PostgreSQL?

## Decisión

Utilizar la extensión **pgvector** dentro de la misma instancia de PostgreSQL que sirve el resto del modelo de datos. Los embeddings se almacenan en tablas relacionales con columna `vector`, y las búsquedas por similitud utilizan los operadores de distancia que pgvector añade.

## Alternativas consideradas

- **Pinecone**: Almacén vectorial SaaS dedicado, rendimiento líder. Contras: coste recurrente, dependencia externa, datos fuera del perímetro propio, complejidad operativa añadida (un sistema más que gestionar).
- **Weaviate (autohospedado)**: Código abierto. Contras: otro servicio en el stack, otro esquema que mantener, otro backup que gestionar.
- **Qdrant (autohospedado)**: Similar a Weaviate. Mismos contras.
- **Elasticsearch con vector search**: Ya muy usado en la industria. Contras: perfil de memoria elevado, complejidad operativa fuerte. Para nuestro volumen actual es sobreingeniería.

## Consecuencias

### Positivas

- **Un solo sistema de almacenamiento**: el mismo backup de PostgreSQL preserva también los embeddings
- **Transacciones entre datos relacionales y vectoriales**: podemos indexar un documento y marcar su estado en la misma transacción
- **Filtrado combinado sencillo**: "vectores más próximos a X DONDE `organizationId = Y`" es una query SQL directa, no requiere coordinación entre dos sistemas
- Coste cero adicional (extensión ya incluida en la imagen de Postgres que construimos)

### Negativas

- **Rendimiento**: para volúmenes masivos (millones de vectores por organización), un almacén dedicado optimizado para HNSW o IVF-Flat sería más eficiente. Aceptamos este límite mientras el volumen por organización individual no lo justifique
- **Crecimiento del tamaño de la BD**: los embeddings ocupan espacio considerable. Requiere vigilar el crecimiento de las tablas vectoriales
- **Dependencia de que la imagen Postgres incluya pgvector**: el `Dockerfile` del servicio `db` la compila e instala explícitamente

### Seguimiento

- Medir latencia de búsqueda vectorial por percentiles (p50, p95, p99). Si p95 supera umbral definido, considerar migración a almacén especializado
- Observar ratio tamaño-embeddings / tamaño-relacional. Si los embeddings ocupan más del 50% de la BD, extraer a sistema separado
- Auditar periódicamente que el filtrado por `organizationId` se aplica antes del `ORDER BY` de distancia (no después), para preservar el aislamiento

## Referencias

- Imagen Postgres custom con pgvector: `config/docker/postgres/Dockerfile`
- Inicialización: `config/docker/postgres/init-pgvector.sql`
- Servicios relacionados: `backend/src/__tests__/fleetmind/` (pruebas)
- Documentación pgvector: https://github.com/pgvector/pgvector
