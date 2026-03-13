# Investigación: alto número de incidencias LEVE en informe

**Fecha:** 2026-03-11  
**Contexto:** Informe de últimos 6 meses con número de incidencias LEVE considerado excesivamente alto. Objetivo: documentar causas probables y proponer mejoras.

---

## 1. Resumen del problema

- **Síntoma:** Número muy alto de incidencias LEVE en el informe organizacional.
- **Hipótesis:** Parámetros de detección demasiado sensibles o ausencia de filtros que otros sistemas (p. ej. GENERADOR INFORMES) sí aplican.

---

## 2. Parámetros actuales que afectan al conteo

### 2.1 Umbrales de severidad

| Severidad | Rango SI | Fuente |
|-----------|----------|--------|
| GRAVE | SI < 0.20 | severity.ts |
| MODERADA | 0.20 ≤ SI < 0.35 | severity.ts |
| **LEVE** | **0.35 ≤ SI < 0.50** | severity.ts |
| Sin evento | SI ≥ 0.50 | No se guarda |

**Implicación:** Cualquier episodio con SI mínimo entre 0.35 y 0.50 se clasifica como LEVE. Es un rango amplio (15 puntos porcentuales) que incluye muchas situaciones de conducción normal (curvas suaves, frenadas leves, baches pequeños).

### 2.2 Parámetros de episodios (Lens)

| Parámetro | Valor actual | Efecto |
|-----------|--------------|--------|
| **SI_THRESHOLD (event)** | 0.50 | Se abre episodio cuando SI < 0.50 |
| **END_GAP_MS (episodeGapMs)** | 700 ms | Se cierra episodio si SI ≥ 0.50 durante 700 ms |
| **MAX_EPISODE_MS** | 30 000 ms (30 s) | Fuerza cierre a los 30 s |

### 2.3 Filtros que existen actualmente

| Filtro | GENERADOR INFORMES | DobackSoft |
|--------|--------------------|------------|
| **Duración mínima (minSamples)** | < 3 muestras → descarta | ✅ **Implementado** (3 muestras por defecto, 2026-03-11) |
| **Gap para cerrar** | Regiones contiguas | 700 ms (7 muestras a 10 Hz) |
| **Filtro por confianza** en informe | — | No se aplica |

---

## 3. Causas probables del alto número de LEVE

### 3.1 Episodios muy cortos (sin mínimo de muestras)

**Problema:** Un episodio de **1 o 2 muestras** (100–200 ms a 10 Hz) se guarda como evento completo.

**Ejemplo:** Ruido del sensor o un micro-bache hace que SI baje a 0.45 durante 150 ms y vuelva a subir. Eso genera 1 episodio → 1 evento LEVE.

**GENERADOR INFORMES:** Descarta eventos con `len(seg) < 3` (menos de 3 muestras ≈ 300 ms).

**Código actual (2026-03-11):** `EventDetectorWithGPS.ts` aplica filtro `minSamples` (default 3) tras `buildEpisodes`. Episodios con < 3 muestras se descartan.

### 3.2 Gap de 700 ms muy corto

**Problema:** Si SI oscila alrededor de 0.50 (p. ej. 0.48, 0.52, 0.47, 0.51), cada vez que SI sube a ≥ 0.50 durante 700 ms se cierra un episodio y se abre otro en la siguiente bajada. Varias oscilaciones → varios episodios → varios eventos LEVE para lo que podría ser un solo fenómeno físico.

**Efecto:** Un mismo evento físico (p. ej. curva de 5 s) puede fragmentarse en 2–3 episodios si hay oscilaciones breves por encima de 0.50.

### 3.3 Rango LEVE muy amplio

**Problema:** LEVE cubre SI 0.35–0.50. Incluye:
- Curvas suaves
- Frenadas moderadas
- Baches pequeños
- Variaciones normales del sensor

Muchas situaciones operativas normales caen en este rango.

### 3.4 Sin filtro por confianza en el informe

**Problema:** El informe cuenta todos los eventos de `stability_events` sin filtrar por `confidence`. Eventos con baja confianza (p. ej. GPS lejano, interpolado) se cuentan igual que los de alta confianza.

### 3.5 Umbral de detección (0.50) posiblemente bajo

