# ADR-0009: BullMQ para procesamiento asíncrono

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El procesamiento de una sesión —parser CAN+GPS, map-matching vía Valhalla, ejecución del pipeline de detectors, cálculo de KPIs— puede durar desde segundos hasta varios minutos según el tamaño de la sesión. Este tiempo es incompatible con la respuesta síncrona esperada por el cliente HTTP de una petición POST.

Requisitos del sistema de procesamiento asíncrono:
1. Desacoplar la ingesta (respuesta HTTP inmediata) del análisis (ejecución diferida)
2. Capacidad de reintentos con backoff ante fallos transitorios
3. Jobs programados (tareas recurrentes: mantenimiento, cálculos nocturnos)
4. Observabilidad del estado de la cola (tamaño, jobs fallidos, latencias)
5. Escalabilidad horizontal: añadir workers sin cambiar código de aplicación

## Decisión

Adoptar **BullMQ 5.x** como sistema de colas, apoyado en la misma instancia Redis descrita en ADR-0005. Los jobs son creados por los controladores de ingesta y consumidos por workers independientes que ejecutan el pipeline sobre la sesión encolada.

## Alternativas consideradas

- **Bull (predecesor)**: BullMQ es su sucesor oficial con tipado TypeScript mejorado, arquitectura más moderna y API más limpia. No había razón para elegir el antecesor.
- **Agenda (MongoDB)**: Requeriría añadir MongoDB al stack solo para esto. Descartado por sobrecarga operativa.
- **graphile-worker (PostgreSQL-native)**: Pros: reutiliza la misma BD, transaccionalmente consistente con los datos. Contras: al momento de la decisión, BullMQ tenía ecosistema y madurez superiores; el rendimiento de PostgreSQL como backend de colas no es igual al de Redis bajo carga.
- **Kue**: Abandonado.
- **Procesamiento asíncrono sin cola explícita** (p. ej. `setImmediate`, `worker_threads`): Contras: sin persistencia ante reinicio del backend; jobs perdidos si falla el proceso; sin retry nativo; sin observabilidad.
- **Servicio externo dedicado** (AWS SQS, Google Cloud Tasks): Contras: dependencia de proveedor, coste recurrente, latencia de red.

## Consecuencias

### Positivas

- **Persistencia ante reinicios**: jobs sobreviven al reinicio del backend (AOF de Redis)
- **Reintentos con backoff exponencial**: errores transitorios se reintentan automáticamente
- **Jobs programados**: tareas recurrentes (ej. cálculos de KPIs nocturnos) se manejan con `repeat`
- **Observabilidad incorporada**: API para consultar colas, jobs en progreso, fallidos, completados
- **Escalado horizontal trivial**: añadir workers conectados a la misma cola Redis
- **Tipado TypeScript de jobs**: data y result tipados extremo a extremo

### Negativas

- **Acoplamiento a Redis**: sin Redis, sin colas
- **Requiere disciplina**: los jobs deben ser idempotentes (un job reintenado tras fallo parcial no debe corromper datos)
- **Memory footprint de Redis crece con colas grandes**: si un job grande se acumula, el límite de 256 MB de Redis se convierte en cuello de botella (ver seguimiento en ADR-0005)

### Seguimiento

- Monitorizar profundidad máxima de cola. Si crece sin consumirse, workers insuficientes
- Tasa de jobs fallidos: debe estar por debajo de umbral definido (hoy sin cuantificar; pendiente definir SLI)
- Latencia p95 encolado→inicio: señal de saturación de workers

## Referencias

- Dependencia: `bullmq: ^5.71.1` en [`backend/package.json`](../../../backend/package.json)
- Configuración de colas: pendiente centralizar en documento específico
- Workers: procesan en el mismo contenedor backend (por ahora); escalado horizontal queda como línea futura (§5.6.4 del TFG)
