# 📊 Análisis: DOBACK_GeneradorInformes_App

## 🎯 Resumen Ejecutivo

La carpeta `DOBACK_GeneradorInformes_App` contiene un **sistema completo de análisis de estabilidad vehicular** desarrollado en Python con Streamlit. Este sistema puede aportar **funcionalidades críticas** a DobackSoft, especialmente en:

1. **Generación de informes PDF/Word** profesionales
2. **Detección y clasificación de eventos** de estabilidad
3. **Visualización avanzada** con múltiples ejes Y
4. **Análisis físico** de causas de vuelco
5. **Procesamiento robusto** de archivos DOBACK

---

## 📁 Estructura del Sistema

### **Componente 1: GENERADOR INFORMES** (Principal)

**Archivos clave:**
- `app_doback_v2.py` - Aplicación Streamlit principal (1,316 líneas)
- `doback_parser.py` - Parseo robusto de archivos DOBACK
- `doback_processing.py` - Procesamiento de señales (resampleo, suavizado)
- `doback_detection.py` - Detección y diagnóstico de eventos (624 líneas)
- `doback_visualization.py` - Visualización con Plotly
- `doback_comments.py` - Generación de comentarios didácticos
- `doback_report.py` - Generación de informes DOCX
- `doback_conversion.py` - Detección y conversión de valores RAW

**Características principales:**
- ✅ Parseo inteligente con/sin marcas de tiempo
- ✅ Corrección automática de drift de roll
- ✅ Detección de valores RAW sin convertir
- ✅ 4 métodos de suavizado (media móvil, mediana, Savitzky-Golay, EMA)
- ✅ Resampleo uniforme configurable
- ✅ Generación de informes Word profesionales con gráficas en color

### **Componente 2: DetectorEventos** (Secundario)

**Archivos clave:**
- `app.py` - Aplicación Flask simple (314 líneas)
- `detectorEventos.py` - Script standalone
- `DetectorEventos_MAC.py` - Versión para Mac

**Funcionalidad:**
- Análisis rápido de archivos para detectar eventos interesantes
- Cuenta repeticiones de valores SI por debajo de umbral
- Interfaz web simple para análisis masivo

---

## 🔍 Funcionalidades Clave Analizadas

### **1. Parseo de Archivos DOBACK** (`doback_parser.py`)

**Capacidades:**
- ✅ Parseo de cabecera `ESTABILIDAD;dd/mm/yyyy hh:mm:ss;EQUIPO;...`
- ✅ Reconstrucción temporal por marcas de segundo (`HH:MM:SS`)
- ✅ **Modo automático sin marcas**: Genera timestamps con frecuencia configurable (default: 100 Hz)
- ✅ Detección automática de cambio de día
- ✅ Normalización de SI (0-100 → 0-1)
- ✅ Manejo robusto de múltiples formatos de fecha/hora (12h/24h, AM/PM)

**Aporte a DobackSoft:**
- **Mejora el parser actual** con detección automática de formato
- **Soporte para archivos sin marcas de tiempo** (muy útil para archivos antiguos)
- **Normalización automática de SI** (evita errores de escala)

### **2. Detección de Eventos** (`doback_detection.py`)

**Algoritmo de detección:**
1. Crea máscara donde `SI < umbral` (configurable)
2. Encuentra regiones contiguas
3. Filtra por duración mínima
4. Encuentra mínimos locales con prominencia
5. Analiza ventana ±N alrededor del mínimo
6. Calcula métricas (roll, ay, gy, pitch, az, accmag)
7. Diagnostica tipo de vuelco y causa

**Diagnóstico de tipo de vuelco:**
- **Inclinación lateral excesiva**: `roll > 20°`
- **Curva a alta velocidad**: `ay > 0.3g` y `roll < 20°` y `ω < 10°/s`
- **Maniobra brusca**: `ω_roll > 15°/s` y `roll < 10°`
- **No determinada**: Resto de casos