**Problema:** Si el umbral de evento fuera 0.45 en lugar de 0.50, solo se detectarían episodios con SI < 0.45, reduciendo los LEVE más cercanos a 0.50 (que son los más suaves).

---

## 4. Recomendaciones de mejora

### 4.1 Añadir mínimo de muestras por episodio (prioridad alta)

**Acción:** Filtrar episodios con menos de N muestras antes de guardar.

**Valor sugerido:** 3–5 muestras (300–500 ms a 10 Hz), alineado con GENERADOR INFORMES.

**Implementación:** `Lens` ya tiene `minSamples` en el schema; no se usa en `buildEpisodes`. Añadir filtro tras `buildEpisodes`:

```ts
// Si lens tiene minSamples, filtrar episodios muy cortos
const minSamples = lensConfig?.config?.rules?.minSamples ?? 3;
const episodiosFiltrados = episodios.filter(e => e.samples.length >= minSamples);
```

**Impacto esperado:** Reducción notable de eventos LEVE por micro-dips y ruido.

### 4.2 Aumentar END_GAP_MS (prioridad media)

**Acción:** Subir `episodeGapMs` de 700 ms a 1000–1500 ms.

**Efecto:** Se requiere un tramo más largo con SI ≥ 0.50 para cerrar el episodio. Menos fragmentación por oscilaciones breves.

**Implementación:** Crear o actualizar lente con `episodeGapMs: 1200` (o 1500).

**Riesgo:** Episodios que antes se separaban por un gap corto podrían fusionarse. Revisar con datos reales.

### 4.3 Ajustar umbral LEVE (prioridad media)

**Opciones:**

- **A)** Subir el umbral de evento de 0.50 a 0.45: solo se detectarían episodios con SI < 0.45. Menos eventos LEVE “suaves” (0.45–0.50).
- **B)** Reducir el rango LEVE: p. ej. LEVE = 0.40–0.50 en lugar de 0.35–0.50. Lo que antes era LEVE entre 0.35 y 0.40 pasaría a MODERADA o se podría excluir según criterio.

**Implementación:** Cambiar `thresholds.event` en el lente o `SEVERITY_THRESHOLDS` en `severity.ts`.

### 4.4 Filtro por confianza en el informe (prioridad baja)

**Acción:** Añadir parámetro opcional `minConfidence` (p. ej. 0.7) en `queryStabilityAggregation` para excluir eventos con `confidence < minConfidence`.

**Implementación:** Cláusula `AND (se.confidence IS NULL OR se.confidence >= $minConfidence)` en el SQL.

### 4.5 Filtro por duración mínima en informe (prioridad baja)

**Acción:** Excluir del informe eventos con duración < X segundos (calculada a partir de `details` o de una columna específica si existe).

**Implementación:** Requiere persistir duración del episodio si no está ya guardada.

---

## 5. Plan de acción sugerido

| Fase | Acción | Esfuerzo | Impacto esperado | Estado |
|------|--------|----------|------------------|--------|
| 1 | Añadir `minSamples` (3–5) en filtro post-episodios | 1–2 h | Alto | **Implementado** (2026-03-11) |
| 2 | Crear lente de prueba con `episodeGapMs: 1200` y comparar conteos | 1 h | Medio | Pendiente |
| 3 | Evaluar subir umbral de evento a 0.45 (lente) | 30 min | Medio | Pendiente |
| 4 | Script de diagnóstico: distribución de duración de episodios y muestras | 2–3 h | Diagnóstico | **Implementado** (2026-03-11) |

**Nota:** El filtro `minSamples` usa config del lente (`rules.minSamples`). Lentes existentes sin `minSamples` usan default 3. Para aplicar a nuevos lentes: ejecutar `npx ts-node backend/src/scripts/initialize-default-lens.ts` o actualizar lentes en BD con `rules.minSamples: 3`.

---

## 5b. Cómo reprocesar sesiones existentes (aplicar minSamples)

Los eventos ya guardados en BD **no** se modifican automáticamente. Para recalcular eventos con el nuevo filtro `minSamples` hay que **eliminar los eventos actuales y regenerarlos** con `EventDetectorWithGPS` (que ya aplica minSamples).

### Opción A: API (desde frontend o Postman)

