"""
DOBACK - Sistema de Análisis de Estabilidad Vehicular v2.0
Aplicación Streamlit robusta y modular

Características:
- Parseo robusto de archivos DOBACK (TXT/CSV)
- Reconstrucción temporal precisa por marcas de segundo
- Detección de eventos con diagnóstico físico mejorado
- Visualización con colores consistentes
- Generación de informes Word con análisis didáctico
- Soporte multi-archivo/multi-día
"""
import os
import streamlit as st
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from io import BytesIO

# Importar módulos propios
from doback_parser import read_doback_file, estimate_sampling_rate
from doback_processing import (
    build_plot_dataframe,
    estimate_hz_from_dataframe
)
from doback_detection import (
    detectar_eventos,
    clasificar_evento_por_riesgo
)
from doback_visualization import (
    create_overlay_figure,
    create_multi_yaxis_figure,
    export_figure_to_image,
    COLOR_VLINE,
    COLOR_VDOT
)
from doback_comments import generar_comentario_evento
from doback_report import crear_informe_docx, exportar_eventos_a_csv
from doback_conversion import (
    detectar_valores_raw,
    convertir_columnas_raw,
    validar_rangos_fisicos
)


# ========================================
# CONFIGURACIÓN DE LA PÁGINA
# ========================================
st.set_page_config(
    page_title="DOBACK v2.0 - Análisis de Estabilidad",
    page_icon="📊",
    layout="wide"
)


# ========================================
# SIDEBAR - CONFIGURACIÓN
# ========================================
st.sidebar.title("⚙️ Configuración")

# --- Carga de archivos ---
st.sidebar.subheader("📁 Archivos")
uploaded_files = st.sidebar.file_uploader(
    "Sube 1–5 archivos DOBACK (.txt o .csv)",
    type=["txt", "csv"],
    accept_multiple_files=True
)

# Opción para archivos sin marcas de tiempo
samples_per_second = st.sidebar.number_input(
    "Muestras/segundo (sin marcas de tiempo)",
    min_value=1,
    max_value=200,
    value=100,
    step=1,
    help="Si el archivo NO tiene marcas de tiempo (HH:MM:SS), se usará este valor para generar los timestamps automáticamente"
)

# --- Procesado de señales ---
st.sidebar.subheader("🛠️ Procesado de señales")

target_hz = st.sidebar.select_slider(
    "Resampleo uniforme (Hz)",
    options=[None, 1, 2, 5, 10, 20, 50],
    value=10,
    help="Frecuencia de resampleo. None = mantener frecuencia original"
)

smooth_method = st.sidebar.selectbox(
    "Método de suavizado",
    ["Ninguno", "Media móvil", "Mediana", "Savitzky-Golay", "EMA"],
    index=1,
    help="Algoritmo para suavizar las señales"
)

smooth_window_s = st.sidebar.slider(
    "Ventana de suavizado (s)",
    min_value=0.1,
    max_value=5.0,
    value=1.0,
    step=0.1,
    help="Tamaño de la ventana en segundos"
)

clip_outliers = st.sidebar.checkbox(
    "Recortar outliers (1%-99%)",
    value=True,
    help="Elimina valores extremos para mejor visualización"
)

max_points = st.sidebar.slider(
    "Máx. puntos a dibujar",
    min_value=1000,
    max_value=20000,
    value=6000,
    step=500,
    help="Limita el número de puntos para rendimiento"
)

# --- Detección de eventos ---
st.sidebar.subheader("🔎 Detección de eventos")

si_threshold = st.sidebar.slider(
    "Umbral de SI (0..1)",
    min_value=0.0,
    max_value=1.0,
    value=0.30,
    step=0.01,
    help="Eventos se detectan cuando SI < umbral"
)

min_duration_s = st.sidebar.slider(
    "Duración mínima (s)",
    min_value=0.0,
    max_value=5.0,
    value=0.10,
    step=0.05,
    help="Filtrar eventos muy breves"
)

ventana_diagnostico = st.sidebar.slider(
    "Ventana de diagnóstico (±muestras)",
    min_value=1,
    max_value=20,
    value=5,
    step=1,
    help="Muestras alrededor del mínimo para análisis"
)

context_s = st.sidebar.slider(
    "Contexto para informe (±s)",
    min_value=5,
    max_value=60,
    value=20,
    step=5,
    help="Segundos antes/después del mínimo en gráficas del informe"
)

# --- Umbrales de diagnóstico ---
with st.sidebar.expander("🎯 Umbrales avanzados (tipo de vuelco)"):
    umbral_roll_critico = st.slider(
        "Roll crítico (°)",
        min_value=10.0,
        max_value=30.0,
        value=20.0,
        step=1.0
    )
    
    umbral_ay_g_curva = st.slider(
        "ay para curva rápida (g)",
        min_value=0.1,
        max_value=0.5,
        value=0.3,
        step=0.05
    )
    
    umbral_roll_rate_brusco = st.slider(
        "Vel. angular brusca (°/s)",
        min_value=10.0,
        max_value=30.0,
        value=15.0,
        step=1.0
    )

mark_event_lines = st.sidebar.checkbox(
    "Marcar líneas de evento (±N)",
    value=True,
    help="Muestra líneas verticales en mínimo y ±N muestras"
)

# --- Opciones de visualización ---
with st.sidebar.expander("📊 Opciones de visualización"):
    use_multi_yaxis = st.checkbox(
        "Usar múltiples ejes Y",
        value=True,
        help="3 ejes Y independientes: SI (0-100%), Roll (-30 a 30°), Roll rate (-50 a 50 °/s)"
    )
    
    show_thresholds = st.checkbox(
        "Mostrar umbrales en gráfica",
        value=True,
        help="Líneas horizontales con valores críticos (SI=30%, Roll=±20°)"
    )
    
    if show_thresholds:
        threshold_si = st.number_input("Umbral SI (%)", 0, 100, 30, help="Línea horizontal para SI crítico")
        threshold_roll = st.number_input("Umbral Roll (°)", 0, 45, 20, help="Líneas horizontales para ±roll crítico")