**Clasificación por riesgo:**
- 🟢 **Leve**: SI 50-70%, duración > 1s bajo 70%
- 🟡 **Moderado**: SI 30-50%, duración > 1s
- 🔴 **Grave**: SI < 30% O SI < 60% mantenido > 4s

**Aporte a DobackSoft:**
- **Algoritmo de detección mejorado** con mínimos locales y prominencia
- **Clasificación automática por riesgo** (3 niveles)
- **Diagnóstico físico** basado en criterios científicos
- **Métricas detalladas** para cada evento

### **3. Procesamiento de Señales** (`doback_processing.py`)

**Funcionalidades:**
- ✅ Resampleo uniforme a frecuencias configurables (1-50 Hz)
- ✅ 4 métodos de suavizado:
  - Media móvil
  - Mediana
  - Savitzky-Golay (requiere scipy)
  - EMA (Exponential Moving Average)
- ✅ Recorte de outliers (percentiles 1%-99%)
- ✅ Decimación para visualización (máx. puntos)

**Aporte a DobackSoft:**
- **Pipeline de procesamiento completo** reutilizable
- **Múltiples métodos de suavizado** para diferentes casos
- **Optimización de rendimiento** con decimación

### **4. Visualización** (`doback_visualization.py`)

**Características:**
- ✅ Gráficas interactivas con Plotly
- ✅ **Modo múltiples ejes Y** (por defecto):
  - Eje Y1 (izquierda): SI [0-100%]
  - Eje Y2 (derecha): Roll [-30 a 30°]
  - Eje Y3 (derecha): Roll rate [-50 a 50 °/s, punteado]
- ✅ Líneas verticales en eventos
- ✅ Thresholds configurables
- ✅ Exportación a PNG de alta resolución (1200×550px, escala 2×)

**Aporte a DobackSoft:**
- **Visualización profesional** con múltiples ejes Y
- **Exportación de gráficas** para informes PDF
- **Colores científicos** optimizados para detección

### **5. Generación de Informes** (`doback_report.py`)

**Estructura del informe Word:**
1. Introducción al sistema DOBACK
2. Resumen por día con tabla de eventos
3. Análisis detallado por evento (máx. 4/día):
   - Gráfica en color de alta resolución
   - Comentarios didácticos en 6 secciones:
     - Diagnóstico (tipo de vuelco + causa)
     - Explicación sencilla (para no expertos)
     - Lectura de la gráfica
     - Interpretación técnica
     - Nivel de riesgo + métricas
     - "¿Por qué no se volcó?" (análisis de recuperación)
     - Recomendaciones prácticas
4. Conclusiones con patrones identificados

**Aporte a DobackSoft:**
- **Generación de informes Word profesionales** (compatible con PDF)
- **Comentarios didácticos automáticos** (ahorra tiempo)
- **Estructura clara y profesional**

### **6. Detección de Valores RAW** (`doback_conversion.py`)

**Funcionalidad:**
- Detecta valores fuera de rangos físicos razonables
- Identifica columnas con valores RAW (LSB) sin convertir
- Ofrece conversión con factores configurables
- Valida rangos físicos después de conversión

**Aporte a DobackSoft:**
- **Validación automática de datos** antes de procesar
- **Conversión de valores RAW** si es necesario
- **Prevención de errores** por datos mal formateados

### **7. Corrección de Drift** (en `app_doback_v2.py`)

**Algoritmo:**
1. Pre-análisis automático de drift por archivo
2. Calcula regresión lineal de roll vs. tiempo
3. Detecta drift ≥ umbral (default: 10°)
4. Aplica corrección: `roll_corregido = roll - (drift_line - drift_r0)`
5. Usuario decide si aplicar o no

**Aporte a DobackSoft:**
- **Corrección automática de drift** (muy útil para sesiones largas)
- **Decisión consciente del usuario** (no automático)
- **Pre-análisis visual** antes de decidir

---

## 🎯 Aplicaciones en DobackSoft

