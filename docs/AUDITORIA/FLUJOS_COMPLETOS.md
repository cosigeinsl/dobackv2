# 🔄 FLUJOS COMPLETOS DOBACKSOFT

**Fecha:** 2025-11-17  
**Objetivo:** Documentar flujos end-to-end desde subida hasta visualización

---

## 📤 FLUJO 1: SUBIDA DE ARCHIVOS

### Descripción
Flujo completo desde que se suben archivos hasta que se persisten en la base de datos.

### Pasos

```
1. Usuario sube archivos (GPS, CAN, Estabilidad, Rotativo)
   ↓
2. Frontend: FileUploadManager.tsx
   - Valida tipos de archivo
   - Prepara FormData
   ↓
3. HTTP POST /api/sessions/upload
   - Headers: Authorization, organizationId
   ↓
4. Backend: routes/sessionsUpload.ts
   - Valida autenticación
   - Valida organizationId
   ↓
5. Backend: UnifiedFileProcessorV2
   - Agrupa archivos por sesión
   - Detecta sesiones (1-62 por archivo)
   ↓
6. Backend: Parsers (sessionParsers.ts)
   - parseGPSFile() → Valida coordenadas, velocidad
   - parseStabilityFile() → Normaliza SI a [0,1]
   - parseRotativoFile() → Parsea estados 0,1,2
   - parseCANFile() → Parsea datos CAN
   ↓
7. Backend: TemporalCorrelator
   - Correlaciona archivos por tiempo (±5 min)
   - GPS es "ancla" (obligatorio)
   ↓
8. Backend: SessionValidator
   - Valida duración mínima (30 seg)
   - Valida GPS válido (>30%)
   ↓
9. Backend: Persistencia
   - Crea Session en BD
   - Inserta GpsMeasurement (lotes de 5000)
   - Inserta StabilityMeasurement (lotes de 5000)
   - Inserta RotativoMeasurement (lotes de 5000)
   - Inserta CanMeasurement (lotes de 5000)
   ↓
10. Backend: Generación de Segmentos
    - generateOperationalSegments()
    - Calcula claves 0-5
    - Inserta operational_state_segments
    ↓
11. Backend: Generación de Eventos
    - Detecta eventos de estabilidad
    - Inserta stability_events
    ↓
12. Respuesta al Frontend
    - Retorna resumen de procesamiento
    - Incluye sesiones creadas, errores, warnings
```

### Validación
- ✅ Todos los datos provienen de archivos crudos
- ✅ Parsers validan y filtran datos inválidos
- ✅ Correlación temporal asegura datos sincronizados
- ✅ Persistencia en lotes optimiza rendimiento

---

## 📊 FLUJO 2: CÁLCULO DE KPIs

### Descripción
Flujo desde que se solicitan KPIs hasta que se muestran en el frontend.

### Pasos

```
1. Usuario selecciona filtros (fechas, vehículos)
   ↓
2. Frontend: useKPIs hook
   - Resuelve IDs de vehículos (nombre → GUID)
   - Construye filtros API
   ↓
3. HTTP GET /api/kpis/summary?from=...&to=...&vehicleIds[]=...
   - Headers: Authorization, organizationId
   ↓
4. Backend: routes/kpis.ts
   - Valida autenticación
   - Valida organizationId
   - Verifica cache (Redis, 5 min)
   ↓
5. Backend: KPICalculationService.calculateRealKPIs()
   - Obtiene sesiones filtradas
   - Calcula distancia: Haversine entre puntos GPS
   - Calcula tiempo parque: SUM(durationSeconds) WHERE clave = 1
   - Calcula tiempo taller: SUM(durationSeconds) WHERE clave = 0
   - Calcula rotativo: Conteo de mediciones ON / Total
   - Calcula eventos: Desde stability_events
   - Calcula claves: Desde operational_state_segments
   ↓
6. Backend: Formatea respuesta
   - Convierte segundos a HH:MM
   - Redondea valores
   - Estructura JSON
   ↓
7. Backend: Guarda en cache
   - Clave: kpi:summary:{hash_filtros}
   - TTL: 5 minutos
   ↓
8. Respuesta al Frontend
   - JSON con todos los KPIs calculados
   ↓
9. Frontend: Recibe y muestra
   - Formatea para visualización
   - Muestra en componentes (KPICard, etc.)
   - NO calcula nada, solo muestra
```

### Validación
- ✅ Cálculos desde datos crudos (GPS, segmentos, eventos)
- ✅ Fórmulas correctas (Haversine, segmentos)
- ✅ Frontend solo visualiza, no calcula
- ✅ Cache optimiza rendimiento

---

## 🔑 FLUJO 3: GENERACIÓN DE SEGMENTOS OPERACIONALES

### Descripción
Flujo desde datos GPS y rotativo hasta segmentos operacionales (claves 0-5).

### Pasos

