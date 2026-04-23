# GPS corroboration — recompute

Recalcula la tabla `stability_event_corroboration`, que identifica qué eventos
de estabilidad quedan confirmados por doble evidencia (sensor inercial + GPS).

## Motivación

Si un dispositivo IMU se degrada (sesgo constante, desconexiones, ruido), su
canal de estabilidad puede generar eventos que no corresponden a maniobras
físicas reales. El GPS es un canal independiente: no comparte el fallo. Si
alrededor de un evento el GPS registra un cambio brusco de velocidad o de
rumbo, la maniobra es real. Si no hay corroboración, el evento se descarta
al filtrar por `gpsCorroboratedOnly`.

## Criterio

Un evento queda corroborado si **cualquiera** de estas dos condiciones se
cumple en una ventana de ±2 segundos alrededor de su timestamp:

- `max(speed) - min(speed)` > 5 km/h entre los puntos GPS de la ventana
  (frenada o aceleración real), o
- Máximo cambio de rumbo (calculado con la fórmula de bearing entre triplas de
  puntos GPS consecutivos) > 15 grados (giro cerrado real).

Los umbrales se pueden ajustar con `--speedDelta`, `--headingDelta` y
`--windowMs`.

## Uso

### Modo automático (recomendado)

El cron programado `stability-corroboration-incremental` (definido en
`backend/src/cron/index.ts`) ejecuta la corroboración incremental cada día
a las 03:30 Europe/Madrid, procesando sólo los eventos que aún no tienen
fila en `stability_event_corroboration`. No requiere intervención manual.

### Ejecución manual (full recompute o rango concreto)

```bash
cd backend
# Recompute completo sobre un rango de fechas
npx ts-node src/scripts/gps-corroboration/recompute-corroboration.ts \
    --orgId=9d91c088-5941-40d7-8ff0-7bcd104fd563 \
    --from=2025-09-01 \
    --to=2026-04-23

# Sólo eventos nuevos sin corroborar (idéntico a lo que hace el cron)
npx ts-node src/scripts/gps-corroboration/recompute-corroboration.ts \
    --incremental
```

En VPS, ejecutar dentro de un contenedor independiente para evitar que
re-despliegues interrumpan la tarea:

```bash
docker run -d --name corroboration-recompute \
    --network dobacksoft_default \
    -v /opt/dobacksoft/backend:/app/backend \
    -w /app/backend \
    -e DATABASE_URL='<URL>' \
    --memory=2g \
    ghcr.io/hermoso92/dobacksoft-backend:<sha> \
    npx ts-node src/scripts/gps-corroboration/recompute-corroboration.ts \
        --orgId=<uuid> --from=<YYYY-MM-DD> --to=<YYYY-MM-DD>
```

## Impacto en el reporte

`VehicleReportFichaService.generateVehicleFichaReport` acepta el flag
`gpsCorroboratedOnly`. Cuando es `true`, las queries de estabilidad
(`queryStabilityBySeverity` y `queryStabilityEventsDetailed`) añaden
`AND EXISTS (SELECT 1 FROM stability_event_corroboration c WHERE c.event_id = se.id)`,
reportando exclusivamente los eventos corroborados.
