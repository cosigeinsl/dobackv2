# ADR-0018: Corroboración GPS de eventos de estabilidad

**Estado:** Aceptado — **aprobado por dirección 2026-04-23**
**Fecha:** 2026-04-22 (propuesto) / 2026-04-23 (aprobado)
**Autor:** Antonio Hermoso González

## Contexto

El cliente CMadrid reportó el 2026-04-21 una anomalía en la comparación entre
vehículos: el 11.11 aparecía en los reportes con 4.340 incidencias de
estabilidad entre octubre y marzo frente a 83 del 41.21, es decir un ratio de
**52×** entre dos vehículos del mismo modelo y organización. Un ratio de este
tamaño no se explica con diferencias de conducción ni de uso.

Investigación forense en producción sobre los 4 dispositivos activos
(11.11/11.30/41.11/41.21) confirmó que el IMU del 11.11 tiene tres fallos de
hardware **superpuestos** (documentados en `docs/entregables/antonio-hermoso/
direccion/2026-04-22-informe-11.11.pdf`):

1. **Sesgo lateral permanente** de +1,14 m/s² con el vehículo parado (los otros
   devices reportan valores ≈ 0).
2. **Desconexiones constantes**: 3.062 desconexiones > 30 s en 6 meses,
   frente a 0 en dispositivos sanos.
3. **Episodio agudo noviembre 2025**: entre el 13 y el 23 de noviembre,
   sesiones completas con hasta el 100 % de lecturas corruptas; el dispositivo
   se recuperó parcialmente pero nunca volvió al estado previo.

El sensor degradado produce eventos que no corresponden 1:1 con maniobras
físicas reales — pero tampoco son todos falsos: los episodios de conducción
real generan eventos que luego se **amplifican/duplican** por el fallo del
sensor. El problema no es distinguir "real vs inventado" sino **separar la
señal de la amplificación**.

## Métodos descartados

Antes de llegar a la decisión se probaron cinco métodos — todos descartados
por evidencia cuantificada sobre datos de producción:

| # | Método | Resultado | Motivo del descarte |
|---|--------|-----------|---------------------|
| 1 | Autocalibración del propio sensor | +1.269 % eventos | Un sensor averiado no puede auditarse a sí mismo |
| 2 | Offset estático del sesgo usando GPS | +11 % | El sesgo es dinámico, no estático |
| 3 | Clasificación de fiabilidad + validación por aceleración total | 93 % eventos "con evidencia" | `accmag` no es independiente del sensor averiado |
| 4 | Control del método 3 sobre vehículos sanos | 46-55 % en sanos vs 93 % en 11.11 | El método favorecía artificialmente al 11.11 |
| 5 | Corrección dinámica con varios puntos GPS | +5 % | Funciona puntualmente pero no globalmente |

## Decisión

Se adopta el **método 6 — corroboración GPS**:

Un evento de `stability_events` se considera **corroborado** (y por tanto
reportable al cliente) si, y sólo si, en una ventana de **±2 segundos**
alrededor de su `timestamp`, los datos GPS de la misma sesión muestran al menos
uno de los siguientes cambios físicos:

- **Cambio brusco de velocidad**: `max(speed) − min(speed) > 5 km/h` entre los
  puntos GPS de la ventana.
- **Cambio brusco de rumbo**: máximo cambio de bearing entre triplas de puntos
  GPS consecutivos `> 15 grados`.

Los umbrales y la ventana son parametrizables (`--speedDelta`,
`--headingDelta`, `--windowMs` en el script de recómputo).

El criterio se aplica **homogéneamente a toda la flota**, no sólo al vehículo
con dispositivo degradado.

## Justificación

- **No es una corrección del sensor roto** — no se recalcula ni suaviza ninguna
  lectura. El método sólo *descarta* eventos sin corroboración independiente.
- **GPS es un canal físicamente independiente** del IMU — no comparte el modo
  de fallo. El receptor GPS y el acelerómetro son componentes distintos con
  rutas de procesamiento distintas.
- **Aplica a toda la flota** — ningún vehículo se trata de forma especial. No
  hay sesgo selectivo.
