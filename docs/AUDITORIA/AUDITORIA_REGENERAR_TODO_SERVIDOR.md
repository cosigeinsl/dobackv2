# Auditoría exhaustiva: "Regenerar todo servidor"

**Fecha:** 2026-03-13  
**Objetivo:** Documentar todo lo que hace el botón "Regenerar todo servidor" en la ingesta automática, para un reporte extremo antes de ejecutarlo.

---

## 1. Resumen ejecutivo

El botón **"Regenerar todo servidor"** no rehace la ingesta cruda ni recrea sesiones base. Su función es **reconstruir datos derivados** a partir de datos ya existentes en base de datos.

**Afecta principalmente a:**
- segmentos operacionales
- eventos de estabilidad
- eventos de geocerca
- distancia casada por sesión
- violaciones de velocidad
- KPIs diarios por vehículo

**La operación:**
- responde inmediatamente por API y sigue en segundo plano
- **no es atómica de extremo a extremo**
- puede dejar estado parcialmente regenerado si falla a mitad
- depende de la existencia y calidad de GPS, estabilidad y rotativo
- aplica filtros duros que excluyen datos sin GPS correlable o fuera del rango geográfico configurado
- con `fromDate` solo limita parte del pipeline; **los KPIs se recalculan para toda la organización**

> **No es una regeneración global atómica; es una reconstrucción escalonada de tablas derivadas, con alcance parcialmente filtrado por fecha pero con recálculo global de KPIs.**

| Aspecto | Valor |
|---------|-------|
| **Endpoint** | `POST /api/ingestion/regenerate-all` |
| **Body** | `{ fromDate?: "YYYY-MM-DD" }` (opcional) |
| **Permisos** | ADMIN o MANAGER con email `ahermoso@rugexport.de` |
| **Ejecución** | Segundo plano (setImmediate); respuesta inmediata |
| **Pasos** | 5 (Preflight → Datos sesiones → Violaciones → KPIs → Postcheck) |

---

## 2. Controles de seguridad operativa

> **El proceso de regeneración funcional está implementado.** Exclusión mutua por organización implementada (2026-03-13). No consta evidencia de atomicidad global, rollback integral o preservación de revisiones manuales; esos controles deben considerarse **no verificados** hasta inspección directa de código.

---

## 3. Datos que NO se tocan (inmutables)

| Tabla | Origen | Descripción |
|-------|--------|-------------|
| **StabilityMeasurement** | Parseo ESTABILIDAD | Muestras SI, ax, ay, az, roll, pitch, etc. |
| **GpsMeasurement** | Parseo GPS | Puntos GPS, lat, lon, timestamp, speed, satellites |
| **RotativoMeasurement** | Parseo ROTATIVO | Estado ON/OFF del rotativo |
| **Session** (campos base) | UnifiedFileProcessorV2 | id, vehicleId, startTime, endTime, organizationId |
| **IngestionJob** | Escaneo | Jobs de ingesta |

**Conclusión:** Los datos crudos de los archivos (GPS, ESTABILIDAD, ROTATIVO) **no se regeneran**. Solo se procesan y derivan datos secundarios.

---

## 4. Flujo completo (5 pasos)

### Paso 1: Preflight (`preflight-org.js`)

| Verificación | Comportamiento |
|--------------|----------------|
| `Organization.count` | Si 0 → Aborta (FUSE) |
| `Session.count` | Si 0 → Aborta (FUSE) |
| `Vehicle.count` | Solo log |
| `GpsMeasurement.count` | Solo log |

**No modifica datos.**

---

### Paso 2: Regenerar datos sesiones (`regenerar-datos-sesiones.js`)

**Argumentos:** `organizationId --force --skip-violations [--from-date YYYY-MM-DD]`

#### Fase 2.1: Segmentos operacionales

| Operación | Tabla | Acción |
|-----------|-------|--------|
| **DELETE** | `operational_state_segments` | Por sessionId |
| **DELETE** | `operationalKey` | Por sessionId (si existe) |
| **INSERT** | `operational_state_segments` | Nuevos segmentos |

**Fuente de datos:** `GpsMeasurement` + `RotativoMeasurement` + geocercas (PostGIS)