### **1. Módulo de Estabilidad**

**Integración:**
- ✅ Usar `doback_detection.py` para **mejorar la detección de eventos**
- ✅ Usar `doback_processing.py` para **procesamiento de señales**
- ✅ Usar `doback_visualization.py` para **visualización avanzada**
- ✅ Usar `doback_parser.py` para **parseo robusto de archivos**

**Mejoras específicas:**
- Clasificación automática por riesgo (🟢🟡🔴)
- Diagnóstico físico de tipo de vuelco
- Detección de mínimos locales con prominencia
- Corrección automática de drift

### **2. Generación de Informes PDF**

**Integración:**
- ✅ Usar `doback_report.py` como base para **generar PDFs desde el módulo de Estabilidad**
- ✅ Adaptar `doback_comments.py` para **comentarios automáticos en PDFs**
- ✅ Usar `doback_visualization.py` para **exportar gráficas a PDF**

**Funcionalidad:**
- Generar PDF en 1 clic desde sesiones de estabilidad
- Incluir gráficas en color de alta resolución
- Comentarios didácticos automáticos
- Análisis de patrones identificados

### **3. Revisión de Generación de Eventos**

**Integración:**
- ✅ Usar `doback_detection.py` para **validar eventos generados** en el backend
- ✅ Comparar algoritmos de detección (actual vs. mejorado)
- ✅ Usar clasificación por riesgo para **priorizar eventos**

**Validación:**
- Comparar eventos detectados por backend vs. generador
- Identificar discrepancias en umbrales
- Mejorar precisión de detección

### **4. Procesamiento de Archivos**

**Integración:**
- ✅ Usar `doback_parser.py` para **mejorar el parser actual** del backend
- ✅ Usar `doback_conversion.py` para **validar datos antes de procesar**
- ✅ Usar `doback_processing.py` para **procesamiento uniforme**

**Mejoras:**
- Soporte para archivos sin marcas de tiempo
- Detección automática de formato
- Normalización automática de SI
- Validación de rangos físicos

### **5. Visualización en Frontend**

**Integración:**
- ✅ Adaptar `doback_visualization.py` para **gráficas React/Plotly**
- ✅ Usar múltiples ejes Y para **mejor análisis**
- ✅ Exportar gráficas para informes

**Mejoras:**
- Gráficas más profesionales
- Múltiples ejes Y independientes
- Exportación de alta resolución

---

## 📋 Plan de Integración Recomendado

### **Fase 1: Validación y Comparación** (Prioridad Alta)

1. **Comparar algoritmos de detección:**
   - Ejecutar `doback_detection.py` sobre archivos de prueba
   - Comparar eventos detectados vs. backend actual
   - Identificar discrepancias y mejoras

2. **Validar parser:**
   - Probar `doback_parser.py` con archivos reales
   - Comparar resultados vs. parser actual
   - Identificar mejoras (soporte sin marcas, normalización SI)

### **Fase 2: Integración de Funcionalidades** (Prioridad Media)

1. **Mejorar detección de eventos:**
   - Integrar `doback_detection.py` en backend
   - Añadir clasificación por riesgo
   - Añadir diagnóstico físico

2. **Mejorar procesamiento:**
   - Integrar `doback_processing.py` en backend
   - Añadir múltiples métodos de suavizado
   - Añadir resampleo uniforme

3. **Mejorar visualización:**
   - Adaptar `doback_visualization.py` para React
   - Añadir múltiples ejes Y
   - Exportar gráficas para informes

### **Fase 3: Generación de Informes** (Prioridad Media)

1. **Generar PDFs desde Estabilidad:**
   - Adaptar `doback_report.py` para PDF (usar librería PDF)
   - Integrar `doback_comments.py` para comentarios automáticos
   - Añadir botón "Generar PDF" en sesiones

2. **Exportar gráficas:**
   - Usar `doback_visualization.py` para exportar PNG
   - Incluir en PDFs generados

