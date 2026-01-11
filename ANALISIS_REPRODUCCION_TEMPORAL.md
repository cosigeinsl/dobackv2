# 📊 ANÁLISIS COMPLETO: Página `/debug/daily` - Pestaña "Reproducción Temporal"

## 🎯 VISIÓN GENERAL

La página `/debug/daily` es una herramienta de diagnóstico para ADMIN que permite analizar archivos de GPS, Estabilidad y Rotativo **SIN guardar datos en la base de datos**. Tiene dos pestañas principales:

1. **Análisis** (Tab 0): Muestra métricas, tablas, gráficas y resúmenes estáticos
2. **Reproducción Temporal** (Tab 1): Reproduce el día completo con controles tipo vídeo

---

## 📑 ESTRUCTURA DE LA PÁGINA

### **Header y Configuración**
- **Título**: "Analizador Diario de Ingestión"
- **Descripción**: Herramienta de diagnóstico que NO guarda datos en BD
- **Permisos**: Solo ADMIN puede acceder

### **Zona de Subida de Archivos**
- **Componente**: `FileUploadZone`
- **Archivos aceptados**: `.txt` (GPS, ESTABILIDAD, ROTATIVO)
- **Opción**: Geocodificación (convertir coordenadas a direcciones)
- **Acciones**: Analizar, Limpiar

### **Tabs de Navegación**
- **Tab 0**: "Análisis" (icono: Assessment)
- **Tab 1**: "Reproducción Temporal" (icono: PlayArrow)

---

## ⏱️ PESTAÑA "REPRODUCCIÓN TEMPORAL" - ANÁLISIS DETALLADO

### **Componente Principal: `OperationalTimelinePlayer`**

#### **1. LAYOUT GENERAL**

La pestaña se divide en **2 columnas**:

```
┌─────────────────────────────────────────────────────────┐
│  COLUMNA IZQUIERDA (50%)        │  COLUMNA DERECHA (50%) │
├─────────────────────────────────┼────────────────────────┤
│  📊 Timeline Scrubber           │  🎮 Timeline Controls  │
│  (Barra de tiempo con slider)   │  (Play/Pause/Velocidad)│
│                                 │                        │
│  📋 Estado Actual               │  🗺️ Mapa Interactivo  │
│  (Clave, Rotativo, Velocidad)   │  (Ruta GPS + Eventos) │
│                                 │                        │
│  ⏱️ Tiempos Acumulados          │                        │
│  (Por cada clave operativa)     │                        │
│                                 │                        │
│  🔔 Eventos en este instante    │                        │
│  (Estabilidad, Velocidad, etc.) │                        │
└─────────────────────────────────┴────────────────────────┘
```

---

### **2. COLUMNA IZQUIERDA - COMPONENTES DETALLADOS**

#### **A. Timeline Scrubber (`TimelineScrubber.tsx`)**

**Ubicación**: Parte superior de la columna izquierda

**Funcionalidades**:

1. **Barra de Tiempo Principal**
   - Slider horizontal que permite navegar por todo el día
   - Muestra hora actual y hora final del día
   - Formato: `HH:MM:SS`

2. **Bandas de Segmentos Operativos**
   - Banda de color sobre el slider que muestra los segmentos por clave:
     - 🔵 **TALLER** (Clave 0): `#6366f1` (indigo)
     - 🟢 **PARQUE** (Clave 1): `#10b981` (green)
     - 🔴 **EMERGENCIA** (Clave 2): `#ef4444` (red)
     - 🟠 **INCENDIO** (Clave 3): `#f97316` (orange)
     - ⚫ **REGRESO** (Clave 5): `#6b7280` (gray)
   - **Clickeable**: Al hacer clic en una banda, salta al inicio de ese segmento
   - **Tooltip**: Muestra nombre del segmento y hora de inicio

3. **Ticks de Eventos**
   - Marcadores verticales sobre el slider que indican eventos:
     - 🟡 **Estabilidad LEVE**: `#fbbf24` (yellow)
     - 🟠 **Estabilidad MODERADA**: `#f97316` (orange)
     - 🔴 **Estabilidad GRAVE**: `#ef4444` (red)
     - 🟣 **Exceso de Velocidad**: `#a855f7` (purple)
     - 🟢 **Entrada Geocerca**: `#10b981` (green)
     - 🔴 **Salida Geocerca**: `#ef4444` (red)
   - **Clickeable**: Al hacer clic en un tick, salta a ese evento
   - **Hover**: Se agranda al pasar el mouse

