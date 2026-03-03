# Análisis exhaustivo: `scripts/post-import-regenerar.ps1`

Documento para revisión interna y para pasar a ChatGPT u otro revisor externo.

---

## 1. Resumen del script

**Ubicación:** `scripts/post-import-regenerar.ps1`

**Propósito:** Ejecutar tras `npm run import:from-production` para regenerar todos los datos derivados de sesiones (segmentos, eventos, geocercas, distancia, violaciones y KPIs) de una organización.

**Uso:** `.\scripts\post-import-regenerar.ps1 [-OrgId "guid"] [-Concurrency 2]`

**Organización por defecto:** `9d91c088-5941-40d7-8ff0-7bcd104fd563` (parametrizable por CLI)

**Orden de ejecución:** Preflight → 3 pasos secuenciales → Post-check; si un paso falla, el script termina con `exit 1`.

### Preflight y Post-check
- **Preflight** (`npm run preflight:org`): Valida GUID, cuenta Organization/Session/Vehicle/GpsMeasurement. Si org=0 o session=0 → exit 1.
- **Post-check** (`npm run postcheck:org`): Tras los 3 pasos, valida speedViolation.count, advancedVehicleKPI.count, ratio matcheddistance. Emite WARN si algo crítico da 0; no aborta.

---

## 2. Paso 1: Regenerar datos de sesiones

### Comando ejecutado
```powershell
npm run regenerar:datos-sesiones -- $OrgId --force --skip-violations
```

### Qué ejecuta
- **Script npm:** `regenerar:datos-sesiones` → `ts-node --transpile-only src/scripts/regenerar-datos-sesiones.ts`
- **Archivo:** `backend/src/scripts/regenerar-datos-sesiones.ts`
- **Argumentos:** `organizationId`, `--force`, `--skip-violations`

### Qué hace internamente (por orden)

| Fase | Descripción | Tablas/entidades afectadas |
|------|-------------|----------------------------|
| **1. Segmentos** | Regenera segmentos operacionales (claves 0,1,2,3,5) | `OperationalStateSegment` |
| **2. Eventos** | Regenera eventos de estabilidad con `EventDetectorWithGPS` | `stability_events` |
| **3. GeofenceEvent** | Detecta entradas/salidas de geocercas con `geofenceDetectorService.detectGeofenceEvents()` | `GeofenceEvent` |
| **4. Session.matcheddistance** | Calcula distancia con Haversine (filtros: lat 35–45, lon -10–5, sat≥4, dist≤10km entre puntos) | `Session.matcheddistance` |
| **5. Violaciones** | Omitida con `--skip-violations` (el paso 2 genera violaciones con motor avanzado) | — |

### Detalles importantes
- Con `--force`: borra datos existentes antes de regenerar (segmentos, eventos, geocercas).
- Con `--skip-violations`: omite violaciones básicas; el paso 2 genera violaciones con motor avanzado directamente.
- Sesiones sin `GpsMeasurement` no generan violaciones en el paso 2 (se advierte en logs del paso 1).
- Opciones adicionales no usadas: `--only-events`, `--only-segments`, `--only-violations`, `--limit N`.

---

## 3. Paso 2: Regenerar violaciones (motor avanzado)

### Comando ejecutado
```powershell
npm run regenerar:violaciones -- $OrgId --concurrency $Concurrency
```

### Qué ejecuta
- **Script npm:** `regenerar:violaciones` → `ts-node --transpile-only src/scripts/regenerar-violaciones-velocidad.ts`
- **Archivo:** `backend/src/scripts/regenerar-violaciones-velocidad.ts`
- **Argumentos:** `organizationId`, `--concurrency N` (default: 2)

### Qué hace internamente

1. **FUSE:** Si `Organization.count=0` o `Session.count=0` → aborta (evita BD vacía).
2. **Sin `--truncate`:** No hace `TRUNCATE speed_violations`; trabaja sesión a sesión.
3. Para cada sesión de la org:
   - Llama a `detectarEpisodiosSesion` (motor avanzado: episodios, ContinuityPathResolver, OSM, Valhalla).
   - Filtra episodios dentro de geocercas (descarta).
   - Calcula `confidenceScore`, `reviewStatus`, `confirmationStatus`, `reasonCodes`.
   - **Borra** violaciones existentes de esa sesión: `prisma.speedViolation.deleteMany({ where: { sessionId } })`.
   - Inserta las nuevas violaciones (CONFIRMED, NOT_CONFIRMED, REJECTED).
4. Concurrencia por defecto: 2 sesiones en paralelo.

### Relación con el paso 1
- El paso 1 omite violaciones (`--skip-violations`).
- El paso 2 genera violaciones con **motor avanzado** (episodios, OSM, Valhalla, confirmationStatus, etc.) por sesión.

### Opciones no usadas
- `--truncate`: vaciaría toda la tabla al inicio (no se usa).
- `--limit N`, `--skip-spatial`, `--episode-min-duration`, `--episode-min-points`.

---

## 4. Paso 3: Recalcular KPIs

### Comando ejecutado
```powershell
npm run recalcular:kpis -- $OrgId
```

### Qué ejecuta
- **Script npm:** `recalcular:kpis` → `ts-node --transpile-only scripts/recalculate-all-kpis.ts`
- **Archivo:** `backend/scripts/recalculate-all-kpis.ts` (no está en `src/`)
- **Argumentos:** `organizationId` (o `process.argv[2]`)

### Qué hace internamente

1. **Elimina KPIs existentes** de la organización: `prisma.advancedVehicleKPI.deleteMany({ where: { organizationId } })`.
2. Obtiene vehículos de la org.
3. Para cada vehículo:
   - Obtiene sesiones y agrupa por fecha (día).
   - Para cada fecha: llama a `AdvancedKPICalculationService.calculateAndStoreDailyKPIs(vehicleId, date, orgId)`.