# Mapeo de nombres de suavizado
SMOOTH_MAP = {
    "Ninguno": "none",
    "Media móvil": "mean",
    "Mediana": "median",
    "Savitzky-Golay": "savgol",
    "EMA": "ema"
}

# ========================================
# CONFIGURACIÓN DE LA GRÁFICA DEL INFORME
# ========================================
st.sidebar.subheader("📄 Configuración de la gráfica del informe")
use_report_custom = st.sidebar.checkbox(
    "Configurar manualmente el gráfico del informe",
    value=False,
    help="Permite usar la misma configuración que en la interfaz para la gráfica del informe."
)

if use_report_custom:
    report_context_window = st.sidebar.slider(
        "Contexto para informe (±s, gráfico)",
        min_value=5,
        max_value=60,
        value=context_s,
        step=1,
        help="Ventana de tiempo alrededor del evento que se mostrará en el informe."
    )
    report_target_hz_opt = st.sidebar.select_slider(
        "Resampleo informe (Hz)",
        options=[None, 1, 2, 5, 10, 20, 50],
        value=target_hz,
        help="Frecuencia de resampleo específica para la gráfica del informe."
    )
    smoothing_options = ["Ninguno", "Media móvil", "Mediana", "Savitzky-Golay", "EMA"]
    default_smooth_option = smooth_method if smooth_method in smoothing_options else "Ninguno"
    report_smooth_opt = st.sidebar.selectbox(
        "Suavizado informe",
        smoothing_options,
        index=smoothing_options.index(default_smooth_option)
    )
    report_smooth_window = st.sidebar.slider(
        "Ventana suavizado informe (s)",
        min_value=0.1,
        max_value=5.0,
        value=smooth_window_s,
        step=0.1
    )
    report_clip_outliers = st.sidebar.checkbox(
        "Recortar outliers (informe)",
        value=clip_outliers,
        help="Recorta valores extremos en la gráfica del informe."
    )
    report_max_points = st.sidebar.slider(
        "Máx. puntos en informe",
        min_value=1000,
        max_value=10000,
        value=max_points,
        step=500
    )
else:
    report_context_window = min(context_s, 10)
    report_target_hz_opt = None
    report_smooth_opt = "Ninguno"
    report_smooth_window = 0.1
    report_clip_outliers = False
    report_max_points = 5000

report_smooth_method = SMOOTH_MAP.get(report_smooth_opt, "none")
report_target_hz_value = None if report_target_hz_opt in (None, "None") else report_target_hz_opt


# ========================================
# TÍTULO PRINCIPAL
# ========================================
st.title("📊 DOBACK v2.0 – Sistema de Análisis de Estabilidad Vehicular")
st.markdown(
    "**Detección, diagnóstico y generación de informes** sobre eventos de baja estabilidad "
    "en recorridos de vehículos monitorizados con sistema DOBACK."
)
st.markdown("---")


# ========================================
# PROCESAMIENTO DE ARCHIVOS
# ========================================
if not uploaded_files:
    st.info(
        "👈 Sube 1–5 archivos DOBACK desde el panel lateral.\n\n"
        "El sistema reconstruirá el eje temporal por marcas de segundo, "
        "detectará eventos de bajo SI, diagnosticará su causa y permitirá "
        "generar un informe Word con análisis didáctico."
    )
    st.stop()

# Parsear archivos
datasets = []
errores = []
archivos_sin_fecha = []

with st.spinner("📂 Cargando y parseando archivos..."):
    for file in uploaded_files:
        try:
            # Leer contenido del archivo
            file_content = file.read()
            df, session_info = read_doback_file(
                file_content,
                samples_per_second=samples_per_second
            )
            
            # Determinar día y verificar si se detectó la fecha
            fecha_detectada = session_info.get("fecha_inicio")
            
            # Detectar si no hay fecha o si es la fecha por defecto (1970)
            if fecha_detectada is None or fecha_detectada.year == 1970:
                archivos_sin_fecha.append({
                    "name": file.name,
                    "file_content": file_content,
                    "df": df,
                    "session_info": session_info
                })
            else:
                day = fecha_detectada.date()
                
                datasets.append({
                    "name": file.name,
                    "df": df,
                    "session": session_info,
                    "day": day,
                    "drift_corregido": False
                })
                
                # Mostrar aviso si se usó modo automático
                if session_info.get("modo_temporal"):
                    st.info(
                        f"ℹ️ **{file.name}**: No se detectaron marcas de tiempo. "
                        f"Usando reconstrucción temporal {session_info['modo_temporal']} "
                        f"desde la hora de inicio de la cabecera."
                    )
        except Exception as e:
            errores.append(f"❌ **{file.name}**: {str(e)}")

# Mostrar errores si los hay
if errores:
    st.error("Se encontraron errores al procesar algunos archivos:")
    for err in errores:
        st.markdown(err)

# Inicializar estado de sesión para fechas manuales
if 'fechas_manuales' not in st.session_state:
    st.session_state.fechas_manuales = {}

