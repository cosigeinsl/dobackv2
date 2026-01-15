# Aprovechamiento del GENERADOR INFORMES en DobackSoft

**Objetivo**: Analizar funcionalidades del GENERADOR INFORMES que pueden aplicarse en DobackSoft y Formación **sin modificar las aplicaciones originales**.

---

## 1. CLASIFICACIÓN DE EVENTOS

### 1.1 Clasificación del GENERADOR INFORMES

El GENERADOR INFORMES clasifica eventos en **6 tipos** basándose en patrones dinámicos:

#### Función `classify_event()` (app.py líneas 110-140)

```python
def classify_event(seg: pd.DataFrame) -> str:
    """
    Clasifica eventos según patrones dinámicos:
    - Curva rápida (alto esfuerzo lateral)
    - Pendiente lateral / apoyo prolongado
    - Rotonda / giro sostenido
    - Contramanillar / zigzag
    - Bache / terreno irregular
    - Combinación leve
    """
    ay = seg["ay"].astype(float)
    gz = seg["gz"].astype(float)
    roll = seg["roll"].astype(float)

    dur = len(seg)
    mean_ay = np.nanmean(np.abs(ay))
    mean_gz = np.nanmean(np.abs(gz))
    mean_roll = np.nanmean(np.abs(roll))
    yaw_range = np.nanmax(gz) - np.nanmin(gz)

    # 1. Curva rápida (alto esfuerzo lateral)
    if mean_ay > 0.8 and mean_gz > 8:
        return "Curva rápida (alto esfuerzo lateral)"
    
    # 2. Pendiente lateral / apoyo prolongado
    if mean_roll > 15 and mean_gz < 5:
        return "Pendiente lateral / apoyo prolongado"
    
    # 3. Rotonda / giro sostenido
    if dur > 120 and mean_gz > 8 and mean_roll > 10:
        return "Rotonda / giro sostenido"
    
    # 4. Contramanillar / zigzag
    if (np.nanmax(np.abs(ay)) > 0.45) and yaw_range > 20 and dur < 120:
        return "Contramanillar / zigzag"
    
    # 5. Bache / terreno irregular
    if (np.nanmax(np.abs(roll)) > 10) and (mean_gz < 5):
        return "Bache / terreno irregular"
    
    # 6. Combinación leve (default)
    return "Combinación leve"
```

**Criterios de clasificación:**

| Tipo de Evento | Condiciones |
|----------------|------------|
| **Curva rápida** | `mean_ay > 0.8` Y `mean_gz > 8` |
| **Pendiente lateral** | `mean_roll > 15` Y `mean_gz < 5` |
| **Rotonda** | `dur > 120` muestras Y `mean_gz > 8` Y `mean_roll > 10` |
| **Contramanillar** | `max(|ay|) > 0.45` Y `yaw_range > 20` Y `dur < 120` |
| **Bache** | `max(|roll|) > 10` Y `mean_gz < 5` |
| **Combinación leve** | Default (no cumple ninguna condición anterior) |

**Dirección del evento:**
```python
def event_side_from_roll(roll_mean: float) -> str:
    if roll_mean > 0:
        return "giro a derechas (roll +)"
    else:
        return "giro a izquierdas (roll -)"
```

### 1.2 Clasificación Actual en DobackSoft

**Ubicación**: `backend/src/services/eventDetector.ts`

**Tipos de eventos actuales:**
- `RIESGO_VUELCO` - General (SI < 0.50)
- `VUELCO_INMINENTE` - SI < 0.10 y (|roll| > 10 o |gx| > 30)
- `DERIVA_PELIGROSA` - |gx| > 45
- `FRENADA_EMERGENCIA` - Basado en ay negativo
- `ACELERACION_BRUSCA` - Basado en ay positivo
- `SUSPENSION_ASIMETRICA` - Basado en roll
- `REBOTE_SEVERO` - Basado en az
- `TRANSFERENCIA_CARGA` - Basado en pitch

**Severidad:**
- 🔴 **GRAVE**: SI < 20%
- 🟠 **MODERADA**: 20% ≤ SI < 35%
- 🟡 **LEVE**: 35% ≤ SI < 50%

