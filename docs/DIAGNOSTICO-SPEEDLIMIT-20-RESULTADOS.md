# Diagnóstico: speedLimit = 20 en speed_violations

**Fecha:** 2026-03-02  
**Objetivo:** Analizar si los límites de 20 km/h son plausibles o indican error de resolución (en Madrid, 20 km/h es poco frecuente).

---

## 1️⃣ Query: Listado completo

```sql
SELECT id, "sessionId", timestamp, lat, lon, "speedLimit",
       source, "limitSource", confidence, "confidenceScore", "reviewStatus",
       "roadType", "vehicleId", "organizationId"
FROM speed_violations
WHERE "speedLimit" = 20
ORDER BY timestamp DESC;
```

**Resultado:** 39 registros.

---

## 2️⃣ Query: Estadística agrupada (source, confidence, reviewStatus)

```sql
SELECT COALESCE(source, "limitSource", 'null') AS source,
       COALESCE(confidence, 'null') AS confidence,
       COALESCE("reviewStatus", 'null') AS "reviewStatus",
       COUNT(*)::int AS cnt
FROM speed_violations
WHERE "speedLimit" = 20
GROUP BY 1, 2, 3
ORDER BY cnt DESC;
```

| source   | confidence | reviewStatus | COUNT | %    |
|----------|------------|--------------|-------|------|
| valhalla | high       | DUDOSA       | 36    | 92.3 |
| osm      | high       | DUDOSA       | 3     | 7.7  |

---

## 3️⃣ Query: Agrupación por roadType

```sql
SELECT "roadType", COUNT(*)::int AS cnt
FROM speed_violations
WHERE "speedLimit" = 20
GROUP BY "roadType"
ORDER BY cnt DESC;
```

| roadType                  | COUNT | %    |
|---------------------------|-------|------|
| URBANA_2_CARRILES         | 20    | 51.3 |
| URBANA_1_CARRIL           | 15    | 38.5 |
| CONVENCIONAL_INTERURBANO | 3     | 7.7  |
| AUTOPISTA_AUTOVIA         | 1     | 2.6  |

---

## 4️⃣ Muestra de puntos representativos (lat/lon)

```sql
WITH ranked AS (
    SELECT lat, lon, "roadType", source, "limitSource", "reviewStatus",
           ROW_NUMBER() OVER (PARTITION BY "roadType", COALESCE(source, "limitSource", 'null') ORDER BY RANDOM()) AS rn
    FROM speed_violations
    WHERE "speedLimit" = 20
)
SELECT lat, lon, "roadType", COALESCE(source, "limitSource") AS source, "reviewStatus"
FROM ranked
WHERE rn = 1
ORDER BY "roadType", source
LIMIT 20;
```

| lat        | lon        | roadType                  | source   | reviewStatus |
|------------|------------|---------------------------|----------|--------------|
| 40.478301  | -3.879957  | AUTOPISTA_AUTOVIA         | valhalla | DUDOSA       |
| 40.489962  | -3.895729  | CONVENCIONAL_INTERURBANO  | osm      | DUDOSA       |
| 40.474160  | -3.864306  | CONVENCIONAL_INTERURBANO  | valhalla | DUDOSA       |
| 40.620912  | -3.592365  | URBANA_1_CARRIL           | osm      | DUDOSA       |
| 40.519631  | -3.931514  | URBANA_1_CARRIL           | valhalla | DUDOSA       |
| 40.543184  | -3.610716  | URBANA_2_CARRILES         | osm      | DUDOSA       |
| 40.473746  | -3.875818  | URBANA_2_CARRILES         | valhalla | DUDOSA       |

---

## Interpretación técnica

### Origen de los datos
- **92.3% valhalla** (36/39): El límite viene del map-matching Valhalla (edge.speed_limit de OSM).
- **7.7% osm** (3/39): Límite explícito OSM (maxspeed tag).
- **0% heuristic/default**: No hay fallbacks heurísticos → no hay sospecha de asignación errónea por falta de datos.

### Confianza y revisión
- **100% DUDOSA** (39/39): El sistema ya marca todos los speedLimit=20 como sospechosos (reglas anti-falsos-20 en `speedAnalyzer.ts`).
- **0% EVALUABLE**: Ninguno pasa el umbral de confianza para considerarse evaluable.

### Distribución por tipo de vía
- **URBANA_2_CARRILES (51.3%)**: Calles urbanas de 2 carriles con límite 20 → poco habitual; en España suele ser 30 o 50.
- **URBANA_1_CARRIL (38.5%)**: Calles de 1 carril con 20 → más plausible en zonas residenciales/plataforma única.
- **CONVENCIONAL_INTERURBANO (7.7%)**: Carreteras convencionales con 20 → muy sospechoso.
- **AUTOPISTA_AUTOVIA (2.6%)**: 1 caso en autopista/autovía con 20 → **claramente erróneo** (posible match a rampa, zona obras, o error de Valhalla).

### Concentración geográfica
- Coordenadas en torno a **40.47–40.62 lat, -3.59 a -3.93 lon** (zona Madrid/Alcobendas/Colmenar).
- No hay clusters muy densos; están dispersos en varias zonas.

### Conclusiones
1. **No hay error estructural masivo**: Los 20 vienen de fuentes “fiables” (valhalla/osm), no de heurísticas.
2. **El sistema ya los marca como DUDOSA**: La lógica anti-falsos-20 está funcionando.
3. **Posibles causas de los 20**:
   - OSM tiene `maxspeed=20` en vías que en realidad son 30 (zonas 20 reales, plataformas únicas, etc.).
   - Valhalla asigna 20 por defecto en edges sin tag maxspeed en ciertos road_class.
   - Match a vías adyacentes (rampas, accesos) con límite 20.
4. **Caso crítico**: El punto en AUTOPISTA_AUTOVIA (40.478, -3.880) es un falso positivo claro; conviene revisar ese edge en Valhalla/OSM.

### Error 42703 "no existe l" al regenerar

Si al ejecutar `npm run regenerar:violaciones` aparece:
```
Raw query failed. Code: "42703" - Message: no existe l
```

**Causas posibles:**
1. **road_speed_limits:** esquema antiguo (solo `geom`, `maxspeed`, `road_type`). Faltan `highway`, `zone_maxspeed` u `osm_way_id`.
2. **speed_violations:** migración pendiente (faltan `limitSource`, `edgeId`, etc.).

**Solución 1 (road_speed_limits):**
```powershell
cd backend
npm run ensure:road-speed-limits
npm run regenerar:violaciones -- <organizationId> --truncate
```

Alternativa: reimportar OSM Madrid con `npm run import:osm-madrid` (crea la tabla con todas las columnas).

**Solución 2 (speed_violations):**
```powershell
cd backend
npx prisma migrate deploy --schema=../prisma/schema.prisma
```

---

### Recomendaciones (sin implementar aún)
- Revisar en OSM los way_ids de los edges con speed_limit=20 en Valhalla.
- Validar el caso AUTOPISTA_AUTOVIA como prioridad.
- Considerar filtro adicional: descartar o marcar como DESCARTADA violaciones con roadType=AUTOPISTA_AUTOVIA y speedLimit=20.