# Manejar archivos sin fecha detectada
if archivos_sin_fecha:
    st.warning(
        f"⚠️ **Se encontraron {len(archivos_sin_fecha)} archivo(s) sin fecha detectada**  \n"
        "No se pudo detectar la fecha en la cabecera de estos archivos. "
        "Por favor, introduce la fecha y hora manualmente para cada archivo."
    )
    
    # Procesar archivos sin fecha
    for idx, archivo_info in enumerate(archivos_sin_fecha):
        nombre_archivo = archivo_info['name']
        
        # Verificar si ya se introdujo la fecha para este archivo
        if nombre_archivo in st.session_state.fechas_manuales:
            # Ya se procesó este archivo, añadirlo a datasets
            fecha_hora_guardada = st.session_state.fechas_manuales[nombre_archivo]
            
            # Recalcular timestamps
            df_nuevo = archivo_info['df'].copy()
            
            if archivo_info['session_info'].get('modo_temporal'):
                # Archivo sin marcas de tiempo
                tiempo_por_muestra = 1.0 / samples_per_second
                nuevos_timestamps = [
                    fecha_hora_guardada + timedelta(seconds=i * tiempo_por_muestra)
                    for i in range(len(df_nuevo))
                ]
                df_nuevo["time"] = pd.to_datetime(nuevos_timestamps)
            else:
                # Archivo con marcas de tiempo
                df_tiempos_orig = archivo_info['df']["time"]
                nuevos_timestamps = []
                for t in df_tiempos_orig:
                    t_dt = pd.to_datetime(t)
                    nuevo_t = datetime.combine(
                        fecha_hora_guardada.date(),
                        t_dt.time()
                    )
                    nuevos_timestamps.append(nuevo_t)
                df_nuevo["time"] = pd.to_datetime(nuevos_timestamps)
            
            # Actualizar session_info
            archivo_info['session_info']['fecha_inicio'] = fecha_hora_guardada
            
            # Añadir a datasets
            datasets.append({
                "name": nombre_archivo,
                "df": df_nuevo,
                "session": archivo_info['session_info'],
                "day": fecha_hora_guardada.date(),
                "drift_corregido": False
            })
            
            continue
        
        # Mostrar formulario para introducir fecha
        st.markdown("---")
        st.subheader(f"📅 Introducir fecha para: **{nombre_archivo}**")
        
        col_fecha, col_hora, col_btn = st.columns([2, 2, 1])
        
        with col_fecha:
            fecha_manual = st.date_input(
                "Fecha del archivo",
                value=datetime.today().date(),
                key=f"fecha_{idx}_{nombre_archivo}",
                help="Selecciona el día en que se realizó la medición"
            )
        
        with col_hora:
            hora_manual = st.time_input(
                "Hora de inicio",
                value=datetime.now().time().replace(hour=8, minute=0, second=0, microsecond=0),
                key=f"hora_{idx}_{nombre_archivo}",
                help="Selecciona la hora aproximada de inicio"
            )
        
        with col_btn:
            st.write("")  # Espaciado
            st.write("")  # Espaciado
            if st.button("✅ Aplicar", key=f"btn_{idx}_{nombre_archivo}", type="primary"):
                # Combinar fecha y hora
                fecha_hora_manual = datetime.combine(fecha_manual, hora_manual)
                
                # Guardar en session_state
                st.session_state.fechas_manuales[nombre_archivo] = fecha_hora_manual
                
                st.success(f"✅ Fecha guardada: {fecha_hora_manual.strftime('%d/%m/%Y %H:%M:%S')}")
                st.rerun()
    
    # Si hay archivos sin fecha pendientes, detener el flujo
    archivos_pendientes = [
        a['name'] for a in archivos_sin_fecha 
        if a['name'] not in st.session_state.fechas_manuales
    ]
    
    if archivos_pendientes:
        st.info(
            f"📋 **Archivos pendientes**: {', '.join(archivos_pendientes)}  \n"
            "Introduce las fechas para todos los archivos antes de continuar con el análisis."
        )
        st.stop()
    
    # Si todos los archivos tienen fecha, mostrar confirmación
    st.success(f"✅ Todas las fechas han sido configuradas correctamente.")
    st.markdown("---")

# Si no hay datasets válidos, detener
if not datasets:
    st.error("No se pudieron cargar archivos válidos. Verifica el formato.")
    st.stop()

st.success(f"✅ Se cargaron {len(datasets)} archivo(s) correctamente.")

# ========================================
# DETECCIÓN Y CONVERSIÓN DE VALORES RAW
# ========================================
st.subheader("⚙️ Análisis de valores del sensor")

# Detectar valores raw
archivos_con_raw = []
for pack in datasets:
    df = pack["df"]
    valores_raw = detectar_valores_raw(df)
    
    if any(valores_raw.values()):
        cols_raw = [col for col, es_raw in valores_raw.items() if es_raw]
        archivos_con_raw.append((pack["name"], cols_raw))