**Lógica:** `OperationalKeyCalculator.generateOperationalSegments()`
- Lee GPS y Rotativo de la sesión
- Correlaciona por timestamp (tolerancia progresiva 10s → 1min → 5min)
- Clasifica segmentos: Clave 0, 1 (Parque), 2 (Emergencia movimiento), 3 (Emergencia parado), 5 (Fuera parque sin rotativo)
- Infiere Clave 3 entre Claves 2 y 5
- Persiste en `operational_state_segments`

**Descarte:** Sesiones sin GPS → 0 segmentos (no se procesan)

---

#### Fase 2.2: Eventos de estabilidad

| Operación | Tabla | Acción |
|-----------|-------|--------|
| **DELETE** | `stability_events` | Por session_id |
| **INSERT** | `stability_events` | Nuevos eventos |

**Fuente de datos:** `StabilityMeasurement` + `GpsMeasurement` + `RotativoMeasurement`

**Lógica:** `EventDetectorWithGPS.detectarYGuardarEventos()`

1. **Correlación:** `DataCorrelationService.correlacionarSesion()`
   - Ventana GPS: ±5 s (`MAX_DIFF_MS = 5000`)
   - Muestras con GPS en ventana → `estabilidadConGPS`
   - Muestras sin GPS → `estabilidadSinGPS` (no se usan para eventos)
   - Filtros: coords 0,0 descartadas; fuera rango España (35–45 lat, -10–5 lon) descartadas

2. **Episodios:** `buildEpisodes(estabilidadConGPS, lens)`
   - `SI_THRESHOLD`: 0.50 (SI < 0.50 = zona de evento)
   - `END_GAP_MS`: 700 ms (gap en zona segura para cerrar episodio)
   - `MAX_EPISODE_MS`: 30 s (cierre forzado si episodio largo)
   - `minSamples`: 3 (episodios con < 3 muestras se descartan)

3. **Descartes:**
   - Episodios con < 3 muestras → descartados
   - Muestras sin GPS en ±5 s → no entran en episodios
   - Muestras fuera rango España → descartadas

4. **Por episodio válido:**
   - Muestra representativa: la del `siMinTs`
   - Severidad: GRAVE (< 0.20), MODERADA (0.20–0.35), LEVE (0.35–0.50)
   - Tipos: RIESGO_VUELCO, VUELCO_INMINENTE, MANIOBRA_BRUSCA, etc.
   - `dedupeKey`: SHA1(sessionId + startTs + endTs + tipoPrimary + version)
   - Upsert: `ON CONFLICT (session_id, dedupeKey) DO UPDATE`

**Campos guardados:** session_id, timestamp, type, severity, lat, lon, speed, interpolatedGPS, rotativoState, keyType, details, dedupeKey, confidence, turn_direction, geog (PostGIS)

---

#### Fase 2.3: GeofenceEvent

| Operación | Tabla | Acción |
|-----------|-------|--------|
| **DELETE** | `GeofenceEvent` | Por sessionId |
| **INSERT** | `GeofenceEvent` | Por cada evento detectado |

**Fuente:** `GpsMeasurement` (puntos GPS)

**Lógica:** `GeofenceDetectorService.detectGeofenceEvents()`
- Puntos GPS dentro/fuera de geocercas
- Eventos: ENTRADA, SALIDA

---

#### Fase 2.4: Session.matcheddistance

| Operación | Tabla | Acción |
|-----------|-------|--------|
| **UPDATE** | `Session` | `matcheddistance` |

**Lógica:** Haversine entre puntos GPS consecutivos
- Filtros: lat 35–45, lon -10–5; satellites ≥ 4; distancia ≤ 10 km entre puntos
- Suma distancias válidas → metros

---

#### Fase 2.5: Violaciones (en este script)

**Con `--skip-violations`:** Omitida. Las violaciones se regeneran en el Paso 3.

---

### Paso 3: Regenerar violaciones de velocidad (`regenerar-violaciones-velocidad.js`)

**Argumentos:** `organizationId --concurrency 2 [--from-date YYYY-MM-DD]`

| Operación | Tabla | Acción |
|-----------|-------|--------|
| **DELETE** | `speed_violations` | Por sessionId (solo sesiones con GPS) |
| **INSERT** | `speed_violations` | Nuevas violaciones |

