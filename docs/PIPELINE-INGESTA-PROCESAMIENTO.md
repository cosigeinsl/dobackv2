# Pipeline de Ingesta y Procesamiento — DobackSoft V3

> Documento canónico del flujo de datos desde los dispositivos Doback hasta los KPIs del dashboard.  
> Última actualización: 2026-04-12

## Arquitectura General

```
Dispositivo Doback (Raspberry Pi)
  │ FTP cada 5-60 min
  ▼
VPS: /home/doback/datosDoback/CMadrid/dobackXXX/
  │ Cron 6h o manual POST /api/ingestion/scan
  ▼
┌─────────────────────────────────────────────┐
│ FASE 1: SCAN                                │
│ IngestionService.scanAndEnqueue()           │
│ Lock: Redis ingestion:scan:lock (TTL 300s)  │
│ → Crea IngestionJob (status: PENDING)       │
└─────────────────┬───────────────────────────┘
                  ▼
┌─────────────────────────────────────────────┐
│ FASE 2: PROCESS                             │
│ IngestionService.processPendingJobs()       │
│                                             │
│ Por cada archivo:                           │
│ ├─ RobustStabilityParser  (ESTABILIDAD.txt) │
│ ├─ RobustGPSParser        (GPS.txt)         │
│ ├─ RobustRotativoParser   (ROTATIVO.txt)    │
│ ├─ SessionDetectorV2      (detecta sesiones)│
│ ├─ TemporalCorrelator     (EST+GPS+ROT)     │
│ ├─ SessionValidator       (rechaza basura)  │
│ └─ ProcessorDataPersistence (→ PostgreSQL)  │
└─────────────────┬───────────────────────────┘
                  ▼
┌─────────────────────────────────────────────┐
│ FASE 3: EVENTOS DE ESTABILIDAD              │
│ StabilityEventService.generateStabilityEvents│
│                                             │
│ Filtro duración sostenida (MIN_SUSTAINED=5) │
│ SI < 0.50 durante 500ms consecutivos        │
│ → LEVE (0.35-0.50)                          │
│ → MODERADA (0.20-0.35)                      │
│ → GRAVE (< 0.20)                            │
└─────────────────┬───────────────────────────┘
                  ▼
┌─────────────────────────────────────────────┐
│ FASE 4: VIOLACIONES DE VELOCIDAD            │
│ SpeedViolationPostProcessor                 │
│                                             │
│ Cadena de resolución de límite:             │
│ 1. Valhalla map matching (si habilitado)    │
│ 2. road_speed_limits (OSM Madrid, ~280K+)   │
│ 3. Fallback por road_class                  │
│ 4. NO_EVIDENCE → REJECTED                  │
│                                             │
│ → CONFIRMED / NOT_CONFIRMED / REJECTED      │
└─────────────────┬───────────────────────────┘
                  ▼
┌─────────────────────────────────────────────┐
│ FASE 5: KPIs                                │
│ recalculate-all-kpis.js                     │
│ → AdvancedVehicleKPI (por vehículo/día)     │
│ → daily_kpi (agregado diario)               │
└─────────────────────────────────────────────┘
```

## Archivos Raw

Cada dispositivo sube 3 tipos de archivo diario al FTP:

| Archivo | Contenido | Frecuencia | Columnas clave |
|---------|-----------|------------|----------------|
| `ESTABILIDAD_DOBACKXXX_YYYYMMDD.txt` | Acelerómetros, giroscopio, SI | 10 Hz | ax, ay, az, gx, gy, gz, roll, pitch, yaw, **si** (col 15) |
| `GPS_DOBACKXXX_YYYYMMDD.txt` | Posición, velocidad, rumbo | 1 Hz | lat, lon, speed, heading, fix, altitude |
| `ROTATIVO_DOBACKXXX_YYYYMMDD.txt` | CAN bus, rotativo ON/OFF | Variable | engineRPM, vehicleSpeed, rotativoState |

### Stability Index (SI)

- **Origen**: Calculado por el firmware del dispositivo Doback (no por el backend)
- **Rango**: 0.0 (vuelco inminente) a 1.0 (perfectamente estable)
- **Parser**: Auto-detecta si viene en decimal (0-1) o porcentaje (0-100), clamp final a [0,1]
- **Fórmula firmware**: `SI = 1 - k1 * (phi1F / phi1critF)` donde phi1F = ángulo frontal actual, phi1critF = ángulo crítico

## Mapeo Dispositivo → Vehículo

| Dispositivo | Vehículo | Matrícula | Tipo | Parque |
|-------------|----------|-----------|------|--------|
| DOBACK024 | 11.11 | 0696MXZ | BRP (Bomba Rural Pesada) | Alcobendas |
| DOBACK028 | 41.11 | 7343JST | BRP (Bomba Rural Pesada) | Rozas |
| DOBACK027 | 11.30 | 5925MMH | Autoescala | Alcobendas |
| DOBACK023 | 41.21 | 3377JNJ | Forestal | Rozas |
| DOBACK022 | 41.30 | 4780KWM | — | Rozas (sin datos) |
| DOBACK025 | 11.21 | 8093GPB | — | Alcobendas (sin datos) |
| DOBACK000 | — | — | Test personal (Córdoba) | — |