# Mostrar advertencias si hay valores raw
if archivos_con_raw:
    st.error(
        "🚨 **ADVERTENCIA: Se detectaron valores RAW sin convertir**  \n"
        "Los siguientes archivos contienen valores fuera de rangos físicos razonables para un vehículo:"
    )
    
    for nombre, cols in archivos_con_raw:
        st.write(f"  - **{nombre}**: {', '.join(cols)}")
    
    st.warning(
        "⚠️ **Problema identificado**: Los datos parecen estar en unidades raw del sensor (LSB) "
        "sin convertir a unidades físicas (°, °/s, mg).  \n\n"
        "**Valores típicos sospechosos**:  \n"
        "- Roll/Pitch: > 90° (un vehículo no puede inclinarse más de 45° sin volcar)  \n"
        "- Velocidades angulares: > 500°/s (valores muy altos para conducción normal)  \n\n"
        "**Solución recomendada**:  \n"
        "1. Verifica que el archivo DOBACK tenga los datos ya convertidos  \n"
        "2. Si el sistema DOBACK no convierte, usa un factor de conversión apropiado  \n"
        "3. Contacta con el proveedor del sistema para obtener los factores correctos"
    )
    
    # Opción para especificar factores de conversión
    with st.expander("🔧 Especificar factores de conversión"):
        st.markdown(
            "**Factores de conversión típicos del sistema DOBACK**:  \n"
            "Consulta la documentación de tu sensor IMU para valores exactos."
        )
        
        col_f1, col_f2, col_f3 = st.columns(3)
        
        with col_f1:
            st.markdown("**Ángulos (roll, pitch, yaw)**")
            factor_angulos = st.number_input(
                "Factor ángulos",
                min_value=0.0001,
                max_value=1.0,
                value=0.0610,  # 1/16.384 ≈ 0.061
                step=0.0001,
                format="%.4f",
                help="Típico: 1/16.384 = 0.0610 para ±2000°/s range"
            )
        
        with col_f2:
            st.markdown("**Velocidades angulares (gx, gy, gz)**")
            factor_gyro = st.number_input(
                "Factor gyro",
                min_value=0.0001,
                max_value=1.0,
                value=0.0610,
                step=0.0001,
                format="%.4f",
                help="Típico: 1/16.384 = 0.0610 para ±2000°/s range"
            )
        
        with col_f3:
            st.markdown("**Aceleraciones (ax, ay, az)**")
            factor_accel = st.number_input(
                "Factor accel",
                min_value=0.001,
                max_value=10.0,
                value=1.0,
                step=0.1,
                help="Si ya está en mg, usar 1.0"
            )
        
        if st.button("✅ Aplicar conversión con estos factores", type="primary"):
            factores_personalizados = {
                'roll': factor_angulos,
                'pitch': factor_angulos,
                'yaw': factor_angulos,
                'gx': factor_gyro,
                'gy': factor_gyro,
                'gz': factor_gyro,
                'ax': factor_accel,
                'ay': factor_accel,
                'az': factor_accel
            }
            
            conversiones_aplicadas = []
            
            for pack in datasets:
                df = pack["df"]
                valores_raw = detectar_valores_raw(df)
                
                if any(valores_raw.values()):
                    df_conv, info_conv = convertir_columnas_raw(df, valores_raw, factores_personalizados)
                    pack["df"] = df_conv
                    pack["conversion_aplicada"] = True
                    pack["info_conversion"] = info_conv
                    conversiones_aplicadas.append((pack["name"], info_conv))
            
            if conversiones_aplicadas:
                st.success(f"✅ Conversión aplicada a {len(conversiones_aplicadas)} archivo(s):")
                for nombre, info in conversiones_aplicadas:
                    st.write(f"**{nombre}**:")
                    for col, datos in info.items():
                        st.write(
                            f"  - {col}: {datos['original_medio']:.1f} → "
                            f"{datos['convertido_medio']:.2f} (×{datos['factor']:.4f})"
                        )
                st.rerun()
            else:
                st.info("No se detectaron valores raw para convertir.")

st.markdown("---")

# Inicializar estado de sesión para control de flujo
if 'drift_procesado' not in st.session_state:
    st.session_state.drift_procesado = False

# ========================================
# CORRECCIÓN DE DRIFT DE ROLL
# ========================================
col_header_drift, col_reset_drift = st.columns([4, 1])

with col_header_drift:
    st.subheader("🔧 Paso 1: Corrección de Drift de Roll")

with col_reset_drift:
    if st.session_state.drift_procesado:
        if st.button("🔄 Reiniciar", help="Volver a decidir sobre corrección de drift"):
            st.session_state.drift_procesado = False
            st.rerun()

st.markdown(
    "⚠️ **Decisión importante**: Antes de analizar los datos, decide si necesitas corregir el drift de roll.  \n"
    "El drift es una tendencia lineal acumulada que hace que roll se aleje del valor inicial sin razón física."
)

# Mostrar preview de drift detectado
st.markdown("### 📊 Pre-análisis de drift")
for pack in datasets:
    df = pack["df"]
    if "roll" in df.columns:
        roll_data = df["roll"].dropna()
        if len(roll_data) >= 10:
            indices_roll = np.arange(len(roll_data))
            roll_values = roll_data.values
            m = np.polyfit(indices_roll, roll_values, 1)[0]
            drift_estimado = abs(m * len(indices_roll))
            r0 = float(roll_values[0])
            rn = float(roll_values[-1])
            drift_inicio_fin = abs(rn - r0)
            drift_total = max(drift_estimado, drift_inicio_fin)
            
            direccion = "↗️ ascendente" if m > 0 else "↘️ descendente"
            color = "🔴" if drift_total >= 10 else "🟢"
            
            st.write(
                f"{color} **{pack['name']}**: "
                f"Inicio: {r0:.2f}° → Fin: {rn:.2f}° | "
                f"Drift estimado: **{drift_total:.2f}°** {direccion}"
            )

st.markdown("---")

col_drift1, col_drift2, col_drift3 = st.columns([2, 2, 2])

with col_drift1:
    umbral_drift = st.number_input(
        "Umbral de drift (°)",
        min_value=1.0,
        max_value=50.0,
        value=10.0,
        step=1.0,
        help="Diferencia mínima entre inicio y fin para considerar que hay drift"
    )

