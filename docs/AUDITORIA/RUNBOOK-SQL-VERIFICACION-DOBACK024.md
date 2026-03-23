# Runbook: verificación independiente DOBACK024 / CMadrid

**Periodo por defecto:** `2025-10-01` ≤ `Session.startTime` < `2026-03-02` (ajustar fechas según informe).  
**Organización:** CMadrid (`organizationId` conocido o por nombre).

---

## 1. Scripts npm (recomendado)

Desde `backend/`:

| Comando | Qué hace |
|---------|----------|
| `npm run auditoria:doback024-entorno` | `allowedVehicles` y `DRIFT_CORRECTION_ENABLED` |
| `npm run auditoria:doback024-multi` | Roll/SI agregados por vehículo |
| `npm run auditoria:doback024-streaming` | Sesiones por umbral ~10 MB parser |
| `npm run auditoria:doback024-sesiones` | Duración y sesiones mismo día |
| `npm run auditoria:doback024-gps` | Ratio GPS ±5s (muestra 10 sesiones / 024 y 028) |
| `npm run auditoria:doback024-trazabilidad` | Muestra BD + `ArchivoSubido` si existe |
| `npm run auditoria:doback024-desde-cero` | Encadena entorno + multi + streaming + sesiones + gps + trazabilidad |

Argumentos opcionales (multi, streaming, sesiones):  
`npx ts-node --transpile-only scripts/auditoria/verificacion-multi-dispositivo-roll.ts [orgName] [from] [to]`

---

## 2. SQL equivalente (multi-dispositivo)

Sustituir `:orgId`, `:from`, `:to` por valores concretos:

```sql
SELECT v.identifier,
       v.name,
       COUNT(*)::bigint AS total_mediciones,
       COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > 10000)::bigint AS roll_gt_10k,
       COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > 100000)::bigint AS roll_gt_100k,
       MAX(ABS(sm.roll)) AS max_abs_roll,
       STDDEV_POP(sm.si) AS stddev_si,
       COUNT(*) FILTER (WHERE sm.si < 0.50)::bigint AS si_lt_050
FROM "StabilityMeasurement" sm
JOIN "Session" s ON s.id = sm."sessionId"
JOIN "Vehicle" v ON v.id = s."vehicleId"
WHERE s."organizationId" = :orgId
  AND s."startTime" >= :from::timestamptz
  AND s."startTime" < :to::timestamptz
  AND s.type != 'TRAINING'
GROUP BY v.id, v.identifier, v.name
ORDER BY v.identifier;
```

---

## 3. VehicleConfiguration (11.11)

```sql
SELECT * FROM "VehicleConfiguration"
WHERE "vehicleId" = '8d4b386b-1a6e-4365-a46b-cb5ba5c90c47';
```

O ejecutar: `npx ts-node --transpile-only scripts/verificar-config-1111.ts`

---

## 4. Ratio GPS por sesión (una sesión)

```sql
SELECT COUNT(*)::bigint AS total,
       COUNT(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM "GpsMeasurement" g
           WHERE g."sessionId" = sm."sessionId"
             AND g.timestamp BETWEEN sm.timestamp - interval '5 seconds'
                                 AND sm.timestamp + interval '5 seconds'
             AND g.latitude BETWEEN 35 AND 45
             AND g.longitude BETWEEN -10 AND 5
             AND NOT (g.latitude = 0 AND g.longitude = 0)
       ))::bigint AS with_gps
FROM "StabilityMeasurement" sm
WHERE sm."sessionId" = :sessionId;
```

---

## 5. Parser streaming (proxy)

Ver script `verificacion-parser-streaming-sesiones.ts` (CTE `per_session` con `COUNT(*)` por sesión). Umbral documentado: **60.000** mediciones ≈ archivo > 10 MB.

---

## 6. Referencias de código

- Parser: `backend/src/services/parsers/RobustStabilityParser.ts` — umbral 10 MB, ramas streaming vs memoria (gx/gy/gz/accmag difieren; **SI y roll iguales**).
- Ingesta: `backend/src/services/upload/UploadConfig.ts` — `allowedVehicles: []` por defecto.
- Drift: `DRIFT_CORRECTION_ENABLED` en `backend/src/services/upload/UnifiedFileProcessorV2.ts`.