4. Valida KPIs (velocidad máxima <200, promedio <150, etc.).
5. **Invalida caché** por organización: `invalidateCachesByOrganization(orgId)`.

### Dependencias
- Los KPIs usan sesiones, eventos de estabilidad, violaciones de velocidad y segmentos.
- Por eso el orden correcto es: paso 1 → paso 2 → paso 3.

---

## 5. Flujo de datos (diagrama conceptual)

```
[Import from production]
        │
        ▼
┌─────────────────────────────────────────────────────────────────┐
│ PASO 1: regenerar:datos-sesiones -- $OrgId --force               │
│                                                                   │
│  Segmentos → Eventos → GeofenceEvent → matcheddistance →         │
│  Violaciones BÁSICAS (detectarExcesosSesion)                     │
└─────────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────────┐
│ PASO 2: regenerar:violaciones -- $OrgId                          │
│                                                                   │
│  Por sesión: delete violaciones → detectarEpisodiosSesion →       │
│  insert violaciones AVANZADAS (episodios, OSM, confirmationStatus)│
└─────────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────────┐
│ PASO 3: recalcular:kpis -- $OrgId                                │
│                                                                   │
│  delete AdvancedVehicleKPI → por vehículo+fecha:                 │
│  calculateAndStoreDailyKPIs → invalidateCachesByOrganization      │
└─────────────────────────────────────────────────────────────────┘
```

---

## 6. Puntos a revisar / posibles mejoras

### 6.1 Orden y coherencia
- El orden 1→2→3 es correcto: segmentos/eventos primero, violaciones avanzadas después, KPIs al final.
- El paso 1 usa `--skip-violations`; no genera violaciones básicas. El paso 2 genera violaciones con motor avanzado directamente.

### 6.2 Eficiencia
- El paso 1 omite violaciones con `--skip-violations`; evita trabajo redundante (el paso 2 genera violaciones avanzadas).

### 6.3 `--force` en paso 1
- Sin `--force`, el paso 1 no borra datos existentes y puede fallar por duplicados o datos inconsistentes.
- Con `--force` (como está), borra y regenera. Correcto para post-import.

### 6.4 `--truncate` en paso 2
- No se usa. Correcto: el paso 2 borra por sesión, no hace TRUNCATE global.
- `--truncate` sería útil solo si se quisiera vaciar toda la tabla antes (p. ej. regeneración masiva de todas las orgs).

### 6.5 Ruta de `recalculate-all-kpis`
- El script está en `backend/scripts/` (no `backend/src/scripts/`).
- El `package.json` usa `scripts/recalculate-all-kpis.ts`; desde `backend` funciona.

### 6.6 OrgId parametrizada
- `$OrgId` tiene valor por defecto pero se puede pasar por CLI: `.\scripts\post-import-regenerar.ps1 -OrgId "guid"`.

### 6.7 CWD
- `Set-Location "$PSScriptRoot\..\backend"` → ejecuta desde `backend/`.
- Los 3 comandos `npm run` se ejecutan en ese directorio.

### 6.8 Manejo de errores
- Si un paso falla (`$LASTEXITCODE -ne 0`), se hace `exit 1`.
- No hay rollback; los pasos ya ejecutados quedan aplicados.

---

## 7. Comparación con ingesta automática (IngestionService)

En la ingesta automática (subida de archivos), tras `UploadPostProcessor.process` se hace:

1. `processSessionsWithAdvancedViolations(sessionIds)` → motor avanzado (como paso 2).
2. `AdvancedKPICalculationService.calculateAndStoreDailyKPIs(...)` → KPIs (como paso 3).

El `UploadPostProcessor` genera segmentos, eventos, geocercas y distancia (ya no genera violaciones básicas). Las violaciones se generan siempre con el motor avanzado. El flujo está alineado con los pasos 1→2→3 de este script.

---

## 8. Checklist para revisor externo (ChatGPT u otro)

1. ¿El orden de los 3 pasos es correcto?
2. ¿El uso de `--skip-violations` en el paso 1 es adecuado?
3. ¿Falta algún paso (p. ej. invalidar otros caches, ANALYZE de tablas)?
4. ¿El uso de `--force` en el paso 1 es adecuado para post-import?
5. ¿La ausencia de `--truncate` en el paso 2 es correcta?
6. ¿Hay riesgos de concurrencia si se ejecuta el script mientras el backend está activo?
7. ¿El manejo de errores (exit 1 sin rollback) es aceptable?

---

## 9. Comandos equivalentes manuales

**Recomendado:** usar el script completo desde la raíz del proyecto:
```powershell
.\scripts\post-import-regenerar.ps1 -OrgId "9d91c088-5941-40d7-8ff0-7bcd104fd563" -Concurrency 2
```

Para ejecutar los pasos por separado desde `backend/`:

```powershell
cd backend

# Preflight
npm run preflight:org -- 9d91c088-5941-40d7-8ff0-7bcd104fd563

# Paso 1
npm run regenerar:datos-sesiones -- 9d91c088-5941-40d7-8ff0-7bcd104fd563 --force --skip-violations

# Paso 2
npm run regenerar:violaciones -- 9d91c088-5941-40d7-8ff0-7bcd104fd563 --concurrency 2

# Paso 3
npm run recalcular:kpis -- 9d91c088-5941-40d7-8ff0-7bcd104fd563

# Post-check
npm run postcheck:org -- 9d91c088-5941-40d7-8ff0-7bcd104fd563
```

---

*Documento generado para análisis del script `post-import-regenerar.ps1`.*