with col_drift2:
    if st.button("✅ SÍ, corregir drift de roll", type="primary"):
        with st.spinner("Aplicando corrección de drift..."):
            archivos_corregidos = []
            archivos_sin_drift = []
            
            for pack in datasets:
                df = pack["df"]
                nombre = pack["name"]
                
                if "roll" not in df.columns:
                    continue
                
                # Obtener serie de roll sin NaN
                roll_data = df["roll"].dropna()
                
                if len(roll_data) < 10:
                    continue
                
                # Crear índices para regresión lineal
                indices_roll = np.arange(len(roll_data))
                roll_values = roll_data.values
                
                # Calcular regresión lineal para detectar tendencia
                m = np.polyfit(indices_roll, roll_values, 1)[0]
                drift_estimado = abs(m * len(indices_roll))
                
                r0 = float(roll_values[0])
                rn = float(roll_values[-1])
                drift_inicio_fin = abs(rn - r0)
                drift_total = max(drift_estimado, drift_inicio_fin)
                
                if drift_total < umbral_drift:
                    archivos_sin_drift.append((nombre, drift_total))
                    continue
                
                # Aplicar corrección de drift lineal (usando regresión)
                indices_df = np.arange(len(df))
                poly_coef = np.polyfit(indices_roll, roll_values, 1)
                drift_line_regresion = np.polyval(poly_coef, indices_df)
                drift_r0 = drift_line_regresion[0]
                
                roll_corregido = df["roll"] - (drift_line_regresion - drift_r0)
                
                # Guardar en el DataFrame
                df["roll_corregido"] = roll_corregido
                pack["drift_corregido"] = True
                pack["drift_detectado"] = drift_total
                pack["drift_pendiente"] = m
                
                archivos_corregidos.append((nombre, drift_total, m, r0, rn))
            
            # Marcar como procesado
            st.session_state.drift_procesado = True
            
            # Mostrar resultados
            if archivos_corregidos:
                st.success(f"✅ **Corrección aplicada a {len(archivos_corregidos)} archivo(s)**:")
                for nombre, drift, pendiente, r0, rn in archivos_corregidos:
                    direccion = "ascendente" if pendiente > 0 else "descendente"
                    st.write(
                        f"  - **{nombre}**: Drift = **{drift:.2f}°** ({direccion}) → Corregido ✓"
                    )
            
            if archivos_sin_drift:
                st.info(f"ℹ️ {len(archivos_sin_drift)} archivo(s) sin drift significativo (< {umbral_drift}°)")

with col_drift3:
    if st.button("⏭️ NO corregir, continuar", type="secondary"):
        st.session_state.drift_procesado = True
        st.info("✅ Continuando sin corrección de drift.")

# Detener aquí hasta que se tome la decisión
if not st.session_state.drift_procesado:
    st.warning(
        "⏸️ **Esperando decisión**: Pulsa uno de los botones de arriba para continuar.\n\n"
        "- **SÍ, corregir drift**: Aplica corrección automática a archivos con drift ≥ umbral\n"
        "- **NO corregir**: Usa los datos originales sin modificar"
    )
    st.stop()

st.markdown("---")


# ========================================
# VISUALIZACIÓN POR ARCHIVO
# ========================================
st.header("📈 Paso 2: Visualización por archivo")
st.markdown("Gráficas con múltiples ejes Y para análisis de correlaciones temporales.")

for pack in datasets:
    # Indicar si se aplicó corrección de drift
    drift_info = ""
    if pack.get("drift_corregido"):
        drift_info = f" (Drift corregido: {pack.get('drift_detectado', 0):.2f}°)"
    
    st.subheader(f"📁 {pack['name']} — Día {pack['day']}{drift_info}")
    
    df = pack["df"]  # Usar directamente para reflejar correcciones
    
    # Info básica
    col_info1, col_info2, col_info3 = st.columns(3)
    col_info1.metric("Muestras", f"{len(df):,}")
    
    if len(df) >= 2:
        duration_s = (df["time"].max() - df["time"].min()).total_seconds()
        col_info2.metric("Duración", f"{duration_s / 60:.1f} min")
        hz = estimate_hz_from_dataframe(df)
        col_info3.metric("Frecuencia est.", f"{hz:.1f} Hz")
    
    # Expander con datos crudos
    with st.expander("🔍 Ver datos crudos (primeras 50 filas)"):
        st.dataframe(df.head(50), use_container_width=True)
    
    # Checkboxes para seleccionar series
    col1, col2, col3, col4 = st.columns(4)
    show_si = col1.checkbox(
        "Stability [%]",
        value=True,
        key=f"si_{pack['name']}"
    )
    show_roll = col2.checkbox(
        "Sideinclination [°]",
        value=True,
        key=f"roll_{pack['name']}"
    )
    show_pitch = col3.checkbox(
        "Frontinclination [°]",
        value=True,
        key=f"pitch_{pack['name']}"
    )
    show_yaw = col4.checkbox(
        "Rotation [°/s]",
        value=True,
        key=f"yaw_{pack['name']}"
    )
    
    # Procesar para visualización
    # Determinar qué columna de roll usar (priorizar corregido si existe)
    roll_col_to_use = "roll_corregido" if "roll_corregido" in df.columns else "roll"
    
    cols_to_plot = []
    if "si" in df.columns:
        cols_to_plot.append("si")
    if roll_col_to_use in df.columns:
        cols_to_plot.append(roll_col_to_use)
    if "pitch" in df.columns:
        cols_to_plot.append("pitch")
    if "yaw" in df.columns:
        cols_to_plot.append("yaw")
    elif "gz" in df.columns:
        cols_to_plot.append("gz")
    
    df_plot = build_plot_dataframe(
        df,
        columns=cols_to_plot,
        target_hz=target_hz,
        smooth_method=SMOOTH_MAP[smooth_method],
        smooth_window_s=smooth_window_s,
        clip_outliers_flag=clip_outliers,
        max_points=max_points
    )
    
    # Crear figura
    if use_multi_yaxis:
        # Preparar thresholds si están activados
        thresholds = None
        if show_thresholds:
            thresholds = {
                'si': threshold_si,
                'roll': threshold_roll
            }
        
        fig = create_multi_yaxis_figure(
            df_plot,
            show_si=show_si,
            show_roll=show_roll,
            show_roll_rate=show_yaw,  # Usar el mismo checkbox que yaw
            title=f"{pack['name']} — Análisis de Estabilidad (3 ejes Y)",
            force_time_axis=True,
            thresholds=thresholds
        )
    else:
        # Modo clásico con eje Y común
        fig = create_overlay_figure(
            df_plot,
            show_si=show_si,
            show_roll=show_roll,
            show_pitch=show_pitch,
            show_yaw=show_yaw,
            y_range=(-100, 100),
            title=f"{pack['name']} — Vista general (eje común)",
            force_time_axis=True
        )
    
    st.plotly_chart(fig, use_container_width=True)
    
    st.markdown("---")


