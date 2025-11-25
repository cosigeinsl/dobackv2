# DOBACK v2.0 – Sistema de Análisis de Estabilidad Vehicular

## 📋 Descripción

Sistema robusto y modular para el análisis de estabilidad vehicular basado en datos del sistema DOBACK. Permite detectar eventos de bajo índice de estabilidad (SI), diagnosticar su causa mediante análisis físico, clasificarlos en categorías y generar informes Word profesionales con gráficas en color y análisis didáctico.

## ✨ Características principales

### 🔧 Procesamiento robusto
- **Parseo inteligente** de archivos TXT/CSV con reconstrucción temporal por marcas de segundo
- **Modo automático sin marcas de tiempo**: Si el archivo NO tiene marcas (HH:MM:SS), genera timestamps automáticamente asumiendo frecuencia configurable (default: 100 Hz)
- **Manejo de múltiples formatos** de fecha/hora (12h/24h, AM/PM)
- **Detección automática** de cambios de día
- **Resampleo uniforme** a frecuencias configurables (1-50 Hz)
- **4 métodos de suavizado**: media móvil, mediana, Savitzky-Golay, EMA
- **Filtrado de outliers** (percentiles 1%-99%)

### 🔍 Detección y diagnóstico avanzado
- **Detección automática** de eventos cuando SI < umbral configurable
- **Diagnóstico de tipo de vuelco** basado en criterios físicos:
  - Inclinación lateral excesiva (roll > 20°)
  - Curva a alta velocidad (ay > 0.3g)
  - Maniobra brusca (ω_roll > 15°/s)
- **Diagnóstico clásico** por compatibilidad (reglas por prioridad)
- **Clasificación en 4 categorías**:
  1. Curva a alta velocidad
  2. ZIG-ZAG (oscilaciones)
  3. Recuperación de estabilidad
  4. Combinación de maniobra y bache

### 📊 Visualización profesional
- **Gráficas interactivas** con Plotly
- **Modo de múltiples ejes Y** (por defecto):
  - 🔵 **Eje Y1 (izquierda)**: Stability Index [0-100%]
  - 🔴 **Eje Y2 (derecha)**: Roll angle φ [-30 a 30°]
  - 🟢 **Eje Y3 (derecha)**: Roll rate ω [-50 a 50 °/s, punteado]
- **Thresholds configurables**: Líneas horizontales para valores críticos
- **Modo clásico disponible**: Eje Y común opcional (rango -100 a 100)
- **Líneas verticales** en eventos (mínimo SI y ±N muestras)
- **Formato temporal inteligente** según duración del recorrido
- **Colores científicos** optimizados para detección de correlaciones

### 📄 Generación de informes Word
- **Estructura profesional**:
  1. Introducción al sistema DOBACK
  2. Resumen por día con tabla de eventos
  3. Análisis detallado por evento (máx. 4/día)
  4. Conclusiones con patrones identificados
- **Gráficas en color** de alta resolución (1200×550px, escala 2×)
- **Comentarios didácticos** en 6 secciones:
  - Diagnóstico (tipo de vuelco + causa)
  - Explicación sencilla (para no expertos)
  - Lectura de la gráfica
  - Interpretación técnica
  - Nivel de riesgo + métricas
  - "¿Por qué no se volcó?" (análisis de recuperación)
  - Recomendaciones prácticas
- **Exportación opcional a CSV** con todas las métricas

### 🔄 Soporte multi-archivo/multi-día
- Carga de **1-5 archivos** simultáneamente
- **Agrupación automática** por día
- **Selección de hasta 4 eventos por día** para el informe
- **Informe unificado** con todos los días seleccionados

## 🚀 Instalación

### 1. Clonar o descargar el proyecto

```bash
cd /ruta/del/proyecto
```

### 2. Instalar dependencias

```bash
pip install -r requirements_v2.txt
```

**Nota importante**: `kaleido` es necesario para exportar las gráficas de Plotly a PNG. Si tienes problemas con la instalación:

```bash
pip install kaleido --upgrade
```

Si `kaleido` no funciona, las gráficas no se incluirán en el informe, pero la aplicación seguirá funcionando.

### 3. Verificar instalación de scipy (opcional pero recomendado)

Para el suavizado Savitzky-Golay:

```bash
pip install scipy>=1.11.0
```

## 📖 Uso

### 1. Iniciar la aplicación

```bash
streamlit run app_doback_v2.py
```

La aplicación se abrirá en tu navegador (por defecto en `http://localhost:8501`).

### 2. Cargar archivos

