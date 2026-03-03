# Motor de Velocidad SE3.2 — Definition of Done

**Versión congelada:** `analysisVersion = 'SE3.2'`  
**Fecha cierre:** 2026-03-03

---

## Criterios de aceptación (DoD)

| Criterio | Objetivo | Verificación |
|----------|----------|--------------|
| NO_EVIDENCE | < 5% | `npm run validacion:motor-velocidad` |
| motorway/trunk matched dist<15 en NO_EVIDENCE | ~0 | `npm run validacion:motor-velocidad` |
| Reporte violaciones por km/hora estable | Sanity report coherente | `npm run sanity:report-motor-velocidad` |
| Filtro vía paralela (service/parking/residential) | Activo en corredor motorway/trunk | Código: `speedAnalyzer.ts` filteredTop3 |
| Sesiones distintas | Mismo valor en validación y sanity | Ambos usan `speed-filter-utils.ts` |

---

## Comandos de verificación

```powershell
# 1. Regenerar violaciones (si hace falta)
cd backend
npm run regenerar:violaciones

# 2. Validación técnica (NO_EVIDENCE, fuentes OSM)
npm run validacion:motor-velocidad

# 3. Sanity report de negocio (violaciones/100km, /hora, por rotativo/confirmation/roadType)
npm run sanity:report-motor-velocidad
```

---

## Regla de negocio

**Límite final = min(DGT camión, límite real de la vía)**

- Evidencia OSM/zone/valhalla bien aplicada.
- Prioridad roadLimitReal: wayId > spatial > valhalla.
- Filtro spatial: en corredor motorway/trunk se descartan candidatos con `highway in (service, parking_aisle, residential)` para evitar falsos de vía paralela.

---

## viterbiContinuityOverride (antes overrideApplied)

**Definición:** % de puntos donde Viterbi eligió una fuente distinta al canonical por punto. No es `min(truckLimit, roadLimitReal)` — es "el corredor dominante en ventana temporal prevaleció sobre el candidato natural". Valor alto (ej. 70%) es esperable en trayectorias con saltos de matching.

---

## Unidades y fallbacks

| Campo | Unidad | Fallback si null |
|-------|--------|------------------|
| matcheddistance | metros | — |
| matchedduration | segundos | endTime - startTime (ms→s) |

---

## Scripts relacionados

| Script | Propósito |
|--------|-----------|
| `validacion:motor-velocidad` | Métricas técnicas (NO_EVIDENCE, limitSource, sesiones distintas). Filtro: analysisVersion + 2h. |
| `sanity:report-motor-velocidad` | Métricas de negocio: violaciones/100km y /hora (global, rotativoOn, rotativoOff), roadLimitReal, finalLimit, top 10 sesiones por densidad. Mismo filtro. |
| `regenerar:violaciones` | Regenera violaciones para todas las sesiones. |