**Fuente:** `GpsMeasurement` (puntos GPS con velocidad)

**Lógica:** `SpeedViolationPostProcessor.processSessionsWithAdvancedViolations()`
- `detectarEpisodiosSesion()`: episodios donde speed > límite
- `detectarExcesosSesion()`: clasificación por tipo de vía (OSM/Valhalla)
- `agruparPorEpisodios()`: agrupación por episodio
- `computeConfirmationStatusAndReasons()`: estado de confirmación
- `durationConsecutiveIntervalsSeconds`: método G (suma intervalos entre puntos consecutivos)

**Límites:** DGT (Autopista 90, Convencional 80, Urbana 50/30/20, etc.)

**Descarte:** Sesiones sin GPS → no se procesan

---

### Paso 4: Recalcular KPIs (`recalculate-all-kpis.js`)

| Operación | Tabla | Acción |
|-----------|-------|--------|
| **DELETE** | `AdvancedVehicleKPI` | Por organizationId |
| **INSERT** | `AdvancedVehicleKPI` | Por vehículo y fecha |

**Fuente:** `Session`, `stability_events`, `speedViolation`, `operational_state_segments`, `GpsMeasurement`, `GeofenceEvent`

**Lógica:** `AdvancedKPICalculationService.calculateAndStoreDailyKPIs()`
- Agrupa sesiones por vehículo y fecha
- Calcula: tiempo en parque, taller, fuera parque, eventos por severidad, violaciones, km, etc.

---

### Paso 5: Postcheck (`postcheck-org.js`)

| Verificación | Comportamiento |
|--------------|----------------|
| `speedViolation.count` | Log; si GPS>0 y violaciones=0 → WARN |
| `advancedVehicleKPI.count` | Log; si 0 → WARN |
| `Session.matcheddistance` | Log; si <50% tienen distancia → WARN |

**No modifica datos.**

---

### 4.6 Atomicidad

La regeneración **no es una operación atómica global**. Cada paso corre como proceso o script independiente. No hay una transacción que cubra segmentos, eventos, geofence, matcheddistance, violaciones y KPIs.

> **Riesgo:** Si el job falla a mitad, la base de datos puede quedar en estado parcialmente regenerado: por ejemplo, segmentos y eventos regenerados, violaciones a medias, KPIs recalculados con datos parcialmente nuevos y parcialmente viejos. El sistema puede quedar consistente técnicamente a nivel de tabla, pero **inconsistente semánticamente a nivel de negocio**.

> La regeneración no es una operación atómica global. Si el proceso se interrumpe o falla a mitad, la base de datos puede quedar en un estado parcialmente regenerado, con tablas derivadas recalculadas de forma desigual. No existe rollback completo entre fases.

---

### 4.7 Concurrencia y bloqueo

**Implementado (2026-03-13):** Exclusión mutua por organización. Módulo compartido `regenerationLock.ts`:

- **regenerate-all** y **regenerate-events** comparten el lock (por orgId). Si se intenta iniciar una regeneración mientras otra está en curso, el endpoint responde **409 Conflict**.
- El lock se libera en `finally` al terminar (éxito o error).
- **Ingesta automática:** `IngestionService.processPendingJobs` omite grupos cuya organización tiene regeneración en curso. Los jobs de esas orgs permanecen en cola y se procesarán en la siguiente ejecución cuando la regeneración haya terminado. Log: *"Omitiendo N grupos: regeneración en curso para org(s) ..."*

---

## 5. Tablas afectadas (resumen)

| Tabla | Acción | Fase |
|-------|--------|------|
| `operational_state_segments` | DELETE + INSERT | 2.1 |
| `operationalKey` | DELETE | 2.1 |
| `stability_events` | DELETE + INSERT | 2.2 |
| `GeofenceEvent` | DELETE + INSERT | 2.3 |
| `Session.matcheddistance` | UPDATE | 2.4 |
| `speed_violations` | DELETE + INSERT | 3 |
| `AdvancedVehicleKPI` | DELETE + INSERT | 4 |

---

## 5.1 Semántica exacta de borrado por fase