En el panel lateral (**Sidebar**), haz clic en **"Sube 1–5 archivos DOBACK"** y selecciona tus archivos `.txt` o `.csv`.

### 3. Configurar parámetros (opcional)

Ajusta los parámetros según tus necesidades:

- **Procesado de señales**:
  - Frecuencia de resampleo (Hz)
  - Método de suavizado
  - Ventana de suavizado
  - Recorte de outliers
  
- **Detección de eventos**:
  - Umbral de SI (0..1)
  - Duración mínima (s)
  - Ventana de diagnóstico (±muestras)
  - Contexto para informe (±s)
  
- **Umbrales avanzados** (expandir):
  - Roll crítico
  - ay para curva rápida
  - Velocidad angular brusca

### 4. Visualizar datos

La aplicación mostrará:
- Gráficas interactivas por archivo
- Tabla de eventos detectados
- Métricas clave de cada evento

### 5. Seleccionar eventos para informe

Selecciona hasta **4 eventos por día** para incluir en el informe Word. Los eventos más severos (menor SI) aparecen preseleccionados.

### 6. Generar informe

Completa los metadatos:
- Título del informe
- Cliente/Proyecto
- Vehículo
- Autor
- Fecha

Marca **"Exportar también CSV con métricas"** si deseas un archivo CSV adicional con todas las métricas.

Haz clic en **"📥 Generar y descargar informe"** y espera unos segundos.

### 7. Descargar

Descarga el informe Word (.docx) y opcionalmente el CSV con métricas.

## 📁 Estructura del proyecto

```
.
├── app_doback_v2.py          # Aplicación principal Streamlit
├── doback_parser.py           # Parseo de archivos DOBACK
├── doback_processing.py       # Procesamiento de señales
├── doback_detection.py        # Detección y diagnóstico
├── doback_visualization.py    # Visualización con Plotly
├── doback_comments.py         # Generación de comentarios
├── doback_report.py           # Generación de informes DOCX
├── requirements_v2.txt        # Dependencias
├── README_v2.md               # Este archivo
└── tmp_report/                # Directorio temporal (se crea automáticamente)
```

## 🔬 Formato de archivos DOBACK

### Estructura esperada

**Opción 1: Con marcas de tiempo** (recomendado)
```
ESTABILIDAD;dd/mm/yyyy hh:mm:ss AM/PM;EQUIPO;...
ax; ay; az; gx; gy; gz; roll; pitch; yaw; ...; si; accmag; ...

HH:MM:SS AM/PM
valor1; valor2; ...; valorN
valor1; valor2; ...; valorN
...

HH:MM:SS AM/PM
valor1; valor2; ...; valorN
...
```

**Opción 2: Sin marcas de tiempo** (modo automático)
```
ESTABILIDAD;dd/mm/yyyy hh:mm:ss AM/PM;EQUIPO;...
ax; ay; az; gx; gy; gz; roll; pitch; yaw; ...; si; accmag; ...

valor1; valor2; ...; valorN
valor1; valor2; ...; valorN
valor1; valor2; ...; valorN
...
```

Si NO hay líneas con formato `HH:MM:SS`, la aplicación:
- Detecta automáticamente la ausencia de marcas
- Usa la fecha/hora de la cabecera como inicio
- Genera timestamps con frecuencia configurable (default: 100 Hz = 100 líneas/segundo)
- Muestra un mensaje informativo indicando que se usó el modo automático

### Columnas relevantes

| Columna | Descripción | Unidad | Posición (1-based) |
|---------|-------------|--------|-------------------|
| ax, ay, az | Aceleraciones lineales | mg | 1-3 |
| gx, gy, gz | Velocidades angulares | °/s | 4-6 |
| roll, pitch, yaw | Ángulos de orientación | grados | 7-9 |
| si | Índice de Estabilidad | 0..1 | 16 |
| accmag | Magnitud de aceleración | mg | 17 |

**Nota**: Si la columna `si` no tiene nombre, se extrae automáticamente de la posición 16 (1-based).

## 🎯 Criterios de diagnóstico

### Tipo de vuelco (nuevo sistema)

1. **Inclinación lateral excesiva**: roll > 20°
2. **Curva a alta velocidad**: ay > 0.3g, roll < 20°, ω < 10°/s
3. **Maniobra brusca**: ω_roll > 15°/s, roll < 10°

### Causa probable (sistema clásico)

