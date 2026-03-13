# Comparación: GENERADOR INFORMES vs Sistema Actual (DobackSoft)

**Fecha:** 2026-03-11  
**Objetivo:** Revisar el GENERADOR INFORMES y compararlo con el sistema actual DobackSoft, identificando coincidencias, diferencias y oportunidades de mejora.

**Fuentes:** `docs/MODULOS/estabilidad/ANALISIS_GENERADOR_INFORMES_APP.md`, `docs/CALIDAD/analisis/APROVECHAMIENTO_GENERADOR_INFORMES_DOBACKSOFT.md`, `docs/AUDITORIA/REVISION_EXHAUSTIVA_FLUJO_INGESTA_INFORME.md`, código actual.

---

## Índice

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Clasificación de eventos](#2-clasificación-de-eventos)
3. [Detección de eventos](#3-detección-de-eventos)
4. [Generación de informes](#4-generación-de-informes)
5. [Visualización y gráficas](#5-visualización-y-gráficas)
6. [Parseo y procesamiento de archivos](#6-parseo-y-procesamiento-de-archivos)
7. [Matriz comparativa](#7-matriz-comparativa)
8. [Conclusiones y recomendaciones](#8-conclusiones-y-recomendaciones)

---

## 1. Resumen ejecutivo

### 1.1 GENERADOR INFORMES (referencia)

Sistema Python/Streamlit con:

- **Parser de archivos DOBACK** (con/sin marcas de tiempo, normalización SI)
- **Detección de eventos** por regiones contiguas
- **Clasificación descriptiva** en 6 tipos (curva rápida, pendiente lateral, rotonda, contramanillar, bache, combinación leve)
- **Generación de informes Word (.docx)** con gráficas, portada, resumen, puntos críticos, comentarios didácticos
- **Visualización** con múltiples ejes Y (SI, roll, yaw rate)
- **Corrección de drift** de roll
- **Procesamiento de señales** (resampleo, suavizado, detección de valores RAW)

### 1.2 Sistema actual DobackSoft (StabilSafe V3)

- **Ingesta automática** (GPS + ESTABILIDAD + ROTATIVO obligatorios)
- **Procesamiento** con UnifiedFileProcessorV2, SessionDetectorV2, TemporalCorrelator, SessionValidator
- **Detección de eventos** con EventDetectorWithGPS (episodios, umbral SI 0.50, lente configurable)
- **Clasificación descriptiva** en 6 tipos (descriptiveEventClassification.ts, basado en GENERADOR INFORMES)
- **Tipos técnicos** (VUELCO_INMINENTE, DERIVA_PELIGROSA, etc.) + canonicalizer
- **Informes PDF** (organizacional, fichas por vehículo, con filtro de severidad)
- **Informes Word** (WordExportService, FormacionReportService)
- **Visualización** con gráficas SI, roll/pitch, velocidad lateral (Chart.js, ConfigurableStabilityChart, RollPitchChart)

---

## 2. Clasificación de eventos

### 2.1 GENERADOR INFORMES

| Tipo | Condición |
|------|-----------|
| Curva rápida | `mean_ay > 0.8` Y `mean_gz > 8` |
| Pendiente lateral | `mean_roll > 15` Y `mean_gz < 5` |
| Rotonda / giro sostenido | `dur > 120` muestras Y `mean_gz > 8` Y `mean_roll > 10` |
| Contramanillar / zigzag | `max(|ay|) > 0.45` Y `yaw_range > 20` Y `dur < 120` |
| Bache / terreno irregular | `max(|roll|) > 10` Y `mean_gz < 5` |
| Combinación leve | Default |

**Dirección:** `roll_mean > 0` → giro a derechas; `roll_mean < 0` → giro a izquierdas.

### 2.2 Sistema actual DobackSoft

**Ubicación:** `backend/src/utils/descriptiveEventClassification.ts`

| Tipo | Condición |
|------|-----------|
| CURVA_RAPIDA | meanAy > 0.8 m/s² y meanGz > 8 rad/s (o °/s si > 100) |
| PENDIENTE_LATERAL | meanRoll > 15° y meanGz < 5 rad/s |
| ROTONDA_GIRO_SOSTENIDO | duration > 120 muestras, meanGz > 8, meanRoll > 10° |
| CONTRAMANILLAR_ZIGZAG | maxAy > 0.45 m/s², yawRange > 20 rad/s, duration < 120 |
| BACHE_TERRENO_IRREGULAR | maxRoll > 10° y meanGz < 5 rad/s |
| COMBINACION_LEVE | fallback |

**Uso:** `EventDetectorWithGPS` llama a `classifyEventDescriptively()` y usa `CURVA_RAPIDA` para añadir `CURVA_RAPIDA_DERECHA`/`CURVA_RAPIDA_IZQUIERDA` en `detectarTiposEvento`.

**Dirección:** `calcularDireccionManiobra()` usa roll (prioridad 1) si |roll| > 5°; ax (prioridad 2) si |ax| > 0.5 m/s².

### 2.3 Comparación

| Aspecto | GENERADOR INFORMES | DobackSoft | Estado |
|---------|--------------------|------------|--------|
| 6 tipos descriptivos | Sí | Sí | ✅ Paridad |
| Criterios de clasificación | ay, gz, roll, duración | ay, gz, roll, duración | ✅ Similar |
| Dirección del giro | roll | roll + ax | ✅ Paridad |
| Unidades en umbrales | gz en °/s (asumido) | gz normalizado según escala | ✅ Mejorado |

---

## 3. Detección de eventos

### 3.1 GENERADOR INFORMES

- **Umbral:** SI ≤ 70% (configurable)
- **Regiones contiguas** donde SI ≤ umbral
- **Filtro mínimo:** < 3 muestras descartadas
- **Métricas:** min_estabilidad, media_estabilidad, ay_max, yaw_rate_medio_abs, roll_medio
- **Clasificación automática** por evento
- **Mínimos locales con prominencia** (depende de versión)

### 3.2 Sistema actual DobackSoft

**Ubicación:** `backend/src/services/EventDetectorWithGPS.ts`

- **Umbral:** SI < 0.50 (50%), configurable por lente (`lens.config.thresholds.event`)
- **Episodios:** regiones contiguas con `gap >= END_GAP_MS` (700 ms) para cerrar
- **MAX_EPISODE_MS:** 30 s — episodios largos se fragmentan
- **Filtro mínimo:** implícito en episodios (gap mínimo)
- **Correlación GPS:** ventana ±5 s
- **Prioridad GPS:** eventos con GPS tienen prioridad; sin GPS se omiten si hay evento en ±30 s
- **Severidad:** GRAVE (SI < 20%), MODERADA (20–35%), LEVE (35–50%)

### 3.3 Comparación

| Aspecto | GENERADOR INFORMES | DobackSoft | Estado |
|---------|--------------------|------------|--------|
| Umbral de detección | 70% (configurable) | 50% (fijo por defecto) | ⚠️ Diferente |
| Regiones contiguas | Sí | Sí (episodios) | ✅ Paridad |
| Duración mínima | < 3 muestras | Filtra por gap | ✅ Similar |
| Mínimos locales / prominencia | Sí (en algunas versiones) | No | ⚠️ Faltante |
| Clasificación por riesgo | Leve/Moderado/Grave | GRAVE/MODERADA/LEVE | ✅ Paridad |
| Correlación GPS | No | Sí | ✅ Mejorado |
| Fragmentación por MAX_EPISODE_MS | No | Sí (30 s) | ⚠️ Diferente |

---

## 4. Generación de informes

### 4.1 GENERADOR INFORMES

**Formato:** Word (.docx)

**Estructura:**

1. Portada (logo, título, cliente, vehículo, autor, fecha)
2. Resumen (muestras, SI mínimo, SI medio)
3. Puntos críticos (tabla N puntos de menor estabilidad)
4. Gráficas: SI vs tiempo, inclinaciones vs tiempo, velocidad angular vs tiempo
5. Análisis detallado por evento (máx. 4/día):
   - Gráfica en color
   - Comentarios didácticos (diagnóstico, explicación, lectura, interpretación, riesgo, recomendaciones)
6. Conclusiones con patrones identificados

**Tecnología:** python-docx, plotly, kaleido (PNG export).

### 4.2 Sistema actual DobackSoft

**PDF:**

- **OrgVehiclesIncidentsReportService:** reporte organizacional (vehículos, estabilidad, velocidad)
- **VehicleReportFichaService:** fichas por vehículo (conducción, velocidad por vía, estabilidad por severidad, claves operativas)
- **PDFExportService:** `generateOrgVehiclesFichaPDF` con portada, resumen, metodología, fichas por vehículo
- **Filtro de severidad:** `all` | `moderada_grave` | `grave` (GET, POST PDF, PDF)

**Word:**

- **WordExportService:** `generateWordReport` con portada, resumen, puntos críticos, gráficas, mapas, narrativas, análisis IA
- **FormacionReportService:** usa WordExportService para reportes de formación
- **Rutas:** `POST /api/word-export/generate`

**Estructura:**

- Portada, metadatos, resumen, puntos críticos, gráficas, mapas, narrativas, análisis IA
- **Limitaciones:** gráficas embebidas dependen de `buildCharts`/`buildMaps`; formato básico vs. GENERADOR INFORMES

### 4.3 Comparación

| Aspecto | GENERADOR INFORMES | DobackSoft | Estado |
|---------|--------------------|------------|--------|
| Formato Word | Sí (.docx) | Sí (.docx) | ✅ Paridad |
| Formato PDF | No (solo Word) | Sí (PDF) | ✅ Mejorado |
| Portada | Sí | Sí | ✅ Paridad |
| Resumen | Sí | Sí | ✅ Paridad |
| Puntos críticos | Tabla N puntos | Sí | ✅ Paridad |
| Gráficas embebidas | Sí (PNG) | Sí (parcial) | ⚠️ Parcial |
| Comentarios didácticos por evento | Sí (6 secciones) | Narrativas, IA | ⚠️ Diferente |
| Filtro por severidad | No | Sí | ✅ Mejorado |
| Informe organizacional | No | Sí | ✅ Mejorado |
| Fichas por vehículo | No | Sí | ✅ Mejorado |

---

## 5. Visualización y gráficas

### 5.1 GENERADOR INFORMES

- **SI vs tiempo:** eje Y1 (0–100%)
- **Roll vs tiempo:** eje Y2 (izquierda)
- **Roll rate vs tiempo:** eje Y3 (derecha, punteado)
- **Modo múltiples ejes Y** (por defecto)
- **Líneas verticales** en eventos
- **Exportación PNG** 1200×550px, escala 2×
- **Plotly** interactivo

### 5.2 Sistema actual DobackSoft

**Ubicación:** `frontend/src/components/`

- **ConfigurableStabilityChart / EnhancedStabilityChart:** LTR, SSF, DRS, SSC, roll, pitch, lateralAcceleration, speed
- **RollPitchChart:** roll y pitch vs tiempo
- **StabilityChart:** gráfica principal de estabilidad
- **Chart.js** (react-chartjs-2)
- **Decimación:** MAX_POINTS 2000 para rendimiento

**Variables mostradas:**

- LTR, SSF, DRS, SSC, roll, pitch, lateralAcceleration, speed
- **No hay gráfica dedicada de SI vs tiempo** con el mismo nombre que en GENERADOR INFORMES (LTR/SSF son equivalentes)
- **No hay gráfica de velocidad angular (yaw rate / gz)** en frontend

### 5.3 Comparación

| Aspecto | GENERADOR INFORMES | DobackSoft | Estado |
|---------|--------------------|------------|--------|
| SI vs tiempo | Sí | Sí (LTR/SSF) | ✅ Paridad |
| Roll/pitch vs tiempo | Sí | Sí (RollPitchChart) | ✅ Paridad |
| Velocidad angular (yaw rate) vs tiempo | Sí | No | ⚠️ Faltante |
| Múltiples ejes Y | Sí | Sí (configurable) | ✅ Paridad |
| Exportación PNG | Sí | Parcial | ⚠️ Parcial |
| Líneas en eventos | Sí | Sí (en algunas vistas) | ✅ Paridad |

---

## 6. Parseo y procesamiento de archivos

### 6.1 GENERADOR INFORMES

- **Parseo:** cabecera `ESTABILIDAD;dd/mm/yyyy hh:mm:ss;EQUIPO;...`
- **Modo sin marcas:** timestamps generados con frecuencia configurable (default 100 Hz)
- **Normalización SI:** 0–100 → 0–1
- **Corrección drift:** regresión lineal de roll vs tiempo, corrección opcional
- **Procesamiento:** resampleo uniforme, 4 métodos de suavizado (media móvil, mediana, Savitzky-Golay, EMA)
- **Detección RAW:** valores fuera de rangos físicos, conversión LSB

### 6.2 Sistema actual DobackSoft

**Ubicación:** `backend/src/services/upload/`, parsers en `parseEstabilidadRobust`, etc.

- **Parseo:** cabecera `ESTABILIDAD;dd/mm/yyyy hh:mm:ss;EQUIPO;...`
- **Marcas de tiempo:** obligatorias en el flujo actual (archivos sin marcas no se procesan en ingesta)
- **Normalización SI:** `validateAndNormalizeSI()` — si SI > 1.5 interpreta como porcentaje
- **Corrección drift:** no implementada
- **Grupos:** GPS + ESTABILIDAD + ROTATIVO obligatorios para ingesta
- **Procesamiento:** SessionDetectorV2, TemporalCorrelator, SessionValidator

### 6.3 Comparación

| Aspecto | GENERADOR INFORMES | DobackSoft | Estado |
|---------|--------------------|------------|--------|
| Parseo cabecera | Sí | Sí | ✅ Paridad |
| Archivos sin marcas | Sí | No (ingesta exige formato) | ⚠️ Faltante |
| Normalización SI | Sí | Sí | ✅ Paridad |
| Corrección drift | Sí | No | ⚠️ Faltante |
| Resampleo uniforme | Sí | No explícito | ⚠️ Faltante |
| Suavizado | 4 métodos | No explícito | ⚠️ Faltante |
| Detección RAW | Sí | No | ⚠️ Faltante |
| Correlación GPS | No | Sí | ✅ Mejorado |
| Grupos de archivos | No | Sí (tríada) | ✅ Mejorado |

---

## 7. Matriz comparativa

| Funcionalidad | GENERADOR INFORMES | DobackSoft | Estado | Prioridad |
|---------------|--------------------|------------|--------|-----------|
| Clasificación 6 tipos descriptivos | Sí | Sí | ✅ Paridad | - |
| Dirección del giro | roll | roll + ax | ✅ Paridad | - |
| Umbral eventos | 70% (configurable) | 50% (lente) | ⚠️ Diferente | Media |
| Regiones contiguas | Sí | Sí | ✅ Paridad | - |
| Mínimos locales / prominencia | Sí (algunas versiones) | No | ⚠️ Faltante | Baja |
| Filtro severidad en informe | No | Sí | ✅ Mejorado | - |
| Informe Word | Sí | Sí | ✅ Paridad | - |
| Informe PDF | No | Sí | ✅ Mejorado | - |
| Informe organizacional | No | Sí | ✅ Mejorado | - |
| Informe fichas por vehículo | No | Sí | ✅ Mejorado | - |
| Informe formación | No | Sí | ✅ Mejorado | - |
| Puntos críticos | Sí | Sí | ✅ Paridad | - |
| Comentarios didácticos por evento | Sí (6 secciones) | Narrativas, IA | ⚠️ Diferente | Media |
| Gráfica SI vs tiempo | Sí | Sí (LTR/SSF) | ✅ Paridad | - |
| Gráfica roll/pitch | Sí | Sí | ✅ Paridad | - |
| Gráfica velocidad angular | Sí | No | ⚠️ Faltante | Media |
| Exportación PNG gráficas | Sí | Parcial | ⚠️ Parcial | Baja |
| Archivos sin marcas | Sí | No | ⚠️ Faltante | Baja |
| Corrección drift | Sí | No | ⚠️ Faltante | Media |
| Resampleo / suavizado | Sí | No | ⚠️ Faltante | Baja |
| Detección RAW | Sí | No | ⚠️ Faltante | Baja |
| Correlación GPS | No | Sí | ✅ Mejorado | - |
| Ingesta automática | No | Sí | ✅ Mejorado | - |
| Multi-tenant | No | Sí | ✅ Mejorado | - |

---

## 8. Conclusiones y recomendaciones

### 8.1 Estado actual

**DobackSoft ha incorporado:**

- Clasificación descriptiva de 6 tipos (basada en GENERADOR INFORMES)
- Generación Word (WordExportService)
- Gráficas de roll/pitch y SI/estabilidad
- Informes organizacionales y fichas por vehículo con filtro de severidad
- Correlación GPS, ingesta automática, multi-tenant

**Faltan respecto al GENERADOR INFORMES:**

1. **Gráfica de velocidad angular (yaw rate / gz)** en frontend
2. **Comentarios didácticos estructurados** por evento (6 secciones como en GENERADOR INFORMES)
3. **Corrección de drift** de roll
4. **Archivos sin marcas de tiempo** (parseo opcional)
5. **Procesamiento de señales** (resampleo, suavizado, detección RAW)
6. **Mínimos locales con prominencia** en detección

### 8.2 Recomendaciones

| Prioridad | Acción | Esfuerzo |
|-----------|--------|----------|
| Media | Añadir gráfica de velocidad angular (gz) en módulo Estabilidad | 1–2 días |
| Media | Extender comentarios didácticos en informes (estructura 6 secciones) | 2–3 días |
| Media | Evaluar corrección de drift en backend (opcional por sesión) | 2–3 días |
| Baja | Soporte para archivos sin marcas (si hay demanda) | 3–4 días |
| Baja | Resampleo/suavizado (si se detectan artefactos) | 2–3 días |

### 8.4 Explicación: Mínimos locales con prominencia (punto 8)

**Qué es:** En lugar de tratar toda la región contigua donde SI < umbral como un solo evento, el método de mínimos locales busca los **picos negativos** (mínimos de SI) dentro de esa región y los filtra por **prominencia**.

**Prominencia:** Cuánto destaca un mínimo respecto a su entorno. Un mínimo con prominencia alta es un valle claro; uno con prominencia baja puede ser ruido o una ondulación dentro de un valle más amplio.

**Ejemplo:** Si el SI baja a 0.35 durante 45 segundos con varias ondulaciones (0.35 → 0.42 → 0.38 → 0.40 → 0.35):

- **Sistema actual (regiones contiguas):** Un solo episodio de 45 s.
- **Con mínimos locales:** Podrían identificarse 2–3 eventos distintos (cada valle local con prominencia suficiente).

**Ventaja:** Permite separar varios eventos dentro de una misma zona inestable prolongada (p. ej. varias curvas en una rotonda vs. una sola curva larga).

**Implementación típica:** Usar `scipy.signal.find_peaks` con `prominence` en Python, o un algoritmo equivalente en TypeScript que detecte mínimos locales y calcule prominencia respecto a los máximos circundantes.

**Prioridad:** Baja — refinamiento avanzado; el sistema actual ya detecta correctamente las regiones de riesgo.

---

### 8.5 Referencias

- `docs/MODULOS/estabilidad/ANALISIS_GENERADOR_INFORMES_APP.md`
- `docs/CALIDAD/analisis/APROVECHAMIENTO_GENERADOR_INFORMES_DOBACKSOFT.md`
- `docs/AUDITORIA/REVISION_EXHAUSTIVA_FLUJO_INGESTA_INFORME.md`
- `backend/src/utils/descriptiveEventClassification.ts`
- `backend/src/services/EventDetectorWithGPS.ts`
- `backend/src/services/WordExportService.ts`
- `backend/src/services/VehicleReportFichaService.ts`
- `frontend/src/components/stability/RollPitchChart.tsx`
- `frontend/src/components/EnhancedStabilityChart.tsx`

---

*Documento generado en la revisión comparativa GENERADOR INFORMES vs sistema actual (2026-03-11).*
