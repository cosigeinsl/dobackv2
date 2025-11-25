# Changelog - DOBACK Sistema de Análisis de Estabilidad

## [2.0.2] - 2025-10-27

### ✨ Nuevas características

- **🎯 Sistema de categorización por riesgo (3 niveles)**:
  - **🟢 LEVE**: SI entre 50-70%, duración > 1s bajo 70%. Estado transitorio normal.
  - **🟡 MODERADO**: SI entre 30-50%, duración > 1s. Requiere atención.
  - **🔴 GRAVE**: SI < 30% O SI < 60% mantenido > 4s. Riesgo muy alto de vuelco.
  - Categorización basada en criterios físicos y temporales
  - Descripción detallada de cada evento según su riesgo
  - Interpretación técnica adaptada al nivel de riesgo

- **🔧 Corrección automática de drift de roll**:
  - Nuevo botón "Corregir drift de roll" en la interfaz
  - Detecta automáticamente drift lineal (diferencia > umbral configurable)
  - Aplica corrección matemática: `roll_corregido = roll - drift_line + r₀`
  - Crea columna `roll_corregido` que se usa automáticamente en todas las visualizaciones
  - Muestra información detallada del drift detectado y corregido
  - Umbral de drift configurable (default: 10°)

- **📊 Escalado automático de ejes Y**:
  - Ejes Y2 (roll) y Y3 (roll rate) ahora se escalan dinámicamente según los datos
  - Rangos simétricos alrededor de 0 para mejor visualización
  - Margen automático del 20% para evitar que los datos toquen los bordes
  - Margen mínimo de ±5 unidades

### 🔧 Mejoras

- Tabla de eventos con emojis indicando nivel de riesgo
- Comentarios en informes específicos por categoría de riesgo
- Explicaciones más claras diferenciando riesgo leve, moderado y grave
- Indicador visual cuando se aplica corrección de drift

---

## [2.0.1] - 2025-10-27

### ✨ Nuevas características

- **Modo automático para archivos sin marcas de tiempo**: 
  - Detecta automáticamente si un archivo NO tiene marcas de tiempo (HH:MM:SS)
  - Genera timestamps automáticamente desde la hora de inicio de la cabecera
  - Asume frecuencia configurable (default: 100 Hz = 100 líneas/segundo)
  - Permite ajustar la frecuencia desde el sidebar (1-200 Hz)
  - Muestra mensaje informativo cuando se activa este modo

- **🎨 Visualización mejorada con múltiples ejes Y**:
  - **3 ejes Y independientes** para mejor análisis visual:
    - **Eje Y1 (izquierda)**: Stability Index [0-100%] — Color **azul**
    - **Eje Y2 (derecha)**: Roll angle φ [-30 a 30°] — Color **rojo**
    - **Eje Y3 (derecha)**: Roll rate ω [-50 a 50 °/s] — Color **verde punteado**
  - Permite ver correlaciones temporales entre variables
  - Escalas apropiadas para cada variable (no más eje común)
  - **Thresholds configurables**: Líneas horizontales para valores críticos (SI=30%, Roll=±20°)
  - Opción para cambiar entre modo múltiples ejes Y o eje común clásico
  - Los informes ahora usan automáticamente el modo de múltiples ejes Y

### 🔧 Mejoras

- Nuevo parámetro en sidebar: "Muestras/segundo (sin marcas de tiempo)"
- Mensaje informativo cuando se usa reconstrucción temporal automática
- Documentación actualizada con ambos formatos de archivo
- **Nueva paleta de colores** más clara y científica
- Leyenda mejorada con fondo semitransparente
- Títulos de ejes en negrita con colores correspondientes

---

## [2.0.0] - 2025-01-27

### 🎉 Nuevo sistema completamente reescrito

#### ✨ Características nuevas

- **Arquitectura modular**: 7 módulos independientes para mejor mantenibilidad
- **Diagnóstico físico mejorado**: Análisis de tipo de vuelco basado en ay, gy, roll
- **Umbrales configurables**: Todos los umbrales ajustables desde la interfaz
- **Exportación CSV**: Opción de exportar métricas de eventos a CSV
- **Documentación completa**: README detallado con ejemplos y solución de problemas
- **Tests automatizados**: Script de verificación de módulos y dependencias

#### 🔧 Mejoras técnicas

- **Parseo robusto**: Mejor manejo de errores y formatos de archivo
- **Procesamiento optimizado**: Pipeline eficiente para grandes datasets
- **Visualización mejorada**: Gráficas más claras con anotaciones informativas
- **Comentarios didácticos**: Explicaciones en 6 secciones (expertos y no expertos)
- **Informe profesional**: Estructura clara con conclusiones estadísticas

#### 📊 Diagnóstico

**Nuevo sistema de tipo de vuelco**:
- Inclinación lateral excesiva (roll > 20°)
- Curva a alta velocidad (ay > 0.3g)
- Maniobra brusca (ω_roll > 15°/s)

**Sistema clásico** (mantenido por compatibilidad):
- Inclinación lateral excesiva
- Maniobra lateral brusca
- Impacto o bache
- Pendiente/cabeceo brusco
- Carga dinámica elevada

#### 🎨 Interfaz

- Organización más clara del sidebar
- Sección de umbrales avanzados (expandible)
- Métricas visuales por archivo
- Preselección automática de eventos más severos
- Indicadores de progreso durante generación de informes

#### 🐛 Correcciones

- Fix: Manejo correcto de pandas.Timestamp en líneas verticales (uso de shapes)
- Fix: Deprecación de fillna(method=...) documentada para futuras versiones
- Fix: Detección de columna SI por nombre o posición
- Fix: Manejo de archivos sin marca de tiempo inicial

---

## [1.0.0] - app.py (versión anterior)

### Características

- Parseo básico de archivos DOBACK
- Detección de eventos por umbral SI
- Diagnóstico clásico por reglas
- Clasificación en 4 categorías
- Generación de informes Word con gráficas
- Soporte multi-archivo

### Limitaciones conocidas

- Código monolítico (difícil mantenimiento)
- Umbrales fijos (no configurables)
- Diagnóstico solo con reglas clásicas
- Sin exportación de métricas a CSV
- Documentación limitada