| Tabla | Alcance del DELETE | Notas |
|-------|--------------------|-------|
| **stability_events** | Todos los de la sesión | Sin importar versión de detector ni lente. No hay preservación de eventos "manuales". |
| **speed_violations** | Todos los de la sesión | Incluye `confirmationStatus` y `reasonCodes`; estos se **recalculan** por el algoritmo (`computeConfirmationStatusAndReasons`), no se preservan overrides manuales. No existe UI de confirmación manual en el código actual. |
| **GeofenceEvent** | Todos los de la sesión | Solo eventos auto-generados por `GeofenceDetectorService`. No hay eventos "creados manualmente" en el modelo actual. |
| **AdvancedVehicleKPI** | **Toda la organización** | `fromDate` **no reduce** el alcance del borrado de KPIs. El paso de KPIs hace `deleteMany({ where: { organizationId } })` y reconstruye toda la organización. |

> **Crítico:** `fromDate` no reduce el alcance del borrado de KPIs; el paso de KPIs reconstruye toda la organización.

---

## 5.2 Impacto en datos confirmados o revisados manualmente

**Verificación en código:** Las tablas derivadas regeneradas no exponen actualmente flujos de revisión manual en la UI. El campo `confirmationStatus` de `speed_violations` es **computado** por el algoritmo (`computeConfirmationStatusAndReasons`), no editado por usuarios. No se encontraron endpoints ni componentes que permitan confirmar, rechazar o anotar violaciones manualmente.

> Debe verificarse si las tablas derivadas contienen campos de revisión manual o enriquecimiento posterior. En caso afirmativo, la regeneración podría sobrescribir decisiones humanas previas.

**Estado actual:** No hay evidencia de overrides humanos en las tablas afectadas. Si en el futuro se añaden flags de confirmación manual o comentarios operativos, la regeneración los destruiría.

---

## 6. Descartes y filtros (EventDetectorWithGPS)

| Filtro | Causa | Efecto |
|--------|-------|--------|
| **minSamples < 3** | Episodio con < 3 muestras | Episodio descartado |
| **Sin GPS en ±5 s** | Muestra sin correlación GPS | No entra en episodios |
| **Coords 0,0** | GPS inválido | Muestra descartada |
| **Fuera rango España** | lat ∉ [35,45] o lon ∉ [-10,5] | Muestra descartada |
| **END_GAP_MS 700** | Gap ≥ 700 ms con SI ≥ 0.50 | Cierre de episodio |
| **MAX_EPISODE_MS 30 s** | Episodio ≥ 30 s | Cierre forzado, nuevo episodio |

---

## 7. Descartes y filtros (Violaciones)

| Filtro | Causa | Efecto |
|--------|-------|--------|
| **Sin GPS** | Sesión sin GpsMeasurement | No se procesa |
| **Límite no resuelto** | Sin tipo de vía OSM | Violación puede quedar sin confirmar |
| **Filtros espaciales** | Fuera de zona válida | Punto descartado |

---

## 8. Descartes y filtros (Segmentos)

| Filtro | Causa | Efecto |
|--------|-------|--------|
| **Sin GPS** | Sesión sin GpsMeasurement | 0 segmentos |
| **Sin Rotativo** | Sin RotativoMeasurement | Segmentos sin clave 2/5 |

---

## 9. Descartes y filtros (matcheddistance)

| Filtro | Causa | Efecto |
|--------|-------|--------|
| **lat ∉ [35,45]** | Fuera España | Punto no cuenta |
| **lon ∉ [-10,5]** | Fuera España | Punto no cuenta |
| **satellites < 4** | GPS pobre | Punto no cuenta |
| **distancia > 10 km** | Salto anómalo | Punto no cuenta |

---

## 10. Parámetros clave (no modificables)

| Parámetro | Valor | Ubicación |
|-----------|-------|-----------|
| SI_THRESHOLD | 0.50 | EventDetectorWithGPS |
| END_GAP_MS | 700 | EventDetectorWithGPS |
| MAX_EPISODE_MS | 30000 | EventDetectorWithGPS |
| minSamples | 3 | EventDetectorWithGPS |
| MAX_DIFF_MS (GPS) | 5000 | DataCorrelationService |
| Rango España lat | [35, 45] | DataCorrelationService |
| Rango España lon | [-10, 5] | DataCorrelationService |

---

## 11. Comportamiento de fromDate

