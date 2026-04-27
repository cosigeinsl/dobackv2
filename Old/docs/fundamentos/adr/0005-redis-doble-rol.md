# ADR-0005: Redis en doble rol: cache + colas

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El sistema necesita dos piezas de infraestructura en memoria:

1. **Caché de consultas frecuentes** (KPIs precalculados, geocercas activas, configuraciones de usuario) para reducir la carga sobre PostgreSQL
2. **Sistema de colas** para desacoplar la ingesta del procesamiento asíncrono (ver ADR-0009 sobre BullMQ)

La cuestión: ¿un único Redis que sirve a ambos usos, o dos instancias separadas?

## Decisión

Utilizar **una única instancia de Redis** para ambos roles: caché de aplicación (vía `ioredis`) y backend de colas (vía BullMQ). La instancia está dimensionada con 256 MB de memoria máxima y política de expulsión `allkeys-lru`.

Mitigación del riesgo de interferencia entre roles:
- Las claves de caché y de colas usan prefijos distintos (BullMQ usa su propio prefijo `bull:`)
- La política LRU prioriza mantener las claves activas; si el sistema se queda sin memoria, las claves de caché menos accedidas se expulsan primero (los jobs de BullMQ tienen vida corta por diseño)

## Alternativas consideradas

- **Dos instancias Redis independientes**: Aislamiento total entre cache y colas. Contras: doble coste de infraestructura (dos contenedores, dos puertos, dos passwords), dos puntos de fallo, más complejidad operativa para un volumen que no lo exige.
- **Memcached para cache + Redis para colas**: Memcached es más eficiente en memoria para cache puro. Contras: dos sistemas que mantener; Memcached no persiste ante reinicio; el grado de simplificación que buscamos perder se perdería.
- **PostgreSQL como cache (sin Redis)**: Eliminar Redis del stack. Contras: imposible para colas (BullMQ requiere Redis); el cache en PostgreSQL introduciría más carga precisamente donde queremos reducirla.

## Consecuencias

### Positivas

- **Un solo servicio en el stack** (una imagen, un healthcheck, una password, un puerto)
- Dimensionado compartido: la memoria asignada se reparte dinámicamente entre cache y colas según demanda
- Configuración minimalista: `redis:7-alpine` + `requirepass` + políticas LRU

### Negativas

- **Riesgo de interferencia**: una sobrecarga de uno de los dos usos puede degradar al otro. Mitigado por el límite de 256 MB y la política LRU, pero debe vigilarse
- **Autenticación única**: ambas capas comparten la misma password. Una rotación de password afecta a los dos usos simultáneamente
- **Persistencia**: `appendonly yes` activa AOF, lo que da cierta durabilidad a los jobs encolados ante reinicio. A costa de disco e I/O

### Seguimiento

- Monitorizar `used_memory` de Redis: si alcanza el 80% de `maxmemory` de forma sostenida, evaluar ampliar el límite o separar instancias
- Observar si las expulsiones LRU están evictando claves de BullMQ (no debería ocurrir si los jobs viven poco; si ocurre, hay que separar instancias)
- Tiempos medios de encolado/desencolado de BullMQ como métrica proxy

## Referencias

- Configuración del servicio: [`docker-compose.yml`](../../../docker-compose.yml) (servicio `redis`)
- Clientes: `ioredis` (cache) + `bullmq` (colas)
- Política: `maxmemory 256mb`, `maxmemory-policy allkeys-lru`, `appendonly yes`