1. **Una sesión:**
   ```
   POST /api/generate-events/session/:sessionId
   Body: { "force": true }
   ```
   Requiere autenticación + `organizationId` en contexto (requireOrg).

2. **Todas las sesiones de la organización:**
   ```
   POST /api/generate-events
   Body: { "force": true }
   ```
   Elimina eventos existentes y regenera para todas las sesiones de la org del usuario.

### Opción B: Script desde terminal

**Script recomendado (versión mejorada, solo eventos):**
```bash
cd backend
npx ts-node --transpile-only src/scripts/regenerar-datos-sesiones-mejorado.ts <organizationId> --force --only-events
```

**Script completo (eventos + segmentos + violaciones):**
```bash
cd backend
npm run regenerar:datos-sesiones -- <organizationId> --force
# O con filtro por fecha:
npm run regenerar:datos-sesiones -- <organizationId> --force --from-date 2025-09-01
```

**Advertencia:** El reprocesamiento masivo puede tardar mucho (minutos u horas según número de sesiones). Ejecutar en horario de baja carga.

### Opción C: Botón en Ingesta Automática (UI)

En la página **Ingesta Automática** (`/ingestion`), junto a "Regenerar todo servidor", hay un botón **"Regenerar eventos (minSamples)"** que ejecuta la misma operación (solo eventos) para la organización actual. Abre un diálogo de confirmación y lanza el proceso en segundo plano.

---

## 6. Script de diagnóstico (implementado)

**Ejecución:**
```bash
cd backend
npm run diagnostico:episodios
# O con filtros:
npm run diagnostico:episodios -- <orgId>
npm run diagnostico:episodios -- <orgId> 2025-09-01 2026-03-11
```

**Salida:** Conteo por severidad, distribución de samplesCount, histograma de episodios cortos, confianza media y eventos que habrían sido filtrados por minSamples=3.

---

## 6b. Script de diagnóstico propuesto (SQL original)

Para validar hipótesis antes de cambiar parámetros:

```sql
-- Distribución de eventos LEVE por duración (si se guarda duration en details)
-- O por número de muestras si se añade al schema

-- Conteo por severidad en el período
SELECT severity, COUNT(*) 
FROM stability_events se
JOIN "Session" s ON s.id = se.session_id
WHERE se.timestamp >= '2025-09-01' AND se.timestamp < '2026-03-01'
  AND s."organizationId" = :orgId
GROUP BY severity;

-- Eventos con confidence baja
SELECT severity, COUNT(*), AVG(confidence)
FROM stability_events se
JOIN "Session" s ON s.id = se.session_id
WHERE se.timestamp >= '2025-09-01' AND se.timestamp < '2026-03-01'
  AND s."organizationId" = :orgId
GROUP BY severity;
```

**Nota:** Si no se guarda duración de episodio ni número de muestras, habría que añadirlo al schema o a `details` para poder diagnosticar episodios cortos.

---

## 7. Archivos relevantes

| Archivo | Cambios |
|---------|---------|
| `backend/scripts/diagnostico-episodios-incidencias.ts` | Script de diagnóstico (npm run diagnostico:episodios) |
| `backend/src/services/EventDetectorWithGPS.ts` | Filtro `minSamples` tras `buildEpisodes` |
| `backend/src/services/LensService.ts` | `minSamples` en config por defecto |
| `backend/src/utils/severity.ts` | Umbrales LEVE (si se decide modificar) |
| `prisma/schema.prisma` | Lente: `episodeGapMs`, `minSamples` |
| `backend/src/services/OrgVehiclesIncidentsReportService.ts` | Filtro `minConfidence` opcional |

---

## 8. Referencias

- GENERADOR INFORMES: `if len(seg) < 3: continue` (APROVECHAMIENTO_GENERADOR_INFORMES_DOBACKSOFT.md)
- `docs/AUDITORIA/FLUJO_COMPLETO_SUBIDA_A_INFORME_DETALLADO.md`
- `docs/AUDITORIA/REVISION_EXHAUSTIVA_FLUJO_INGESTA_INFORME.md`
- `backend/src/services/EventDetectorWithGPS.ts` (buildEpisodes, L349-446)
- `backend/src/utils/severity.ts`
