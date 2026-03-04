# Queries SQL para QA de violaciones de velocidad (SE3.2)

Queries listas para validar límites en mapa. Filtro recomendado: `analysisVersion = 'SE3.2'` y rango temporal.

---

## 1. Top highways por avg_excess (rawOsmTags->>'highway')

```sql
SELECT
    sv."rawOsmTags"->>'highway' AS highway,
    COUNT(*) AS n,
    ROUND(AVG(sv.excess)::numeric, 1) AS avg_excess,
    ROUND(AVG(sv.speed)::numeric, 1) AS avg_speed,
    ROUND(AVG(sv."speedLimit")::numeric, 1) AS avg_limit
FROM speed_violations sv
WHERE sv."analysisVersion" = 'SE3.2'
  AND sv."createdAt" >= NOW() - INTERVAL '48 hours'
  AND sv."rawOsmTags"->>'highway' IS NOT NULL
GROUP BY sv."rawOsmTags"->>'highway'
ORDER BY avg_excess DESC
LIMIT 30;
```

---

## 2. Distribución por roadType y speedLimit

```sql
SELECT
    sv."roadType",
    sv."speedLimit",
    COUNT(*) AS n,
    ROUND(AVG(sv.excess)::numeric, 1) AS avg_excess
FROM speed_violations sv
WHERE sv."analysisVersion" = 'SE3.2'
  AND sv."createdAt" >= NOW() - INTERVAL '48 hours'
GROUP BY sv."roadType", sv."speedLimit"
ORDER BY n DESC;
```

---

## 3. Top 20 sesiones por densidad (violaciones/100 km)

```sql
SELECT
    s.id AS session_id,
    s."vehicleId",
    s."matcheddistance" / 1000.0 AS km,
    COUNT(sv.id) AS violaciones,
    ROUND((COUNT(sv.id)::numeric / NULLIF(s."matcheddistance" / 1000.0, 0)) * 100, 1) AS viol_per_100km
FROM "Session" s
JOIN speed_violations sv ON sv."sessionId" = s.id
WHERE sv."analysisVersion" = 'SE3.2'
  AND sv."createdAt" >= NOW() - INTERVAL '48 hours'
  AND s."matcheddistance" > 0
GROUP BY s.id, s."vehicleId", s."matcheddistance"
ORDER BY viol_per_100km DESC
LIMIT 20;
```

---

## Notas

- Ajustar `INTERVAL '48 hours'` según ventana deseada.
- Para todo el histórico: quitar la condición `createdAt`.
- `matcheddistance` en metros; `matchedduration` en segundos (para horas: `/ 3600`).
