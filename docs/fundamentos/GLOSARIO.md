# Glosario técnico del dominio — DobackSoft StabilSafe

> Definición única de los términos utilizados en el proyecto. Si un término no está aquí, debería añadirse. Si un término aparece con significado distinto en otro documento, este glosario manda.

**Fecha última revisión:** 2026-04-16

---

## Entidades de dominio

**Organización (`Organization`)** — Cliente del sistema en modelo multi-tenant. Raíz del árbol de datos: todas las entidades de negocio están vinculadas por clave foránea a una organización. El aislamiento de datos entre organizaciones es la invariante más crítica del sistema.

**Parque (`Park`)** — Agrupación lógica de vehículos dentro de una organización. Permite análisis agregados por grupo (p. ej. "parque móvil A de bomberos"). Opcional: un vehículo puede o no pertenecer a un parque.

**Vehículo (`Vehicle`)** — Unidad individual monitorizada. Pertenece a una organización y opcionalmente a un parque. Lleva identificadores internos y externos (matrícula, código interno).

**Sesión (`Session`)** — Unidad atómica de telemetría cargada. Un fichero de sesión representa un periodo de actividad de un vehículo (p. ej. un turno, una ruta completa). Contiene medidas CAN y GPS correlacionadas temporalmente.

**Medición CAN (`CanMeasurement`)** — Registro puntual de una variable del bus CAN (velocidad, RPM, aceleraciones, ángulos de giro, etc.) con marca temporal.

**Medición GPS (`GpsMeasurement`)** — Punto GPS con marca temporal: latitud, longitud, velocidad calculada, rumbo, precisión.

**Medición de estabilidad (`StabilityMeasurement`)** — Valor puntual del índice de estabilidad calculado en un instante dado a partir de las señales CAN y GPS correlacionadas.

**Evento (`Event`)** — Detección de un fenómeno relevante en una sesión. Tipos principales: impacto, pendiente anómala, exceso de velocidad contextual, evento compuesto. Cada evento tiene severidad y referencias espacio-temporales.

**Evento compuesto (`CompoundEvent`)** — Evento detectado mediante la correlación de varias señales simples (ej.: pendiente anómala + exceso de velocidad + variación brusca de ángulo). Ver `CompoundEventDetector`.

**Geocerca (`Geofence`)** — Geometría poligonal definida sobre cartografía, almacenada en PostGIS con índice espacial. Permite detectar interacciones vehículo-zona.

**Regla de geocerca (`GeofenceRule`)** — Criterio asociado a una geocerca que dispara un evento: tipo entrada, salida, permanencia prolongada, velocidad máxima contextual dentro de la zona.

**KPI (indicador clave de rendimiento)** — Valor agregado calculado a distintos niveles (organización, parque, vehículo, sesión) y ventanas temporales (diaria, semanal, mensual). El sistema incluye KPIs básicos y una variante avanzada (`AdvancedVehicleKPI`) que incorpora dimensiones contextuales.

**Alerta (`Alert`)** — Notificación generada ante un evento o umbral. Soporta escalado configurable: notificación inicial → recordatorio → destinatario secundario.

**Reporte (`Report`)** — Documento generado (PDF, Excel, CSV, DOCX) sobre las fuentes analíticas. Tipos: sesión individual, comparativo de flota, por geocerca, emergencias, formación.

## Actores y roles

**`UserRole`** — Enumeración con los roles operativos del sistema principal:
- `ADMIN` — acceso transversal a todas las organizaciones, configuración del sistema
- `MANAGER` — operación plena sobre UNA organización
- `USER` — consulta de dashboards y datos de SU organización
- (El rol FORMACIÓN NO pertenece a esta enumeración; ver abajo)

**Actor de formación** — Usuario del subsistema de formación (ver §8.1 de FUNDAMENTOS). Autenticación independiente (`training_token` JWT propio), desacoplado del sistema principal. Roles internos: Instructor, Alumno, Administrador de formación.

## Autenticación y autorización

**`authenticate`** — Middleware que verifica el token JWT del usuario y enriquece `req.user`. Todas las rutas protegidas lo incluyen.

**`requireOrg`** — Middleware que resuelve la organización activa de la petición (`req.orgId`). **Invariante crítica**: sin este middleware, no hay garantía de aislamiento multi-tenant.

**`requireRole`** — Middleware componible que verifica que el usuario tiene un rol permitido.

**`requireFormacion` / `requireFormacionCompleta`** — Middlewares específicos del subsistema de formación.

**JWT principal** — Token firmado con `JWT_SECRET`. Incluye identificador de usuario y organización. Vida útil acotada.

**Refresh token** — Token independiente firmado con `JWT_REFRESH_SECRET`, con vida útil superior. Permite renovar JWTs principales sin reautenticación.

**`training_token`** — JWT propio del subsistema de formación, firmado con secreto distinto. No interoperable con el JWT del sistema principal.

## Pipeline de procesamiento

**Ingesta** — Fase inicial: el sistema recibe un fichero de sesión vía API multipart, valida integridad y persiste en BD con estado `PENDING`.

**Job** — Unidad de trabajo encolada en BullMQ (Redis) asociada a una sesión. Un worker la tomará asíncronamente.

**Worker** — Proceso independiente que consume jobs de la cola y ejecuta el pipeline de detección sobre la sesión correspondiente.