| Paso | Con fromDate | Sin fromDate |
|------|--------------|--------------|
| Preflight | Todas las sesiones | Todas las sesiones |
| Regenerar datos sesiones | Solo sesiones con `startTime >= fromDate` | Todas las sesiones |
| Regenerar violaciones | Solo sesiones con `startTime >= fromDate` | Todas las sesiones |
| Recalcular KPIs | **Toda la org** (usa datos regenerados + existentes) | Toda la org |
| Postcheck | Toda la org | Toda la org |

**Nota:** Si usas `fromDate`, las sesiones anteriores a esa fecha conservan sus datos derivados (segmentos, eventos, violaciones). Los KPIs se recalculan para toda la org usando el estado actual de la BD.

---

## 12. Impacto operativo esperado

El proceso es intensivo en lectura y reescritura de tablas derivadas. **Debe evaluarse su coste sobre volúmenes reales antes de usarlo en horario operativo.**

| Pregunta | Estado | Acción recomendada |
|----------|--------|--------------------|
| ¿Cuántas sesiones procesa una regeneración completa? | No documentado | Medir con `Session.count` por org |
| ¿Cuántos puntos GPS medios por sesión? | No documentado | Consultar `GpsMeasurement` agrupado |
| ¿Cuántas muestras de estabilidad medias por sesión? | No documentado | Consultar `StabilityMeasurement` agrupado |
| ¿Cuánto tarda por 100 sesiones? | No documentado | Ejecutar con `fromDate` en ventana corta y cronometrar |
| ¿Qué tablas hacen full delete por organización? | `AdvancedVehicleKPI` | DELETE sin filtro de fecha |
| ¿Queries con índices vs full scan? | Parcialmente indexadas | Revisar planes de ejecución en sesiones grandes |

**Riesgos de volumen:**
- Saturar CPU y memoria
- Presión elevada en PostgreSQL
- I/O intensivo
- Bloqueo de consultas analíticas
- Timeouts aguas abajo
- Crecimiento significativo de WAL por DELETE + INSERT masivos

---

## 13. Riesgos marcados como altos

### Riesgo 1: `fromDate` da falsa sensación de regeneración parcial

El usuario puede pensar "solo toco desde esta fecha", pero en realidad:
- Pasos 2 y 3: parciales (solo sesiones ≥ fromDate)
- Pasos 4 y 5: **globales** (toda la org)

KPIs globales se recalculan con mezcla de datos nuevos (regenerados) y antiguos (no tocados). **Marcado en rojo.**

---

### Riesgo 2: Sesiones sin GPS quedan estructuralmente fuera

- Sin GPS → no hay segmentos
- Sin GPS → no hay violaciones
- Estabilidad sin GPS correlable → no entra en eventos de este detector

> La regeneración no homogeniza todas las sesiones; favorece explícitamente las sesiones con GPS correlable.

---

### Riesgo 3: Filtros geográficos duros de España

Rango fijo: lat [35, 45], lon [-10, 5]. Datos fronterizos, errores de configuración, pruebas o vehículos fuera de España se descartan sin aviso explícito.

> El pipeline asume implícitamente operación en España y descarta datos fuera del rango geográfico fijo.

---

### Riesgo 4: DELETE + INSERT rompe continuidad analítica

Si otros sistemas dependen de IDs estables o timestamps de creación, puede afectar auditoría histórica, exportaciones, integraciones o dashboards cacheados. Los eventos regenerados no conservan identidad lógica; hay drift de IDs.

---

## 14. Requisitos previos

- **Build:** Los scripts se ejecutan desde `dist/`. Ejecutar `npm run build` en backend antes de regenerar.
- **Organización:** Debe existir y tener sesiones.
- **Sesiones:** Deben tener `StabilityMeasurement`, `GpsMeasurement`, `RotativoMeasurement` (de la ingesta original).

---

## 15. Validación posterior obligatoria

### 15.1 Integridad

| Métrica | Antes | Después | Criterio |
|---------|-------|---------|----------|
| Sesiones con segmentos | — | — | No caída inesperada |
| Sesiones con eventos | — | — | No caída inesperada |
| Sesiones con violaciones | — | — | No caída inesperada |
| % sesiones con `matcheddistance > 0` | — | — | ≥ 50% (o según baseline) |