### **Fase 4: Validación y Optimización** (Prioridad Baja)

1. **Validar datos:**
   - Integrar `doback_conversion.py` en pipeline de subida
   - Detectar valores RAW antes de procesar
   - Ofrecer conversión si es necesario

2. **Corrección de drift:**
   - Integrar corrección de drift en backend
   - Añadir opción en frontend para aplicar/no aplicar

---

## 🔧 Consideraciones Técnicas

### **Dependencias Python**

**Requisitos del generador:**
```
streamlit
pandas
numpy
plotly
kaleido (para exportar gráficas)
python-docx (para Word)
scipy (opcional, para Savitzky-Golay)
```

**Compatibilidad con DobackSoft:**
- ✅ `pandas`, `numpy` ya usados en backend
- ✅ `plotly` puede usarse en frontend (React)
- ⚠️ `streamlit` solo para app standalone (no integrar)
- ⚠️ `python-docx` solo para Word (adaptar a PDF)
- ✅ `scipy` opcional (mejora suavizado)

### **Arquitectura**

**Backend (Node.js/TypeScript):**
- Adaptar algoritmos de Python a TypeScript
- O usar Python como microservicio (más complejo)
- Preferible: reimplementar en TypeScript

**Frontend (React/TypeScript):**
- Usar Plotly.js para visualización
- Adaptar lógica de visualización
- Exportar gráficas con `plotly.js-image`

### **Rendimiento**

**Optimizaciones necesarias:**
- Decimación para visualización (máx. puntos)
- Resampleo uniforme para reducir datos
- Caché de resultados de procesamiento

---

## ✅ Checklist de Integración

### **Funcionalidades a Integrar:**

- [ ] **Parser mejorado** (`doback_parser.py`)
  - [ ] Soporte archivos sin marcas de tiempo
  - [ ] Normalización automática de SI
  - [ ] Detección automática de formato

- [ ] **Detección de eventos mejorada** (`doback_detection.py`)
  - [ ] Mínimos locales con prominencia
  - [ ] Clasificación por riesgo (🟢🟡🔴)
  - [ ] Diagnóstico físico de tipo de vuelco
  - [ ] Métricas detalladas

- [ ] **Procesamiento de señales** (`doback_processing.py`)
  - [ ] Resampleo uniforme
  - [ ] Múltiples métodos de suavizado
  - [ ] Recorte de outliers
  - [ ] Decimación para visualización

- [ ] **Visualización avanzada** (`doback_visualization.py`)
  - [ ] Múltiples ejes Y
  - [ ] Exportación de gráficas
  - [ ] Thresholds configurables

- [ ] **Generación de informes** (`doback_report.py` + `doback_comments.py`)
  - [ ] Generar PDF desde Estabilidad
  - [ ] Comentarios automáticos
  - [ ] Gráficas en color

- [ ] **Validación de datos** (`doback_conversion.py`)
  - [ ] Detección de valores RAW
  - [ ] Conversión si es necesario
  - [ ] Validación de rangos físicos

- [ ] **Corrección de drift** (en `app_doback_v2.py`)
  - [ ] Pre-análisis automático
  - [ ] Corrección opcional
  - [ ] Decisión del usuario

---

## 🎯 Conclusión

El sistema `DOBACK_GeneradorInformes_App` es un **recurso valioso** para DobackSoft que puede aportar:

1. ✅ **Algoritmos mejorados** de detección y clasificación de eventos
2. ✅ **Procesamiento robusto** de archivos DOBACK
3. ✅ **Visualización profesional** con múltiples ejes Y
4. ✅ **Generación de informes** PDF/Word automáticos
5. ✅ **Validación de datos** antes de procesar

**Recomendación:** Integrar funcionalidades clave en fases, empezando por validación y comparación, luego mejoras de detección y procesamiento, y finalmente generación de informes.

---

**Fecha de análisis:** 2025-01-27  
**Versión analizada:** DOBACK v2.0.2  
**Estado:** ✅ Listo para integración