4. **Navegación Manual**
   - Arrastrar el slider para cambiar el instante actual
   - Throttling optimizado (30ms) para evitar demasiadas actualizaciones

---

#### **B. Estado Actual (Card)**

**Ubicación**: Debajo del Timeline Scrubber

**Información Mostrada**:

1. **Clave Operativa Actual**
   - Chip con icono y color según la clave:
     - 🔧 TALLER (Clave 0)
     - 🏠 PARQUE (Clave 1)
     - 🚗 EMERGENCIA (Clave 2)
     - 🔥 INCENDIO (Clave 3)
     - 🚗 REGRESO (Clave 5)

2. **Estado del Rotativo**
   - Chip que muestra: `ON` (rojo) o `OFF` (gris)

3. **Velocidad Actual**
   - Formato: `XX.X km/h` o `N/A` si no hay datos

4. **Geocerca Actual**
   - Si está dentro: Chip verde con nombre de la geocerca
   - Si está fuera: Texto "Fuera de geocerca"

5. **Segmento Activo** (si aplica)
   - Muestra el nombre del segmento actual
   - Duración del segmento (formato: `X min Y seg`)

---

#### **C. Tiempos Acumulados (Card)**

**Ubicación**: Debajo del Estado Actual

**Funcionalidad**:
- Muestra el tiempo acumulado hasta el instante actual para cada clave operativa
- Formato: `X min Y seg`
- Solo muestra claves con tiempo > 0
- Layout: Grid de 4 columnas con iconos y colores

**Ejemplo**:
```
🔧 TALLER: 15 min 30 seg
🏠 PARQUE: 2 horas 10 min
🚗 EMERGENCIA: 45 min
🔥 INCENDIO: 1 hora 20 min
```

---

#### **D. Eventos en este Instante (Card)**

**Ubicación**: Debajo de Tiempos Acumulados

**Funcionalidad**:
- Solo aparece si hay eventos en el instante actual
- Muestra hasta 3 tipos de eventos:

1. **Incidencia de Estabilidad**
   - Fondo coloreado según severidad:
     - GRAVE: `error.50` (rojo claro)
     - MODERADA: `warning.50` (naranja claro)
     - LEVE: `info.50` (azul claro)
   - Muestra: Tipo, Severidad, SI (Stability Index) si está disponible
   - **Clickeable**: Abre modal de detalle

2. **Exceso de Velocidad**
   - Fondo: `warning.50` (amarillo claro)
   - Muestra: Exceso sobre límite, límite de la vía
   - **Clickeable**: Abre modal de detalle

3. **Evento de Geocerca**
   - Fondo según tipo:
     - ENTER: `success.50` (verde claro)
     - EXIT: `error.50` (rojo claro)
   - Muestra: Tipo (Entrada/Salida), Nombre de geocerca
   - **Clickeable**: Abre modal de detalle

---

### **3. COLUMNA DERECHA - COMPONENTES DETALLADOS**

#### **A. Timeline Controls (`TimelineControls.tsx`)**

**Ubicación**: Parte superior de la columna derecha

**Controles Disponibles**:

1. **Botones de Navegación**
   - ⏮️ **Anterior** (SkipPrevious): Retrocede 1 punto
   - ▶️ **Play/Pause**: Reproduce o pausa la reproducción
   - ⏭️ **Siguiente** (SkipNext): Avanza 1 punto

2. **Selector de Velocidad**
   - Dropdown con opciones: `0.5x, 1x, 2x, 5x, 10x, 30x`
   - Icono cambia según velocidad:
     - < 1x: SlowMotionVideo
     - ≥ 1x: FastForward

3. **Modo de Reproducción**
   - Botones toggle:
     - **"Por puntos"**: Avanza punto por punto (más rápido, menos preciso)
     - **"Tiempo real"**: Avanza según tiempo real (más preciso, sincronizado)

4. **Toggles (Switches)**
   - **"Pausar en eventos"**: Pausa automáticamente cuando detecta un evento
   - **"Solo eventos"**: Solo salta entre eventos relevantes (ignora puntos normales)

5. **Estado Actual**
   - Chip que muestra: `Reproduciendo Xx` o `Pausado`

---

#### **B. Mapa Interactivo (`RouteMap.tsx`)**

**Ubicación**: Parte inferior de la columna derecha

**Funcionalidades**:

1. **Visualización de Ruta**
   - **Polyline azul**: Muestra la ruta recorrida hasta el instante actual
   - **Puntos GPS**: Círculos pequeños coloreados según:
     - Clave operativa (si hay timeline)
     - Velocidad (si no hay timeline)
   - **Subsampling**: Si hay > 1000 puntos, muestra cada 10 puntos para rendimiento

2. **Marker del Punto Actual**
   - Marcador azul grande que indica la posición actual
   - Se actualiza automáticamente durante la reproducción
   - **Popup**: Muestra hora, clave, velocidad
   - **Centrado automático**: El mapa se centra en el punto actual

3. **Eventos en el Mapa**
   - **Eventos de Estabilidad**:
     - Círculos coloreados según severidad:
       - GRAVE: Rojo (`#ef4444`)
       - MODERADA: Naranja (`#f97316`)
       - LEVE: Amarillo (`#eab308`)
     - Radio: 8px
     - **Clickeable**: Salta a ese evento en el timeline
   
   - **Excesos de Velocidad**:
     - Círculos morados según tipo:
       - EXCESO_GRAVE: `#7c3aed`
       - EXCESO_MODERADO: `#8b5cf6`
       - EXCESO_LEVE: `#a78bfa`
     - Radio: 6px
     - **Clickeable**: Salta a ese exceso en el timeline
   
   - **Eventos de Geocerca**:
     - Círculos grandes:
       - ENTER: Verde (`#22c55e`)
       - EXIT: Rojo (`#ef4444`)
     - Radio: 10px
     - **Clickeable**: Salta a ese evento en el timeline

4. **Geocercas (Polígonos)**
   - Polígonos semitransparentes que muestran las geocercas
   - Color: `#0ea5e9` (azul) por defecto
   - **Tooltip**: Nombre y tipo de geocerca

5. **Leyenda**
   - Texto en la parte inferior que explica los colores:
     - 🔵 Ruta GPS
     - 🟡🟠🔴 Eventos estabilidad (por severidad)
     - 🟣 Excesos de velocidad
     - 🟢 Entrada geocerca
     - 🔴 Salida geocerca
     - 🟦 Polígono geocerca

---

### **4. FUNCIONALIDADES AVANZADAS**

#### **A. Reproducción Automática**

**Modo "Por Puntos"**:
- Avanza punto por punto usando `setInterval`
- Velocidad controlada por `playSpeed`:
  - 1x = 100ms entre actualizaciones
  - 2x = 50ms
  - 5x = 20ms
  - 10x = 10ms
  - 30x = 3ms
- Más eficiente para navegación rápida

**Modo "Tiempo Real"**:
- Usa `requestAnimationFrame` para sincronización suave
- Avanza según tiempo real multiplicado por `playSpeed`
- Usa búsqueda binaria para encontrar el punto más cercano
- Más preciso y sincronizado con el tiempo real

**Modo "Solo Eventos"**:
- Solo salta entre eventos relevantes:
  - Inicio de segmentos
  - Eventos de estabilidad MODERADA/GRAVE
  - Excesos de velocidad > 20 km/h
  - Eventos de geocerca (ENTER/EXIT)
- Ignora puntos intermedios sin eventos

---

#### **B. Auto-Pausa en Eventos**

- Si está activado, pausa automáticamente cuando detecta:
  - Incidencia de estabilidad
  - Exceso de velocidad
  - Evento de geocerca
- Permite revisar el evento antes de continuar

---

#### **C. Atajos de Teclado**

- **Espacio**: Play/Pause
- **Flecha Izquierda**: Retrocede 1 punto
- **Flecha Derecha**: Avanza 1 punto
- **+**: Aumenta velocidad
- **-**: Disminuye velocidad

---

#### **D. Sincronización entre Componentes**

Todos los componentes están sincronizados:
- Al cambiar el slider → Actualiza mapa, estado, eventos
- Al hacer clic en evento del mapa → Salta en el timeline
- Al hacer clic en tick del timeline → Salta en el mapa
- Al reproducir → Todo se actualiza en tiempo real

---

### **5. MODAL DE DETALLE OPERATIVO**

**Componente**: `OperationalDetailModal`

**Activación**:
- Clic en evento de estabilidad
- Clic en exceso de velocidad
- Clic en evento de geocerca
- Clic en punto del mapa
- Clic en instante del timeline

**Información Mostrada**:
- Timestamp exacto
- Coordenadas (lat, lon)
- Clave operativa
- Estado del rotativo
- Velocidad
- Geocerca (si aplica)
- Eventos en ese instante
- Contexto temporal (antes/después)

---

## 🎮 FLUJO DE USO TÍPICO