### 15.2 Drift esperado

- Variación total de `stability_events` no superior a X% salvo cambios de lógica conocidos
- Variación total de `speed_violations` no superior a X%
- Variación de KPIs agregados por vehículo/día revisada para top N vehículos

### 15.3 Muestreo manual

- 10 sesiones con GPS + estabilidad + rotativo
- 5 sesiones sin GPS
- 5 sesiones con violaciones conocidas
- 5 días con KPIs altos

### 15.4 Alertas rojas

- Sesiones con GPS que quedan sin segmentos inesperadamente
- Caída masiva de eventos
- Explosión de violaciones
- KPI en cero para vehículos activos

---

## 16. Referencias de código

| Componente | Archivo |
|------------|---------|
| API | `backend/src/routes/ingestion.ts` L706 |
| Orquestador | `backend/src/scripts/run-regeneration.ts` |
| Datos sesiones | `backend/src/scripts/regenerar-datos-sesiones.ts` |
| Segmentos | `backend/src/services/OperationalKeyCalculator.ts` |
| Eventos | `backend/src/services/EventDetectorWithGPS.ts` |
| Correlación | `backend/src/services/DataCorrelationService.ts` |
| Violaciones | `backend/src/scripts/regenerar-violaciones-velocidad.ts` |
| Violaciones motor | `backend/src/services/SpeedViolationPostProcessor.ts` |
| KPIs | `backend/scripts/recalculate-all-kpis.ts` |

---

## 17. Modo verbose (log máximo)

**Activación:** `--verbose` o `-v` en CLI, `verbose: true` en body de la API, o `REGENERATION_VERBOSE=1` en entorno. En el frontend, el checkbox "Log máximo" está activado por defecto.

**Dónde poner `REGENERATION_VERBOSE=1`:**
- En `backend/.env` o en el `.env` de la raíz del proyecto
- O en la sesión de PowerShell antes de iniciar: `$env:REGENERATION_VERBOSE="1"; .\iniciar.ps1`

**Guardar el proceso completo en archivo:**
- Añade `REGENERATION_LOG_FILE=logs/regeneration.log` en `backend/.env` (o ruta absoluta)
- El output completo de preflight, datos sesiones, violaciones, KPIs y postcheck se escribe en ese archivo
- Ruta por defecto relativa: `backend/logs/regeneration.log` (si usas `logs/regeneration.log`)

**Con verbose activo:**
- **regenerar-datos-sesiones:** Listado de sesiones a procesar (hasta 100); cada sesión en segmentos/eventos/geocercas con `sessionId` y `vehicleId` completos; reporte final consolidado de todos los errores con `sessionId`, `vehicleId`, `startTime` y razón.
- **regenerar-violaciones:** Cada sesión procesada con `sessionId`, `vehicleId`, violaciones, descartadas y estado (OK o error).

## 18. Logs a revisar tras ejecutar

- `[Preflight]` Organization, Session, Vehicle, GpsMeasurement counts
- `[Regenerar datos sesiones]` Segmentos, eventos, geocercas, distancia, violaciones
- `[Regenerar violaciones]` Violaciones por sesión
- `[Recalcular KPIs]` KPIs por vehículo/fecha
- `[Postcheck]` WARN si hay anomalías

---

## 19. Qué hacer antes de ejecutar (orden recomendado)

1. ~~Confirmar que no puede correr dos veces en paralelo (implementar lock si no existe).~~ **Hecho:** lock por org implementado (409 si ya hay regeneración en curso).
2. Confirmar si pisa datos revisados manualmente (actualmente no hay; verificar si cambia).
3. Medir cuántas sesiones entran con y sin `fromDate`.
4. Sacar snapshot previo de conteos por tabla derivada.
5. Ejecutar primero sobre ventana corta con `fromDate`.
6. Comparar drift antes/después en eventos, violaciones y KPIs.
7. Solo después permitir regeneración global.

---

## 20. Revisión de posibles fallos (2026-03)