# ========================================
# DETECCIÓN DE EVENTOS
# ========================================
st.header("🔎 Paso 3: Detección y diagnóstico de eventos")
st.markdown(
    "Eventos detectados cuando **SI < umbral configurado**. "
    "Cada evento se diagnostica según criterios físicos y se clasifica en 4 categorías."
)

# Umbrales personalizados
umbrales_vuelco = {
    "roll_critico": umbral_roll_critico,
    "roll_moderado": 10.0,
    "ay_g_curva": umbral_ay_g_curva,
    "roll_rate_brusco": umbral_roll_rate_brusco,
    "roll_rate_curva_max": 10.0
}

# Detectar eventos en todos los archivos
all_events = []

with st.spinner("🔍 Detectando eventos..."):
    for pack in datasets:
        df = pack["df"]
        
        # Crear DataFrame para detección usando roll corregido si existe
        df_deteccion = df.copy()
        if "roll_corregido" in df_deteccion.columns:
            df_deteccion["roll"] = df_deteccion["roll_corregido"].copy()
        
        eventos = detectar_eventos(
            df_deteccion,
            si_threshold=si_threshold,
            min_duration_s=min_duration_s,
            ventana_diagnostico=ventana_diagnostico,
            umbrales_vuelco=umbrales_vuelco
        )
        
        # Añadir info de contexto
        for ev in eventos:
            # Clasificar por nivel de riesgo
            t_min = ev["timestamp"]
            t0 = t_min - pd.Timedelta(seconds=context_s)
            t1 = t_min + pd.Timedelta(seconds=context_s)
            ev_df = df_deteccion[(df_deteccion["time"] >= t0) & (df_deteccion["time"] <= t1)].copy()
            
            categoria, descripcion_cat = clasificar_evento_por_riesgo(ev_df)
            
            ev["src_name"] = pack["name"]
            ev["day"] = pack["day"]
            ev["categoria"] = categoria
            ev["descripcion_categoria"] = descripcion_cat
            
            all_events.append(ev)

# Mostrar resumen
if not all_events:
    st.info(
        "✅ No se detectaron eventos por debajo del umbral configurado. "
        "Puedes ajustar el umbral de SI en el panel lateral."
    )
    st.stop()

st.success(f"✅ Se detectaron **{len(all_events)} evento(s)** en total.")

# Crear tabla
table_data = []
for i, ev in enumerate(all_events):
    table_data.append({
        "ID": f"{ev['src_name']}#{i+1}",
        "Día": ev["day"],
        "Archivo": ev["src_name"],
        "Hora mínima": ev["timestamp"].strftime("%H:%M:%S"),
        "Duración (s)": round(ev["duracion_s"], 2),
        "SI mín (%)": round(ev["si_min"] * 100, 2),
        "Categoría": ev["categoria"],
        "Tipo de vuelco": ev["tipo_vuelco"],
        "Causa probable": ev["causa_probable"]
    })
    all_events[i]["evento_id"] = f"{ev['src_name']}#{i+1}"

df_events = pd.DataFrame(table_data).sort_values(["Día", "SI mín (%)"])

st.dataframe(df_events, use_container_width=True)

st.caption(
    "💡 **Tip**: Las categorías indican el nivel de riesgo:  \n"
    "🟢 **Leve** (SI: 50-70%), 🟡 **Moderado** (SI: 30-50%), 🔴 **Grave** (SI < 30% o < 60% por > 4s).  \n"
    "Ordena por 'SI mín (%)' para ver los eventos más severos. Puedes seleccionar hasta **4 eventos por día**."
)


# ========================================
# SELECCIÓN DE EVENTOS PARA INFORME
# ========================================
st.header("📋 Paso 4: Selección de eventos para informe")
st.markdown(
    "Selecciona hasta **4 eventos por cada día** para incluir en el informe Word. "
    "Los eventos seleccionados incluirán gráficas detalladas y análisis completo."
)

# Agrupar por día
eventos_por_dia = {}
for ev in all_events:
    dia = ev["day"]
    if dia not in eventos_por_dia:
        eventos_por_dia[dia] = []
    eventos_por_dia[dia].append(ev)

# Crear multiselect por día
selecciones_por_dia = {}

for dia in sorted(eventos_por_dia.keys()):
    evs_dia = eventos_por_dia[dia]
    
    st.subheader(f"🗓️ Día {dia.strftime('%d/%m/%Y')}")
    
    # Ordenar por SI mínimo
    evs_dia_sorted = sorted(evs_dia, key=lambda e: e["si_min"])
    
    # Opciones para multiselect
    opciones = [ev["evento_id"] for ev in evs_dia_sorted]
    
    # Preseleccionar los 4 más severos
    default_selection = opciones[:min(4, len(opciones))]
    
    seleccionados = st.multiselect(
        f"Selecciona hasta 4 eventos",
        options=opciones,
        default=default_selection,
        key=f"select_{dia}",
        max_selections=4,
        format_func=lambda x: f"{x} — SI: {next(e['si_min'] for e in evs_dia_sorted if e['evento_id'] == x)*100:.1f}%"
    )
    
    selecciones_por_dia[dia] = seleccionados

# Eventos seleccionados finales
eventos_seleccionados = []
for dia, ids in selecciones_por_dia.items():
    for evento_id in ids:
        ev = next((e for e in all_events if e["evento_id"] == evento_id), None)
        if ev:
            eventos_seleccionados.append(ev)

if not eventos_seleccionados:
    st.warning("⚠️ No has seleccionado ningún evento. Selecciona al menos uno para generar el informe.")
    st.stop()