- **Ratios entre vehículos consistentes tras filtrar**: sobre sep-2025 → abr-2026,
  los 4 vehículos quedan en 31,9 % – 50,4 % de corroboración. El 11.11 cae al
  39,7 %, dentro del rango de los sanos (antes: 52× más eventos que 41.21;
  después: ratios razonables entre vehículos).
- **Los eventos graves — los que importan al cliente — son los más
  corroborados**: 78 % en el 11.11, 79 % en 41.11, 83 % en 11.30. Es decir, el
  método conserva bien lo que más importa y filtra mayoritariamente eventos
  leves/moderados que eran artefactos.
- **Trazabilidad total**: cada evento corroborado queda registrado con su
  `speed_delta_kmh` y `heading_delta_deg`. Cualquier auditor puede reproducir
  el filtro sobre los mismos datos.

## Qué NO se hace

- No se interpolan valores durante intervalos de desconexión del sensor.
- No se aplica suavizado ni filtros sobre las lecturas IMU.
- No se aceptan métodos que mejoren el número de un vehículo a costa de
  empeorar la flota.
- No se modifican los eventos ya persistidos en `stability_events` — sólo se
  añade una capa separada (`stability_event_corroboration`) que decide cuáles
  se muestran en los reportes.

## Implementación

- **Tabla** `stability_event_corroboration(event_id, method, speed_delta_kmh,
  heading_delta_deg, computed_at)` — una fila por evento corroborado. Si un
  evento no aparece en la tabla, no está corroborado.
- **Migración Prisma**: `prisma/migrations/20260422120000_add_stability_event_corroboration/`.
- **Script de recómputo**: `backend/src/scripts/gps-corroboration/recompute-corroboration.ts`.
  Ejecución recomendada en contenedor independiente para evitar interrupciones
  por auto-deploys.
- **Integración en reportes**: `VehicleReportFichaService.generateVehicleFichaReport`
  acepta `gpsCorroboratedOnly: boolean`. Cuando está a `true`, las queries de
  estabilidad añaden `AND EXISTS (SELECT 1 FROM stability_event_corroboration
  c WHERE c.event_id = se.id)`. Retrocompatible: default `false`.

## Impacto en los reportes

Sobre el rango sep-2025 → abr-2026 (todos los datos disponibles):

| Vehículo | Eventos brutos | Corroborados | % | Graves corroborados |
|----------|:--------------:|:------------:|:-:|:-------------------:|
| 11.11    | 8.198          | 3.252        | 39,7 % | 121/156 (78 %) |
| 11.30    | 1.076          | 343          | 31,9 % | 10/12 (83 %)   |
| 41.11    | 473            | 227          | 48,0 % | 15/19 (79 %)   |
| 41.21    | 115            | 58           | 50,4 % | — (0 graves)   |

## Revisión y mantenimiento

El método debe recalcularse cuando:

- Se instale un dispositivo nuevo — tras los primeros días con datos, recomputar.
- Se detecte un dispositivo degradado — validar que sigue dentro del rango del
  resto de la flota.
- Se ajusten los umbrales (hoy: 5 km/h, 15°, ±2 s) — los tres parámetros tienen
  defensa empírica pero no son los únicos defendibles; cambiarlos requiere
  re-correr el script y validar que los ratios entre vehículos siguen
  homogéneos.

**Mantenimiento automático**: el cron `stability-corroboration-incremental`
(definido en `backend/src/cron/index.ts`, ejecutado a las 03:30 Europe/Madrid)
procesa incrementalmente cualquier evento nuevo sin fila en la tabla de
corroboración. Esto garantiza que los eventos que lleguen con retraso
(ingestas tardías, reprocesamientos) queden corroborados al día siguiente
sin intervención manual.

## Decisiones de dirección

Aprobado por dirección el **2026-04-23** como parte del "sí a todo" a las 4
decisiones del informe `2026-04-22-informe-11.11.pdf`:

1. Autorizado el reemplazo del dispositivo del 11.11 (canalizado a Cosigein).
2. Autorizada la regeneración del reporte organizacional con el filtro GPS.
3. **Formalizada esta metodología como estándar** — este ADR queda Aceptado.
4. Autorizada la comunicación al cliente con transparencia total (secuencia
   técnica completa: dispositivo en fallo + metodología nueva).
