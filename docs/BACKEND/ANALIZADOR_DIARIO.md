# 📊 Analizador Diario de Ingestión

## Descripción

Herramienta de diagnóstico para analizar el pipeline de procesamiento de datos diarios sin guardar datos en la base de datos.

## Arquitectura

### Servicios Extraídos

El analizador ha sido refactorizado en servicios modulares:

1. **StabilityEventAnalyzer** (`backend/src/services/debug/StabilityEventAnalyzer.ts`)
   - Análisis de eventos de estabilidad
   - Filtrado de outliers
   - Detección de eventos (RIESGO_VUELCO, VUELCO_INMINENTE, DERIVA_PELIGROSA, MANIOBRA_BRUSCA, CURVA_INESTABLE)

2. **RouteBuilder** (`backend/src/services/debug/RouteBuilder.ts`)
   - Construcción de rutas GPS para mapas
   - Filtrado de puntos válidos
   - Limitación de puntos para rendimiento

3. **NarrativeGenerator** (`backend/src/services/debug/NarrativeGenerator.ts`)
   - Generación de narrativas de salidas
   - Detección de intervenciones
   - Segmentación del recorrido

4. **DailyAnalysisErrors** (`backend/src/services/debug/DailyAnalysisErrors.ts`)
   - Tipos de error específicos por fase
   - Retry logic para operaciones externas
   - Manejo estructurado de errores

### Tipos Compartidos

**`backend/src/services/debug/types.ts`**
- Interfaces compartidas entre backend y frontend
- Tipos estrictos para todas las métricas
- Eliminación de `any` donde sea posible

## Flujo de Análisis

1. **FASE 1-3: Parsing** - Parsear archivos GPS, ESTABILIDAD y ROTATIVO (una sola vez)
2. **FASE 4-5: Correlación** - Detectar y correlacionar sesiones
3. **FASE 6: Estabilidad** - Analizar eventos de estabilidad (StabilityEventAnalyzer)
4. **FASE 7: Claves Operativas** - Calcular claves operativas
5. **FASE 8: Velocidad** - Analizar violaciones de velocidad
6. **FASE 9: Ruta** - Construir ruta para mapa (RouteBuilder)
7. **FASE 10: Narrativas** - Generar narrativas (NarrativeGenerator)
8. **FASE 11: Resumen** - Calcular resumen final

## Optimizaciones

### Eliminación de Duplicación
- Archivos parseados una sola vez al inicio
- Resultados reutilizados en todas las fases

### Optimización de Memoria
- Límite de 2000 puntos GPS en mapas
- Límite de 1M mediciones de estabilidad
- Arrays grandes limitados para evitar problemas de memoria

### Manejo de Errores
- Tipos de error específicos por fase
- Retry logic para geocodificación (3 intentos con backoff exponencial)
- Logging estructurado con contexto

## API

### POST `/api/debug/daily-analysis`

**Body (multipart/form-data):**
- `GPS`: archivo GPS (.txt)
- `ESTABILIDAD`: archivo Estabilidad (.txt)
- `ROTATIVO`: archivo Rotativo (.txt)
- `geocodificar`: boolean (opcional, default: false)

**Response:**
```typescript
interface DebugMetrics {
    timestamp: string;
    vehicleId: string;
    date: string;
    duration_ms: number;
    gps: GPSMetrics;
    estabilidad: EstabilidadMetrics;
    rotativo: RotativoMetrics;
    sessions: SessionsMetrics;
    claves: ClavesMetrics;
    incidenciasEstabilidad: IncidenciasEstabilidadMetrics;
    velocidad: VelocidadMetrics;
    ruta: RouteMetrics;
    narrativas: NarrativasMetrics;
    summary: SummaryMetrics;
    warnings: string[];
    errors: string[];
}
```

## Componentes Frontend

### FileUploadZone
Zona de arrastrar y soltar para archivos.

### SummaryCards
Tarjetas de resumen con métricas principales.

### StabilityEventsTable
Tabla de eventos de estabilidad con filtros y búsqueda.

### VelocityViolationsTable
Tabla de excesos de velocidad con filtros.

### RouteMap
Mapa del recorrido con Leaflet.

### NarrativeViewer
Visualizador de narrativas de salidas.

## Mejoras Futuras

- [ ] Procesamiento paralelo de archivos
- [ ] Cache más eficiente de geocodificación
- [ ] Virtualización de tablas grandes en frontend
- [ ] Exportación a PDF/Excel
- [ ] Tests unitarios e integración