## Regeneración Completa

Script: `npm run regenerar:all:standalone -- <orgId>`  
O desde ts-node: `npx ts-node --transpile-only src/scripts/run-regeneration.ts <orgId>`

### Fases

| # | Fase | Script | Qué hace |
|---|------|--------|----------|
| 1 | Preflight | `preflight-org.js` | Valida org, cuenta sesiones, aborta si 0 |
| 2 | Datos sesiones | `regenerar-datos-sesiones.js --force --skip-violations` | Segmentos operacionales, eventos estabilidad, geocercas, distancia GPS |
| 3 | Violaciones | `regenerar-violaciones-velocidad.js` | Recalcula desde GPS + road_speed_limits + Valhalla |
| 4 | KPIs | `recalculate-all-kpis.js` | AdvancedVehicleKPI + daily_kpi |
| 5 | Postcheck | `postcheck-org.js` | Verificación final |

### Prerequisitos para regeneración

- `road_speed_limits` debe estar poblada (import OSM) ANTES de fase 3
- Backend debe estar parado O usar `docker compose run --rm` para evitar locks
- Redis lock `ingestion:scan:lock` debe estar libre

## Tablas de Datos (PostgreSQL)

| Tabla | Descripción | Volumen típico |
|-------|-------------|----------------|
| `Session` | Sesiones de conducción | ~1,355 |
| `StabilityMeasurement` | Raw acelerómetro 10Hz | ~34M |
| `GpsMeasurement` | Raw GPS 1Hz | ~3.2M |
| `RotativoMeasurement` | Raw CAN bus | ~3.2M |
| `stability_events` | Eventos detectados (SI < 0.50 sostenido) | ~8.7K |
| `speed_violations` | Excesos de velocidad | ~22K |
| `operational_state_segments` | Clave operativa por segmento temporal | ~15K |
| `road_speed_limits` | Límites OSM Madrid (import Geofabrik) | ~280K |
| `AdvancedVehicleKPI` | KPIs por vehículo/día | ~472 |
| `daily_kpi` | KPIs diarios agregados | ~471 |
| `GeofenceEvent` | Entradas/salidas de geocercas | ~7K |

## Gotchas Operativos

### Permisos FTP
```bash
# Datos propiedad de user doback (uid 1002), container corre como nodejs (uid 1001)
sudo chmod -R o+rX /home/doback/datosDoback/
```

### Redis Lock
```bash
# Si el scan se bloquea, borrar lock:
docker exec dobacksoft-redis redis-cli -a "$REDIS_PASS" DEL "ingestion:scan:lock"
```

### ts-node en producción
```bash
# tsconfig tiene module:NodeNext, ts-node falla. Override:
TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}'
# O ejecutar desde local con túnel SSH:
ssh -L 15433:localhost:5433 dobacksoft-vps
DATABASE_URL="postgresql://...@localhost:15433/dobacksoft" npx ts-node --transpile-only script.ts
```

### Import OSM Madrid
```bash
# Desde local (mejor — evita problemas de deps en prod):
curl -fsSL -o /tmp/madrid.osm.pbf https://download.geofabrik.de/europe/spain/madrid-latest.osm.pbf
ssh -L 15433:localhost:5433 -fN dobacksoft-vps
DATABASE_URL="postgresql://...@localhost:15433/dobacksoft" \
  npx ts-node --transpile-only scripts/import-osm-madrid-speed-limits.ts /tmp/madrid.osm.pbf
```

### Purge completo (reingest from scratch)
```bash
# 1. Parar backend
docker compose stop backend
# 2. Purge (mantiene orgs, users, vehicles, geocercas)
CONFIRM_DELETE_ALL=yes docker compose run --rm backend node dist/src/scripts/clean-all-sessions-global.js
# 3. Scan
docker compose run --rm backend node -e "const {IngestionService}=require('./dist/src/services/IngestionService'); new IngestionService().scanAndEnqueue().then(r=>console.log(JSON.stringify(r))).then(()=>process.exit(0))"
# 4. Process
docker compose run --rm -e NODE_OPTIONS="--max-old-space-size=1536" backend node -e "const {IngestionService}=require('./dist/src/services/IngestionService'); new IngestionService().processPendingJobs(undefined,2).then(r=>console.log(JSON.stringify(r))).then(()=>process.exit(0))"
# 5. Regenerar
docker compose run --rm -e NODE_OPTIONS="--max-old-space-size=1536" backend node dist/src/scripts/run-regeneration.js <orgId>
# 6. Levantar backend
docker compose start backend
```

## Hallazgo: Vehículo 11.11 (DOBACK024)

**Problema**: 12.5x más eventos de estabilidad que vehículos comparables (ambos BRP).

**Causa raíz**: El firmware del DOBACK024 produce SI con baseline ~0.05 más bajo (0.87 vs 0.93) y giroscopio con offset 7x mayor. Esto genera más cruces momentáneos del threshold 0.50.

**Fix implementado**: Filtro de duración sostenida — SI debe mantenerse < 0.50 durante 5 muestras consecutivas (500ms). Eventos reales duran segundos; cruces momentáneos se descartan.

**Pregunta abierta para hardware**: ¿El baseline más bajo es calibración de firmware (arreglable) o condición física del vehículo?