### 1.3 Comparación y Oportunidades

**Diferencias clave:**

| Aspecto | GENERADOR INFORMES | DobackSoft Actual |
|---------|-------------------|-------------------|
| **Enfoque** | Patrones de conducción | Tipos de riesgo físico |
| **Umbral** | 70% (configurable) | 50% (fijo) |
| **Clasificación** | 6 tipos descriptivos | 8 tipos técnicos |
| **Duración** | Considera duración del evento | Considera duración para severidad |
| **Dirección** | Izquierda/Derecha por roll | No especifica dirección |

**Oportunidades de mejora:**

1. **Añadir clasificación descriptiva** a eventos de DobackSoft:
   - Mantener tipos técnicos actuales
   - Añadir campo `classification` descriptivo del GENERADOR INFORMES
   - Ejemplo: `RIESGO_VUELCO` + `classification: "Curva rápida"`

2. **Mejorar descripción de eventos**:
   - Usar nombres más descriptivos del GENERADOR INFORMES
   - Añadir dirección del giro (izquierda/derecha)

3. **Considerar duración en clasificación**:
   - El GENERADOR INFORMES diferencia eventos cortos (contramanillar) de largos (rotonda)
   - Aplicar lógica similar en DobackSoft

---

## 2. GENERACIÓN DE INFORMES

### 2.1 Funcionalidades del GENERADOR INFORMES

**Estructura del informe Word (.docx):**

1. **Portada**:
   - Logo (opcional)
   - Título del informe
   - Cliente/Proyecto
   - Vehículo
   - Autor
   - Fecha

2. **Resumen**:
   - Número de muestras
   - Índice de estabilidad mínimo
   - Índice de estabilidad medio

3. **Puntos críticos**:
   - Tabla con N puntos de menor estabilidad
   - Configurable (3-50 puntos)

4. **Gráficas**:
   - Índice de estabilidad vs tiempo
   - Inclinación lateral y frontal vs tiempo
   - Velocidad angular (yaw rate) vs tiempo
   - Gráficas incrustadas como PNG (requiere kaleido)

**Características técnicas:**
- Usa `python-docx` para generar Word
- Usa `plotly` para gráficas interactivas
- Exporta gráficas a PNG con `kaleido`
- Formato profesional con tablas y secciones

### 2.2 Generación de Informes Actual en DobackSoft

**Ubicación**: `backend/src/utils/report/reportBuilder.ts`

**Funcionalidades actuales:**
- Genera PDF (no Word)
- Incluye eventos de estabilidad
- Incluye gráficas de velocidad/SI
- Incluye mapa estático del primer evento
- Usa `pdfkit` o `puppeteer` para PDF

**Limitaciones:**
- Solo PDF (no Word)
- Gráficas básicas
- No incluye análisis descriptivo de eventos
- No incluye puntos críticos destacados

### 2.3 Aplicación a DobackSoft

**Mejoras propuestas:**

1. **Añadir generación de Word (.docx)**:
   - Usar `docx` (equivalente TypeScript de `python-docx`)
   - Mantener PDF como opción
   - Permitir elegir formato (PDF o Word)

2. **Mejorar estructura del informe**:
   - Portada con logo de organización
   - Resumen ejecutivo con métricas clave
   - Tabla de puntos críticos (top N eventos)
   - Análisis descriptivo de cada evento (usando clasificación del GENERADOR INFORMES)

3. **Gráficas mejoradas**:
   - Gráfica de estabilidad vs tiempo (como GENERADOR INFORMES)
   - Gráfica de inclinaciones (roll/pitch) vs tiempo
   - Gráfica de velocidad angular vs tiempo
   - Exportar a PNG para incrustar en Word

4. **Secciones adicionales**:
   - Análisis por tipo de evento
   - Comparación con sesiones anteriores (si aplica)
   - Recomendaciones de seguridad

### 2.4 Aplicación a Formación

**Casos de uso en formación:**