1. **Subir archivos** (GPS, ESTABILIDAD, ROTATIVO)
2. **Ejecutar análisis** (botón "Analizar")
3. **Cambiar a pestaña "Reproducción Temporal"**
4. **Configurar controles**:
   - Velocidad: 1x, 2x, 5x, etc.
   - Modo: Por puntos o Tiempo real
   - Toggles: Pausar en eventos, Solo eventos
5. **Reproducir**:
   - Clic en Play para iniciar
   - Observar mapa y estado actual
   - Revisar eventos cuando aparezcan
6. **Navegar manualmente**:
   - Arrastrar slider para saltar a cualquier momento
   - Clic en ticks de eventos para saltar a eventos específicos
   - Clic en bandas de segmentos para saltar a segmentos
7. **Investigar eventos**:
   - Clic en evento del mapa → Abre modal de detalle
   - Clic en evento de la lista → Abre modal de detalle

---

## 📊 DATOS QUE SE MUESTRAN

### **Timeline (Array de puntos)**
Cada punto contiene:
- `idx`: Índice en el timeline
- `tMs`: Timestamp en milisegundos
- `timestamp`: Timestamp ISO string
- `lat`, `lon`: Coordenadas GPS
- `speedKmh`: Velocidad en km/h
- `rotativo`: 'ON' | 'OFF' | 'UNKNOWN'
- `opKey`: Clave operativa (0, 1, 2, 3, 5)
- `inGeofence`: Boolean
- `geofenceId`, `geofenceName`, `geofenceTag`: Info de geocerca
- `stability`: Evento de estabilidad (si aplica)
- `speedViolation`: Exceso de velocidad (si aplica)
- `geofenceEvent`: Evento de geocerca (si aplica)
- `accumulatedTimes`: Tiempos acumulados por clave

### **Segmentos**
- `clave`: Número de clave
- `nombre`: Nombre del segmento
- `startTime`, `endTime`: Timestamps
- `duracionSegundos`: Duración
- `startIdx`, `endIdx`, `anchorIdx`: Índices en timeline

### **Eventos**
- **Estabilidad**: tipo, severidad, SI, timestamp, coordenadas
- **Velocidad**: velocidad, límite, exceso, tipo de vía, timestamp
- **Geocerca**: tipo (ENTER/EXIT), geofenceId, timestamp, coordenadas

---

## 🔧 OPTIMIZACIONES TÉCNICAS

1. **Búsqueda Binaria**: Para encontrar puntos en timeline por timestamp
2. **Throttling**: En slider para evitar demasiadas actualizaciones
3. **Subsampling**: En mapa para rendimiento con muchos puntos
4. **Memoización**: Componentes memoizados para evitar re-renders innecesarios
5. **Lazy Loading**: Mapa cargado con React.lazy
6. **RequestAnimationFrame**: Para animaciones suaves

---

## 🎯 CASOS DE USO

1. **Revisar un día completo**: Reproducir todo el día a velocidad acelerada
2. **Investigar un evento específico**: Saltar directamente al evento y revisar contexto
3. **Analizar un segmento**: Saltar a un segmento y reproducir solo esa parte
4. **Verificar sincronización**: Verificar que GPS, rotativo y estabilidad están sincronizados
5. **Entender el flujo operativo**: Ver cómo cambian las claves operativas a lo largo del día
6. **Detectar anomalías**: Reproducir y observar comportamientos inusuales

---

## ⚠️ LIMITACIONES Y CONSIDERACIONES

1. **Rendimiento**: Con muchos puntos (> 10,000), puede ser lento
2. **Memoria**: Timeline completo se carga en memoria
3. **Precisión**: Modo "Por puntos" puede saltar algunos instantes
4. **Geocodificación**: Opcional, puede ralentizar el análisis
5. **Datos requeridos**: Necesita timeline generado por el backend

---

## 📝 NOTAS FINALES

- La pestaña solo aparece si hay datos de timeline disponibles
- Si no hay timeline, muestra mensaje: "No hay datos de timeline disponibles. Ejecuta el análisis primero."
- Todos los componentes están sincronizados en tiempo real
- El mapa se centra automáticamente en el punto actual durante la reproducción
- Los eventos son clickeables desde cualquier lugar (timeline, mapa, lista)

---

**Fecha de análisis**: 2025-01-27
**Versión del código**: 1.0
**Componentes principales**: `OperationalTimelinePlayer`, `TimelineScrubber`, `TimelineControls`, `RouteMap`
