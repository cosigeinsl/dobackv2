# Verificación de datos para ficha de vehículo (reporte PDF)

Cuando el reporte PDF muestra todos los valores en 00:00:00, ejecutar estas consultas para comprobar si existen datos en la base de datos.

Reemplazar:
- `VEHICLE_NAME` por el nombre del vehículo (ej. `41.30`)
- `ORG_ID` por el ID de la organización
- `RANGE_START` por `2025-10-01 00:00:00+00`
- `RANGE_END` por `2026-03-02 00:00:00+00`

## 1. Sesiones del vehículo en el rango

```sql
SELECT s.id, s."vehicleId", s."startTime", s."endTime",
  EXTRACT(EPOCH FROM (
    LEAST(COALESCE(s."endTime", '2026-03-02'::timestamptz), '2026-03-02'::timestamptz)
    - GREATEST(s."startTime", '2025-10-01'::timestamptz)
  ))::int AS duration_seconds
FROM "Session" s
JOIN "Vehicle" v ON v.id = s."vehicleId"
WHERE v.name = 'VEHICLE_NAME'
  AND v."organizationId" = 'ORG_ID'
  AND s."startTime" < '2026-03-02'::timestamptz
  AND (s."endTime" IS NULL OR s."endTime" > '2025-10-01'::timestamptz);
```

## 2. Eventos de velocidad en speed_violations

```sql
SELECT COUNT(*), "vehicleId", "violationType", "roadType"
FROM speed_violations
WHERE "organizationId" = 'ORG_ID'
  AND "vehicleId" = (SELECT id FROM "Vehicle" WHERE name = 'VEHICLE_NAME' AND "organizationId" = 'ORG_ID')
  AND timestamp >= '2025-10-01'::timestamptz
  AND timestamp < '2026-03-02'::timestamptz
GROUP BY "vehicleId", "violationType", "roadType";
```

## 3. Eventos de estabilidad

```sql
SELECT s."vehicleId", se.severity, COUNT(se.id)
FROM stability_events se
INNER JOIN "Session" s ON s.id = se.session_id
WHERE s."organizationId" = 'ORG_ID'
  AND s."vehicleId" = (SELECT id FROM "Vehicle" WHERE name = 'VEHICLE_NAME' AND "organizationId" = 'ORG_ID')
  AND se.timestamp >= '2025-10-01'::timestamptz
  AND se.timestamp < '2026-03-02'::timestamptz
GROUP BY s."vehicleId", se.severity;
```

## 4. Claves operativas (sin clave 0)

```sql
SELECT s."vehicleId", oss.clave, oss."startTime", oss."endTime"
FROM operational_state_segments oss
INNER JOIN "Session" s ON s.id = oss."sessionId"
WHERE s."vehicleId" = (SELECT id FROM "Vehicle" WHERE name = 'VEHICLE_NAME' AND "organizationId" = 'ORG_ID')
  AND oss.clave <> 0
  AND oss."startTime" < '2026-03-02'::timestamptz
  AND (oss."endTime" IS NULL OR oss."endTime" > '2025-10-01'::timestamptz);
```

## Endpoint de preview JSON

Para verificar los datos sin generar PDF:

```
GET /api/reports/org-vehicles-ficha?from=2025-10-01&to=2026-03-01&vehicleIds=id1,id2
```

Si el JSON devuelve valores > 0 pero el PDF muestra 00:00:00, el problema está en el render del PDF.