1. |roll| > 15° → Inclinación lateral excesiva
2. |gy| > 45°/s → Maniobra lateral brusca
3. az > 1300 mg → Impacto o bache
4. |pitch| > 12° → Pendiente/cabeceo brusco
5. accmag > 1300 mg → Carga dinámica elevada

### Categorías (4)

1. **Curva a alta velocidad**: roll ≥ 20°, pocas inversiones
2. **ZIG-ZAG**: ≥4 inversiones de apoyo, amplitud ≥10°
3. **Recuperación**: SI sube ≥0.20 tras mínimo, roll baja
4. **Combinación**: Resto de casos

### Nivel de riesgo

| SI mínimo | Riesgo |
|-----------|--------|
| ≥ 85% | Bajo |
| 70-85% | Moderado |
| 40-70% | Alto |
| < 40% | Crítico |

## 🐛 Solución de problemas

### 🚨 CRÍTICO: Valores RAW sin convertir

**Síntoma**: Roll aparece con valores de 500°, 900°, 1467° o velocidades angulares > 1000 °/s.

**Causa**: El archivo contiene valores RAW del sensor (LSB) sin convertir a unidades físicas.

**Diagnóstico**:
1. Valores físicamente imposibles (vehículo vuelca a ~45°)
2. Saltos masivos en los datos
3. Mezcla de valores convertidos (0.67°) y raw (1467°)

**Solución**:
1. ✅ La app detecta automáticamente valores raw
2. ✅ Muestra advertencia con columnas afectadas
3. ✅ Ofrece conversión con factores configurables
4. ✅ Documenta en `PROBLEMA_VALORES_RAW.md` y `DIAGNOSTICO_ARCHIVO_000041.md`

**Pasos**:
1. Contacta al proveedor DOBACK para obtener factores de conversión
2. O aplica factor típico 0.0610 (para ±2000°/s range)
3. Activa "Recortar outliers" para eliminar saltos espurios
4. Verifica que roll quede en rango ±30°

---

### Error: "No se encontró la cabecera de variables"

**Causa**: El archivo no tiene la línea que empieza con `ax;`.

**Solución**: Verifica que el archivo tenga el formato correcto con cabecera de columnas.

### Error al exportar imágenes

**Causa**: `kaleido` no está instalado o tiene problemas.

**Solución**:
```bash
pip uninstall kaleido
pip install kaleido --upgrade
```

Si persiste el problema, el informe se generará sin imágenes (aparecerá una nota en el documento).

### Gráficas con líneas discontinuas

**Causa**: Muchos valores NaN en los datos.

**Solución**: Aumenta la ventana de suavizado o cambia el método de suavizado a "Media móvil" o "Mediana".

### No se detectan eventos

**Causa**: El umbral de SI es demasiado bajo.

**Solución**: Aumenta el umbral de SI en el panel lateral (ej. de 0.30 a 0.50).

### Warnings de pandas (fillna con method)

**Causa**: Uso de API deprecada de pandas en versiones ≥2.1.

**Solución**: Se actualizará en futuras versiones. No afecta la funcionalidad.

## 📊 Ejemplo de uso

### Caso típico: Análisis de 3 días de recorrido

1. Cargar 3 archivos (uno por día)
2. Configurar:
   - Umbral SI: 0.30
   - Resampleo: 10 Hz
   - Suavizado: Media móvil, 1s
3. Revisar gráficas y eventos detectados
4. Seleccionar 4 eventos más severos por día
5. Generar informe con título y metadatos
6. Descargar DOCX y CSV

**Tiempo estimado**: 2-3 minutos (incluye generación de gráficas).

## 🔄 Diferencias con v1 (app.py)

| Característica | v1 (app.py) | v2 (app_doback_v2.py) |
|----------------|-------------|----------------------|
| Estructura | Monolítico | Modular (7 módulos) |
| Diagnóstico | Solo clásico | Clásico + físico (ay, gy, roll) |
| Tipo de vuelco | No | ✅ Sí (3 tipos) |
| Comentarios | Básicos | Didácticos extensos (6 secciones) |
| Umbrales | Fijos | Configurables en UI |
| Exportación CSV | No | ✅ Opcional |
| Manejo errores | Básico | Robusto con mensajes claros |
| Documentación | Comentarios | README completo + docstrings |

## 📝 Licencia

Este software es propietario y está desarrollado específicamente para análisis de datos del sistema DOBACK.

## 👥 Soporte

Para reportar problemas o solicitar nuevas funcionalidades, contacta con el equipo de desarrollo.

---

**DOBACK v2.0** – Desarrollado con Python, Streamlit, Plotly y python-docx.