1. **Informes de práctica**:
   - Generar informe después de cada sesión de práctica
   - Mostrar puntos críticos al alumno
   - Explicar qué tipo de evento ocurrió y por qué

2. **Análisis comparativo**:
   - Comparar sesiones del mismo alumno
   - Mostrar evolución (mejora/empeoramiento)
   - Identificar patrones recurrentes

3. **Material didáctico**:
   - Generar informes de ejemplo para explicar conceptos
   - Mostrar diferentes tipos de eventos con gráficas
   - Incluir explicaciones educativas

**Características específicas para formación:**

- **Lenguaje educativo**: Explicaciones más didácticas
- **Feedback constructivo**: Sugerencias de mejora
- **Visualización clara**: Gráficas con anotaciones explicativas
- **Comparación temporal**: "En esta sesión mejoraste X% respecto a la anterior"

---

## 3. DETECCIÓN DE EVENTOS

### 3.1 Lógica del GENERADOR INFORMES

**Función `detect_events()` (app.py líneas 176-203):**

```python
def detect_events(df: pd.DataFrame, time_map: Dict, fs: float, threshold: float = 70.0) -> pd.DataFrame:
    """
    Detecta eventos con estabilidad <= threshold
    Calcula métricas + intervalos reales
    """
    mask = (df["stability"] <= threshold)
    regs = contiguous_regions(mask.values)  # Regiones contiguas
    
    events = []
    for i, (s, e) in enumerate(regs, start=1):
        seg = df.iloc[s:e + 1]
        if len(seg) < 3:  # Filtra eventos muy cortos
            continue
        
        event = {
            "evento_id": i,
            "muestra_inicio": int(s),
            "muestra_fin": int(e),
            "duracion_muestras": int(e - s + 1),
            "min_estabilidad": float(seg["stability"].min()),
            "media_estabilidad": float(seg["stability"].mean()),
            "ay_max": float(seg["ay"].abs().max()),
            "yaw_rate_medio_abs": float(seg["gz"].abs().mean()),
            "roll_medio": float(seg["roll"].mean()),
            "clasificacion": classify_event(seg),  # Clasifica el evento
            "direccion": event_side_from_roll(float(seg["roll"].mean())),
        }
        event["duracion_s"] = round(event["duracion_muestras"] / fs, 2)
        t0 = map_sample_to_time(s, time_map, fs)
        t1 = map_sample_to_time(e, time_map, fs)
        event["intervalo_tiempo"] = f"{t0.time()} – {t1.time()}"
        events.append(event)
    
    return pd.DataFrame(events)
```

**Características:**
- Detecta **regiones contiguas** donde SI ≤ umbral
- Filtra eventos muy cortos (< 3 muestras)
- Calcula métricas agregadas del segmento
- Clasifica automáticamente cada evento
- Determina dirección del giro

### 3.2 Lógica Actual en DobackSoft

**Ubicación**: `backend/src/services/eventDetector.ts`

**Características actuales:**
- Detecta eventos con SI < 0.50
- Agrupa por regiones contiguas
- Calcula métricas (min, max, media)
- Clasifica severidad según SI y duración
- NO clasifica tipo descriptivo (curva rápida, rotonda, etc.)

### 3.3 Integración Propuesta

**Añadir clasificación descriptiva a eventos existentes:**