```
1. Datos en BD: GPS + Rotativo + Geocercas
   ↓
2. Backend: generateOperationalSegments(sessionId)
   - Obtiene GPS ordenados por timestamp
   - Obtiene Rotativo ordenado por timestamp
   - Obtiene geocercas (parques, talleres)
   ↓
3. Backend: Clasificación punto por punto
   Para cada punto GPS:
     - Determina zona (parque/taller/fuera) usando PostGIS
     - Determina estado rotativo (ON/OFF con hold time)
     - Calcula movimiento (velocidad >= 5 km/h OR distancia >= 50m)
     - Determina clave según lógica:
       * Clave 0: enTaller && stationary && rotativo !== 1
       * Clave 1: enParque
       * Clave 2: rotativo > 0 && moving && fueraParque
       * Clave 3: rotativo > 0 && stationary && fueraParque
       * Clave 5: rotativo === 0 && fueraParque
   ↓
4. Backend: Agrupa en segmentos
   - Agrupa puntos consecutivos con misma clave
   - Cierra segmento si:
     * Cambia clave
     * Gap > 600 segundos
   - Duración mínima: 5 segundos
   ↓
5. Backend: Persiste segmentos
   - Inserta en operational_state_segments
   - Campos: sessionId, clave, startTime, endTime, durationSeconds
   ↓
6. Segmentos disponibles para KPIs
   - Usados por KPICalculationService
   - Usados por AdvancedKPICalculationService
```

### Validación
- ✅ Segmentos generados desde datos crudos (GPS + Rotativo)
- ✅ Lógica de claves documentada y correcta
- ✅ PostGIS para determinación de zonas
- ✅ Hold time para rotativo (5 min ON, 12h OFF)

---

## 📈 FLUJO 4: VISUALIZACIÓN EN FRONTEND

### Descripción
Flujo desde solicitud de datos hasta visualización en pantalla.

### Pasos

```
1. Usuario navega a módulo (Panel, Estabilidad, etc.)
   ↓
2. Frontend: Componente carga
   - Ejecuta hook (useKPIs, useTelemetryData, etc.)
   ↓
3. Frontend: Hook hace llamada API
   - Construye URL con filtros
   - Incluye headers (Authorization)
   ↓
4. Backend: Procesa request
   - Valida autenticación
   - Filtra por organizationId
   - Calcula datos desde BD
   - Retorna JSON
   ↓
5. Frontend: Recibe datos
   - Hook actualiza estado
   - Componente re-renderiza
   ↓
6. Frontend: Visualización
   - Formatea números (2.5 → "2.5 km")
   - Formatea tiempos (150 → "02:30")
   - Muestra en tarjetas, gráficas, tablas
   - NO calcula valores, solo formatea
```

### Validación
- ✅ Frontend no calcula, solo visualiza
- ✅ Datos provienen del backend
- ✅ Formateo solo visual, no afecta valores

---

## 🔄 FLUJO 5: EXPORTACIÓN PDF

### Descripción
Flujo desde solicitud de exportación hasta generación de PDF.

### Pasos

```
1. Usuario hace clic en "Exportar PDF"
   ↓
2. Frontend: Componente de exportación
   - Construye parámetros (filtros actuales)
   ↓
3. HTTP GET /api/pdf/export?type=...&from=...&to=...
   - Headers: Authorization, organizationId
   ↓
4. Backend: routes/pdfExport.ts
   - Valida autenticación
   - Obtiene datos según tipo (panel, estabilidad, etc.)
   - Calcula KPIs si es necesario
   ↓
5. Backend: Genera PDF
   - Usa librería PDF (PDFKit, jsPDF, etc.)
   - Incluye:
     * Métricas calculadas
     * Gráficas (si aplica)
     * Mapa (si aplica)
     * Análisis IA (si aplica)
   ↓
6. Backend: Retorna PDF
   - Content-Type: application/pdf
   - Headers: Content-Disposition: attachment
   ↓
7. Frontend: Descarga PDF
   - Crea blob desde respuesta
   - Descarga archivo
```

### Validación
- ✅ PDF generado desde datos del backend
- ✅ Incluye cálculos correctos
- ⚠️ Puede estar incompleto para algunas pestañas

---

## ✅ VALIDACIÓN DE FLUJOS

### Flujo 1: Subida ✅
- ✅ Datos crudos → Parsers → Validación → Persistencia
- ✅ No se pierden datos útiles
- ✅ Validaciones correctas

### Flujo 2: KPIs ✅
- ✅ Datos crudos → Cálculos → Frontend
- ✅ Fórmulas correctas
- ✅ Frontend no calcula

### Flujo 3: Segmentos ✅
- ✅ GPS + Rotativo → Clasificación → Segmentos
- ✅ Lógica correcta
- ✅ Persistencia correcta

### Flujo 4: Visualización ✅
- ✅ Backend → Frontend → Visualización
- ✅ Sin cálculos en frontend
- ✅ Solo formateo visual

### Flujo 5: PDF ⚠️
- ✅ Datos → PDF
- ⚠️ Puede estar incompleto

---

## 📝 NOTAS

- Todos los flujos parten de datos crudos
- No hay dependencia de Excel o cálculos anteriores
- Frontend es "cliente tonto" que solo visualiza
- Backend calcula todo desde datos crudos

---

**Última actualización:** 2025-11-17