### Corregido
- **Doble ejecución de violaciones y KPIs:** Cuando `runRegeneration` invocaba `regenerar-datos-sesiones` con `--skip-violations`, el script al terminar llamaba a `runRegeneration` de nuevo (violaciones, KPIs, postcheck). El padre también ejecutaba esos pasos → violaciones y KPIs se ejecutaban dos veces. **Corregido:** si `skipViolations` está activo, el script no llama a `runRegeneration` al final.
- **Doble ejecución de violaciones (standalone):** Cuando `regenerar-datos-sesiones` se ejecutaba **directamente** sin `--skip-violations`, el script ejecutaba violaciones internamente y luego llamaba a `runRegeneration` con `skipDatos: true`. `runRegeneration` volvía a ejecutar violaciones → doble ejecución. **Corregido:** se añadió `skipViolations` a `runRegeneration`; cuando el script llama tras haber ejecutado violaciones, pasa `skipViolations: true`.

### Verificado OK
- **Lock:** Se libera en `finally` al terminar (éxito o error).
- **Herencia de env:** Los scripts hijos reciben `REGENERATION_VERBOSE` y `REGENERATION_LOG_FILE` vía `process.env`.
- **Rutas dist/:** Los scripts se ejecutan desde `dist/`; si no existe, falla con "Script no encontrado" (requiere `npm run build`).

### Riesgos conocidos
- **Sin build:** Si `dist/` no existe, todos los pasos fallan. Ejecutar `npm run build` antes.
- **Postcheck tras fallo:** Si violaciones o KPIs fallan, no se ejecuta postcheck (comportamiento intencionado).
- **recalculate-all-kpis con fromDate:** Desde 2026-03 acepta `--from-date YYYY-MM-DD`; solo borra y recalcula KPIs con fecha >= fromDate.
- **Lock en memoria:** Si el proceso backend se mata (SIGKILL), el lock no se libera. Al reiniciar, el lock desaparece; procesos hijos huérfanos podrían seguir escribiendo en BD.
- **fromDate inválido:** Si se pasa una fecha mal formateada, `regenerar-datos-sesiones` y `regenerar-violaciones-velocidad` la ignoran (`fromDate` queda `undefined`); se procesan todas las sesiones.

### Corregido (2026-03)
- **Código muerto:** Fallback `npm run` eliminado en run-regeneration.ts.

### Resumen de puntos de fallo del flujo

| Punto | Descripción | Mitigación |
|-------|-------------|------------|
| **Preflight** | Org/sesiones vacías → FUSE | Aborta antes de modificar datos |
| **dist/ inexistente** | Scripts no compilados | `npm run build` previo obligatorio |
| **Concurrencia** | Dos regeneraciones simultáneas | Lock por org (409 si en curso) |
| **Ingesta vs regeneración** | Escrituras simultáneas en tablas derivadas | IngestionService omite orgs con regeneración activa |
| **Interrupción** | Proceso mata a mitad | Estado parcial; no hay rollback; re-ejecutar |
| **fromDate** | Falsa sensación de parcialidad | KPIs siempre globales; documentar |
| **Sesiones sin GPS** | 0 segmentos, 0 violaciones | Log de advertencia; no homogeniza |
| **Fecha inválida** | fromDate mal formateado | Se ignora; procesa todas |
| **Lock huérfano** | SIGKILL al proceso | Lock en memoria; se pierde al reiniciar |

---

## 21. Comparación: Regenerar vs Ingesta automática (2026-03)

**Objetivo:** Verificar que el botón "Regenerar todo servidor" aplica el **mismo flujo de procesamiento** que la ingesta automática, para garantizar consistencia de datos derivados.

### 21.1 Resumen: ¿Son el mismo flujo?

**Sí.** Ambos usan los mismos componentes y algoritmos para generar datos derivados. La diferencia es el **origen de los datos** (archivos nuevos vs sesiones existentes) y el **alcance** (incremental vs masivo).