```typescript
// backend/src/services/eventClassification.ts

export function classifyEventType(event: EventoDetectado, segment: StabilityMeasurement[]): string {
    const ay = segment.map(m => Math.abs(m.ay));
    const gz = segment.map(m => Math.abs(m.gz));
    const roll = segment.map(m => Math.abs(m.roll));
    
    const mean_ay = ay.reduce((a, b) => a + b, 0) / ay.length;
    const mean_gz = gz.reduce((a, b) => a + b, 0) / gz.length;
    const mean_roll = roll.reduce((a, b) => a + b, 0) / roll.length;
    const yaw_range = Math.max(...gz) - Math.min(...gz);
    const dur = segment.length;
    
    // Curva rápida
    if (mean_ay > 0.8 && mean_gz > 8) {
        return "Curva rápida (alto esfuerzo lateral)";
    }
    
    // Pendiente lateral
    if (mean_roll > 15 && mean_gz < 5) {
        return "Pendiente lateral / apoyo prolongado";
    }
    
    // Rotonda
    if (dur > 120 && mean_gz > 8 && mean_roll > 10) {
        return "Rotonda / giro sostenido";
    }
    
    // Contramanillar
    if (Math.max(...ay) > 0.45 && yaw_range > 20 && dur < 120) {
        return "Contramanillar / zigzag";
    }
    
    // Bache
    if (Math.max(...roll) > 10 && mean_gz < 5) {
        return "Bache / terreno irregular";
    }
    
    return "Combinación leve";
}

export function getEventDirection(segment: StabilityMeasurement[]): string {
    const roll_mean = segment.reduce((sum, m) => sum + m.roll, 0) / segment.length;
    if (roll_mean > 0) {
        return "giro a derechas (roll +)";
    } else {
        return "giro a izquierdas (roll -)";
    }
}
```

**Modificar `eventDetector.ts` para incluir clasificación:**

```typescript
// En generateStabilityEventsForSession()
const evento: EventoDetectado = {
    tipo: tipoEvento,  // Tipo técnico existente
    classification: classifyEventType(evento, segment),  // ← NUEVO
    direction: getEventDirection(segment),  // ← NUEVO
    // ... resto de campos
};
```

---

## 4. VISUALIZACIÓN Y GRÁFICAS

### 4.1 Gráficas del GENERADOR INFORMES

**Tipos de gráficas:**

1. **Índice de estabilidad vs tiempo**:
   - Eje X: Tiempo (timestamp)
   - Eje Y: Índice de estabilidad (0-100% o 0-1)
   - Línea continua mostrando evolución

2. **Inclinaciones vs tiempo**:
   - Eje X: Tiempo
   - Eje Y: Roll y Pitch (grados)
   - Dos líneas superpuestas

3. **Velocidad angular vs tiempo**:
   - Eje X: Tiempo
   - Eje Y: Yaw rate (velocidad angular)
   - Muestra giros y cambios de dirección

**Tecnología:**
- `plotly` para gráficas interactivas
- Exportación a PNG con `kaleido`

### 4.2 Gráficas Actuales en DobackSoft

**Ubicación**: Frontend (React + Chart.js o similar)

**Gráficas existentes:**
- Velocidad vs SI (en reportes PDF)
- Mapas con eventos marcados
- Gráficas básicas en módulo de Estabilidad

**Limitaciones:**
- No hay gráfica dedicada de SI vs tiempo
- No hay gráfica de inclinaciones
- No hay gráfica de velocidad angular

### 4.3 Mejoras Propuestas

**Añadir gráficas del GENERADOR INFORMES:**

1. **En módulo de Estabilidad**:
   - Gráfica de SI vs tiempo (principal)
   - Gráfica de roll/pitch vs tiempo
   - Gráfica de velocidad angular vs tiempo
   - Usar `recharts` o `chart.js` (ya en uso)

2. **En reportes PDF/Word**:
   - Incluir las 3 gráficas principales
   - Exportar a PNG para incrustar
   - Añadir anotaciones en eventos críticos

3. **En formación**:
   - Gráficas interactivas con tooltips explicativos
   - Resaltar eventos con colores según tipo
   - Mostrar recomendaciones al pasar el mouse

---

## 5. PLAN DE IMPLEMENTACIÓN

### Fase 1: Clasificación de Eventos (Prioridad Alta)

**Objetivo**: Añadir clasificación descriptiva a eventos existentes

**Tareas:**
1. Crear `backend/src/services/eventClassification.ts`
2. Implementar `classifyEventType()` basado en GENERADOR INFORMES
3. Implementar `getEventDirection()` para determinar dirección
4. Modificar `eventDetector.ts` para incluir clasificación
5. Añadir campos `classification` y `direction` a schema Prisma
6. Migración de base de datos

**Archivos a modificar:**
- `backend/src/services/eventDetector.ts`
- `backend/prisma/schema.prisma`
- `backend/src/types/eventos.ts`