st.success(f"✅ {len(eventos_seleccionados)} evento(s) seleccionado(s) para el informe.")


# ========================================
# GENERACIÓN DE INFORME
# ========================================
st.header("📄 Paso 5: Generar informe Word")

col1, col2 = st.columns(2)

with col1:
    titulo_informe = st.text_input(
        "Título del informe",
        value="Informe de Conducción – Sistema DOBACK 2.0"
    )
    cliente = st.text_input("Cliente / Proyecto", value="")
    vehiculo = st.text_input("Vehículo", value="")

with col2:
    autor = st.text_input("Autor", value="")
    fecha_informe = st.date_input("Fecha del informe", value=datetime.today().date())
    exportar_csv = st.checkbox(
        "Exportar también CSV con métricas",
        value=False,
        help="Genera un CSV con todas las métricas de los eventos para trazabilidad"
    )

if st.button("📥 Generar y descargar informe", type="primary"):
    with st.spinner("🎨 Generando gráficas y comentarios..."):
        # Crear directorio temporal
        os.makedirs("tmp_report", exist_ok=True)
        
        imagenes = {}
        comentarios = {}
        
        # Procesar cada evento seleccionado
        for ev in eventos_seleccionados:
            # Buscar dataset origen
            pack = next((p for p in datasets if p["name"] == ev["src_name"]), None)
            if not pack:
                continue
            
            df_informe = pack["df"].copy()
            
            # Usar roll_corregido si existe
            if "roll_corregido" in df_informe.columns:
                df_informe["roll"] = df_informe["roll_corregido"].copy()
            
            evento_id = ev["evento_id"]
            
            # Ventana de contexto (configurable para el informe)
            t_min = pd.to_datetime(ev["timestamp"])
            zoom_context = report_context_window
            t0 = t_min - pd.Timedelta(seconds=zoom_context)
            t1 = t_min + pd.Timedelta(seconds=zoom_context)
            window_df = df_informe[(df_informe["time"] >= t0) & (df_informe["time"] <= t1)].copy()
            
            # Configuración de procesamiento para la gráfica del informe
            if use_report_custom:
                target_hz_report = report_target_hz_value
                smooth_method_report = report_smooth_method
                smooth_window_report = report_smooth_window
                clip_outliers_report = report_clip_outliers
                max_points_report = report_max_points
            else:
                target_hz_report = None
                smooth_method_report = "none"
                smooth_window_report = 0.1
                clip_outliers_report = False
                max_points_report = 5000
            
            # Procesar para visualización del informe
            cols_for_report = ["si", "roll", "pitch", "yaw", "gz", "ay", "az", "accmag"]
            cols_for_report = [c for c in cols_for_report if c in window_df.columns]
            
            window_plot = build_plot_dataframe(
                window_df,
                columns=cols_for_report,
                target_hz=target_hz_report,
                smooth_method=smooth_method_report,
                smooth_window_s=smooth_window_report,
                clip_outliers_flag=clip_outliers_report,
                max_points=max_points_report
            )
            
            # Asegurar que el mínimo real del SI esté visible en la gráfica
            # Buscar el punto exacto del mínimo en el DataFrame original
            if len(window_df) > 0 and "si" in window_df.columns:
                # Encontrar el punto más cercano a t_min en el DataFrame original
                time_diffs_orig = (pd.to_datetime(window_df["time"]) - pd.to_datetime(t_min)).abs()
                closest_idx_orig = time_diffs_orig.idxmin()
                
                # Obtener el valor real del SI en ese punto del DataFrame original
                si_min_real_orig = window_df.loc[closest_idx_orig, "si"]
                si_min_real = ev["si_min"]
                
                # Usar el mínimo entre el valor real y el detectado (por si hay discrepancias)
                si_min_to_use = min(si_min_real, si_min_real_orig) if not pd.isna(si_min_real_orig) else si_min_real
                
                # Asegurar que este punto esté en window_plot
                if len(window_plot) > 0 and "si" in window_plot.columns:
                    # Encontrar el punto más cercano a t_min en window_plot
                    time_diffs_plot = (pd.to_datetime(window_plot["time"]) - pd.to_datetime(t_min)).abs()
                    closest_idx_plot = time_diffs_plot.idxmin()
                    
                    # Ajustar el valor en ese punto para que muestre el mínimo real
                    window_plot.loc[closest_idx_plot, "si"] = si_min_to_use
                    
                    # También buscar el mínimo global en window_plot y ajustarlo si es necesario
                    si_min_in_plot = window_plot["si"].min()
                    if si_min_in_plot > si_min_to_use + 0.05:  # Si el mínimo en la gráfica es >5% mayor
                        # Ajustar el punto más cercano al timestamp del evento
                        window_plot.loc[closest_idx_plot, "si"] = si_min_to_use
            
            # Verificar que window_plot no está vacío
            if len(window_plot) == 0:
                st.warning(f"⚠️ No hay datos para graficar en {evento_id}. Saltando...")
                continue
            
            # Verificar que tiene las columnas necesarias
            if "time" not in window_plot.columns:
                st.warning(f"⚠️ Falta columna 'time' en {evento_id}. Saltando...")
                st.write(f"Columnas disponibles: {window_plot.columns.tolist()}")
                continue
            
            # Líneas verticales
            vlines = None
            if mark_event_lines:
                idx_min = ev.get("instante_idx")
                idx_v_start = ev.get("ventana_idx_start")
                idx_v_end = ev.get("ventana_idx_end")
                
                # Recuperar timestamps precalculados
                t_minus = pd.to_datetime(ev.get("timestamp_minus")) if ev.get("timestamp_minus") is not None else None
                t_plus = pd.to_datetime(ev.get("timestamp_plus")) if ev.get("timestamp_plus") is not None else None
                
                # Recalcular t_min desde el DataFrame original si es posible
                if idx_min is not None and idx_min in df_informe.index:
                    t_min = pd.to_datetime(df_informe.loc[idx_min, "time"])
                
                # Si no se pasaron los timestamps (compatibilidad), calcularlos
                if t_minus is None or t_plus is None:
                    if (
                        idx_v_start is not None and idx_v_start in df_informe.index and
                        idx_v_end is not None and idx_v_end in df_informe.index
                    ):
                        t_minus = pd.to_datetime(df_informe.loc[idx_v_start, "time"])
                        t_plus = pd.to_datetime(df_informe.loc[idx_v_end, "time"])
                    else:
                        # Fallback: usar ventanas basadas en frecuencia local
                        if len(window_df) > 1:
                            time_diff = (window_df["time"].iloc[-1] - window_df["time"].iloc[0]).total_seconds()
                            freq_hz = len(window_df) / time_diff if time_diff > 0 else 10.0
                        else:
                            freq_hz = 10.0
                        delta_t = ventana_diagnostico / max(freq_hz, 0.1)
                        t_minus = t_min - pd.Timedelta(seconds=delta_t)
                        t_plus = t_min + pd.Timedelta(seconds=delta_t)
                
                # Limitar a la ventana mostrada
                if len(window_plot) > 0:
                    t_min_plot = pd.to_datetime(window_plot["time"].min())
                    t_max_plot = pd.to_datetime(window_plot["time"].max())
                    t_minus = max(t_minus, t_min_plot)
                    t_plus = min(t_plus, t_max_plot)
                
                vlines = [
                    {
                        "x": t_minus,
                        "dash": "dot",
                        "color": COLOR_VDOT,
                        "label": f"-{ventana_diagnostico} muestras",
                        "pos": "bottom left",
                        "width": 1.5
                    },
                    {
                        "x": t_min,
                        "dash": "solid",
                        "color": COLOR_VLINE,
                        "label": "SI mínimo",
                        "pos": "top center",
                        "width": 2.5
                    },
                    {
                        "x": t_plus,
                        "dash": "dot",
                        "color": COLOR_VDOT,
                        "label": f"+{ventana_diagnostico} muestras",
                        "pos": "bottom right",
                        "width": 1.5
                    }
                ]
            
            # Crear figura (usar múltiples ejes Y para mejor visualización en informe)
            title_fig = f"{evento_id} – {ev['categoria']} (SI mín={ev['si_min']*100:.1f}%)"
            
            # Thresholds para el informe
            thresholds_informe = {
                'si': si_threshold * 100,  # Convertir a porcentaje
                'roll': 20  # Umbral estándar de riesgo
            }
            
            fig = create_multi_yaxis_figure(
                window_plot,
                show_si=True,
                show_roll=True,
                show_roll_rate=True,
                title=title_fig,
                force_time_axis=True,
                vlines=vlines,
                thresholds=thresholds_informe
            )
            
            # Exportar imagen
            img_filename = f"ev_{evento_id.replace('#', '_').replace('.', '_')}.png"
            img_path = os.path.join("tmp_report", img_filename)
            
            success = export_figure_to_image(fig, img_path, width=1200, height=550, scale=2)
            
            if success:
                imagenes[evento_id] = img_path
            
            # Generar comentario
            metricas = {
                "roll_max_abs": ev["roll_max_abs"],
                "roll_max_signed": ev["roll_max_signed"],
                "ay_max_abs_g": ev["ay_max_abs_g"],
                "roll_rate_max_abs": ev["roll_rate_max_abs"],
                "pitch_max_abs": ev["pitch_max_abs"],
                "az_max": ev.get("az_max"),
                "accmag_max": ev.get("accmag_max")
            }
            
            comentario = generar_comentario_evento(
                window_plot,
                categoria=ev["categoria"],
                tipo_vuelco=ev["tipo_vuelco"],
                causa_probable=ev["causa_probable"],
                si_min=ev["si_min"],
                t_min=t_min,
                metricas=metricas
            )
            
            comentarios[evento_id] = comentario
    
    with st.spinner("📝 Generando documento Word..."):
        # Metadatos
        metadatos = {
            "titulo": titulo_informe,
            "cliente": cliente,
            "vehiculo": vehiculo,
            "autor": autor,
            "fecha": fecha_informe
        }
        
        # Generar DOCX
        docx_buffer = crear_informe_docx(
            eventos_seleccionados=eventos_seleccionados,
            datasets=datasets,
            imagenes=imagenes,
            comentarios=comentarios,
            metadatos=metadatos
        )
        
        # Nombre de archivo
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename_docx = f"Informe_DOBACK_{timestamp}.docx"
        
        st.success("✅ Informe generado correctamente!")
        
        # Botón de descarga
        st.download_button(
            label="⬇️ Descargar informe Word (.docx)",
            data=docx_buffer,
            file_name=filename_docx,
            mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
        
        # Exportar CSV si se solicitó
        if exportar_csv:
            csv_path = os.path.join("tmp_report", f"eventos_{timestamp}.csv")
            exportar_eventos_a_csv(eventos_seleccionados, csv_path)
            
            if os.path.exists(csv_path):
                with open(csv_path, "rb") as f:
                    csv_data = f.read()
                
                st.download_button(
                    label="⬇️ Descargar CSV con métricas",
                    data=csv_data,
                    file_name=f"eventos_{timestamp}.csv",
                    mime="text/csv"
                )


# ========================================
# PIE DE PÁGINA
# ========================================
st.markdown("---")
st.markdown(
    """
    <div style='text-align: center; color: gray; font-size: 0.9em;'>
    DOBACK v2.0 – Sistema de Análisis de Estabilidad Vehicular<br>
    Desarrollado para el análisis científico de eventos de conducción
    </div>
    """,
    unsafe_allow_html=True
)