| Fase | Ingesta automática | Regenerar |
|------|-------------------|-----------|
| **Entrada** | Archivos GPS+ESTABILIDAD+ROTATIVO en disco | Sesiones ya en BD |
| **Parseo** | UnifiedFileProcessorV2 (SessionDetectorV2, TemporalCorrelator) | No aplica (datos ya parseados) |
| **Segmentos** | UploadPostProcessor → `generateOperationalSegments` | regenerar-datos-sesiones → `generateOperationalSegments` |
| **Eventos** | UploadPostProcessor → `EventDetectorWithGPS.detectarYGuardarEventos` | regenerar-datos-sesiones → mismo |
| **Geocercas** | UploadPostProcessor → `geofenceDetectorService.detectGeofenceEvents` | regenerar-datos-sesiones → mismo |
| **Distancia** | UploadPostProcessor → Haversine (lat 35-45, lon -10 a 5, sat≥4, ≤10km) | regenerar-datos-sesiones → misma lógica |
| **Violaciones** | SpeedViolationPostProcessor → `processSessionsWithAdvancedViolations` | regenerar-violaciones-velocidad → **usa** `processSessionsWithAdvancedViolations` |
| **KPIs** | `calculateAndStoreDailyKPIs(vehicleId, date, orgId)` incremental | recalculate-all-kpis → borra org + mismo `calculateAndStoreDailyKPIs` por vehicle+date |

### 21.2 Flujo detallado ingesta automática

```
scanAndEnqueue() → IngestionJob PENDING
    ↓
processPendingJobs() [omite orgs con regeneración activa]
    ↓
UnifiedFileProcessorV2.procesarArchivos() → Session, StabilityMeasurement, GpsMeasurement, RotativoMeasurement
    ↓
UploadPostProcessor.process(sessionIds)
    1. generateOperationalSegments (OperationalKeyCalculator)
    2. EventDetectorWithGPS.detectarYGuardarEventos
    3. GeofenceEvent (geofenceDetectorService)
    4. Session.matcheddistance (Haversine)
    5. invalidateCache
    ↓
processSessionsWithAdvancedViolations(sessionIds) [SpeedViolationPostProcessor]
    ↓
calculateAndStoreDailyKPIs(vehicleId, sessionDate, orgId)
```

### 21.3 Flujo detallado Regenerar

```
POST /api/ingestion/regenerate-all
    ↓
runRegeneration(orgId)
    1. preflight-org
    2. regenerar-datos-sesiones --force --skip-violations
        - Segmentos (generateOperationalSegments)
        - Eventos (EventDetectorWithGPS)
        - Geocercas (geofenceDetectorService)
        - Distancia (Haversine)
    3. regenerar-violaciones-velocidad
        - detectarEpisodiosSesion (speedAnalyzer)
        - computeConfidenceAndReview, computeConfirmationStatusAndReasons
        - Persistir speed_violations
    4. recalculate-all-kpis
        - deleteMany AdvancedVehicleKPI por org
        - Por cada vehicle+date: calculateAndStoreDailyKPIs
    5. postcheck-org
```

### 21.4 Diferencias técnicas (no semánticas)

| Aspecto | Ingesta | Regenerar |
|---------|---------|-----------|
| **Borrado previo** | No (sesiones nuevas; dedupe por clave) | Sí (--force borra segmentos, eventos, geocercas, violaciones) |
| **Violaciones: episodeOptions** | SpeedViolationPostProcessor no pasa minDurationSeconds/minPoints | regenerar-violaciones acepta --min-duration, --min-points (defaults iguales si no se pasan) |
| **Violaciones: rawOsmTags** | Campos básicos | regenerar-violaciones puede incluir truckLimitDgt, roadLimitReal (auditoría) |
| **KPIs** | Incremental (solo vehicle+date procesado) | Full replace (borra toda la org, recalcula todo) |
| **Cache** | invalidateCache por org tras cada grupo | recalculate-all-kpis invalida al final |

### 21.5 Control de concurrencia

- **Regenerar** adquiere lock por org; si ya hay regeneración → 409.
- **Ingesta** comprueba `isRegenerationInProgress(orgId)` antes de procesar; omite grupos de orgs con regeneración activa.
- Resultado: no hay solapamiento en tablas derivadas (segmentos, eventos, violaciones, KPIs) para la misma organización.

### 21.6 Conclusión

El botón "Regenerar todo servidor" replica el mismo pipeline de datos derivados que la ingesta automática. Los algoritmos (OperationalKeyCalculator, EventDetectorWithGPS, speedAnalyzer.detectarEpisodiosSesion, AdvancedKPICalculationService) son compartidos. La regeneración es equivalente a "re-ejecutar el post-procesamiento" sobre sesiones ya existentes, con borrado previo y alcance masivo.