**Tiempo estimado**: 2-3 días

### Fase 2: Generación de Informes Word (Prioridad Media)

**Objetivo**: Añadir generación de Word además de PDF

**Tareas:**
1. Instalar `docx` (biblioteca TypeScript para Word)
2. Crear `backend/src/services/wordReportService.ts`
3. Implementar estructura de informe (portada, resumen, gráficas, eventos)
4. Exportar gráficas a PNG para incrustar
5. Añadir endpoint para generar Word
6. Integrar en frontend (botón "Descargar Word")

**Archivos a crear:**
- `backend/src/services/wordReportService.ts`
- `backend/src/utils/chartExporter.ts` (para exportar gráficas a PNG)

**Archivos a modificar:**
- `backend/src/routes/reportRoutes.ts`
- `frontend/src/components/StabilityReport/ReportActions.tsx`

**Tiempo estimado**: 4-5 días

### Fase 3: Gráficas Mejoradas (Prioridad Media)

**Objetivo**: Añadir gráficas del GENERADOR INFORMES al módulo de Estabilidad

**Tareas:**
1. Crear componente `StabilityChart.tsx` para SI vs tiempo
2. Crear componente `InclinationChart.tsx` para roll/pitch
3. Crear componente `YawRateChart.tsx` para velocidad angular
4. Integrar en página de detalle de sesión
5. Añadir opción de exportar gráficas a PNG

**Archivos a crear:**
- `frontend/src/components/Stability/Charts/StabilityChart.tsx`
- `frontend/src/components/Stability/Charts/InclinationChart.tsx`
- `frontend/src/components/Stability/Charts/YawRateChart.tsx`

**Archivos a modificar:**
- `frontend/src/pages/Stability/SessionDetail.tsx`

**Tiempo estimado**: 3-4 días

### Fase 4: Aplicación a Formación (Prioridad Baja)

**Objetivo**: Adaptar informes y visualizaciones para formación

**Tareas:**
1. Crear variante de informe con lenguaje educativo
2. Añadir sección de feedback constructivo
3. Implementar comparación entre sesiones
4. Crear dashboard de progreso del alumno

**Archivos a crear:**
- `backend/src/services/trainingReportService.ts`
- `frontend/src/components/Training/ProgressDashboard.tsx`

**Tiempo estimado**: 5-7 días

---

## 6. CONSIDERACIONES TÉCNICAS

### 6.1 Dependencias

**Nuevas dependencias necesarias:**

```json
{
  "docx": "^8.5.0",  // Para generar Word
  "canvas": "^2.11.2",  // Para exportar gráficas a PNG (opcional)
  "chartjs-node-canvas": "^4.1.6"  // Para renderizar Chart.js en servidor
}
```

### 6.2 Compatibilidad

**Mantener compatibilidad:**
- No modificar estructura de eventos existente
- Añadir campos opcionales (`classification`, `direction`)
- Mantener generación de PDF actual
- Añadir Word como opción adicional

### 6.3 Rendimiento

**Optimizaciones:**
- Clasificación de eventos se hace una vez al generar eventos
- Gráficas se generan bajo demanda (no en tiempo real)
- Exportación a PNG solo cuando se genera informe

---

## 7. CONCLUSIÓN

El GENERADOR INFORMES ofrece funcionalidades valiosas que pueden enriquecer DobackSoft:

1. **Clasificación descriptiva de eventos**: 6 tipos más comprensibles que los técnicos actuales
2. **Generación de informes Word**: Formato más editable y profesional
3. **Gráficas mejoradas**: Visualización más clara de datos de estabilidad
4. **Aplicación a formación**: Material didáctico y feedback constructivo

**Sin modificar las aplicaciones originales**, podemos:
- Extraer la lógica de clasificación
- Adaptar la generación de informes
- Mejorar las visualizaciones
- Aplicar a casos de uso de formación

**Próximo paso**: Implementar Fase 1 (Clasificación de Eventos) como prueba de concepto.

---

**Fin del documento**