**Map-matching** — Proceso de alinear una traza GPS con el grafo vial real para obtener la calle concreta por la que pasó el vehículo en cada instante. Implementado mediante el servicio externo Valhalla con tiles OSM.

**Motor local de límites** — Mecanismo de contingencia ante indisponibilidad de Valhalla. Usa datos OpenStreetMap preimportados (via `osm-pbf-parser`) para estimar límites de velocidad.

**Detector** — Módulo del pipeline que identifica un tipo concreto de evento. Principales:
- `ImpactDetector` — impactos a partir de acelerómetro
- `SlopeDetector` — pendientes anómalas
- `EventDetectorWithGPS` — eventos basados en contexto vial (excesos de velocidad, etc.)
- `CompoundEventDetector` — correlaciona salidas de otros detectores
- `AdvancedEventDetector` — orquestador del pipeline

**Golden test** — Prueba de regresión que compara la salida actual de un componente contra una salida de referencia previamente aceptada. `StabilityProcessor.golden.test.ts` protege la semántica del procesador central.

**Índice de estabilidad (SI)** — Valor numérico que cuantifica el comportamiento dinámico del vehículo en un instante o periodo. Normalizado mediante `siNormalization` (ver test unitario correspondiente).

**Pipeline audit trail** — Registro de trazabilidad de cada job: estados, reintentos, motivos de error. Esencial para diagnóstico de ingestas fallidas.

## Infraestructura y operación

**Tenant** — Sinónimo de organización en contexto multi-tenant (ver `Organization`).

**Multi-tenancy** — Modelo en el que varias organizaciones (tenants) comparten una misma instancia de software, con aislamiento garantizado de sus datos.

**Healthcheck** — Comprobación periódica que Docker ejecuta contra cada servicio para verificar su disponibilidad. Un healthcheck fallido dispara reinicio automático.

**Loopback** — Interfaz de red `127.0.0.1`. En producción todos los servicios del stack escuchan solo aquí; el acceso externo es mediante proxy TLS.

**pg_dump diario** — Volcado comprimido de la base de datos ejecutado todos los días a las 03:00 UTC por el servicio `db-backup`. Retención de 7 días.

## Subsistema de IA (FleetMind)

**RAG (Retrieval-Augmented Generation)** — Patrón de aplicación de LLMs en el que la generación de respuestas se apoya en un paso previo de recuperación de contexto relevante desde una base documental indexada.

**Embedding** — Representación vectorial de un fragmento de texto, utilizada para búsqueda semántica en pgvector.

**Chunk** — Fragmento de un documento resultado de aplicar `ChunkingService`. Unidad mínima de indexación para RAG.

**pgvector** — Extensión de PostgreSQL que añade tipos y operadores para almacenar y consultar vectores. Utilizada como almacén vectorial del subsistema FleetMind.

**AlertScoring** — Puntuación asistida por IA aplicada a alertas (capa opcional, RF-ALT-02).

## Auditoría interna

**Metodología 5-fases** — Proceso interno de auditoría con etapas estructuradas:
1. **BASELINE** — establecimiento de línea base del sistema
2. **FINDINGS** — identificación numerada de hallazgos
3. **CLOSURE PLAN** — plan de cierre con tareas atómicas
4. **DELTA REPORT** — informe delta de cambios realizados
5. **JUDGMENT DAY** — juicio final sobre cierre efectivo de hallazgos

**Auditoría v9-v12** — Las cuatro auditorías mayores completadas entre marzo y abril de 2026. Documentadas en `docs/CALIDAD/AUDIT-v9-CLOSABLE`, `AUDIT-v10-FULL`, `AUDIT-v11-FULL`, `AUDIT-v12-FULL`.

**Regla boy scout** — Principio aplicado a la absorción de deuda técnica: "al tocar un módulo por razones funcionales, dejarlo ligeramente mejor que como se encontró". Alternativa a los sprints dedicados a deuda técnica.

## Términos normativos y académicos

**TFG / TFT** — Trabajo Fin de Grado / Trabajo Fin de Titulación. En el contexto UNIPRO se utiliza TFT.

**Línea 1** — Línea temática de Ingeniería del Software definida por la guía de TFT de UNIPRO. Establece la estructura obligatoria del capítulo de desarrollo específico.

**ADR (Architecture Decision Record)** — Documento breve que registra una decisión arquitectónica: contexto, decisión tomada, alternativas consideradas y consecuencias. Formato estándar en la carpeta `adr/`.

---

## Términos a añadir (pendiente)

Esta sección lista términos que deberían entrar al glosario con próxima iteración:

- Confirmación de evento / estado de confirmación (ver `computeConfirmationStatus`)
- Corredor / corridor engine (ver `CorridorEngine`)
- Hotspot (ver `HotspotClusteringService`)
- Lens / lente (ver `LensService`, `LensVersioningService`)
- Sesión de misión / DailyMission (ver `DailyMissionAnalyzer`)
- Operational key (ver `OperationalKey`, `migrateOperationalKeys`)
- Segment consistency (ver `segmentConsistencyResolver`)
- Contextual severity (ver `contextualSeverityAdjuster`)
- Plasma (BD de producción con datos reales, mencionada en tests *-plasma)
- FleetMind (nombre comercial del subsistema de IA)
- StabilSafe (nombre comercial del producto completo)
