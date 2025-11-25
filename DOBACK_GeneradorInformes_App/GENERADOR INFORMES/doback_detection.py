"""
Módulo de detección de eventos y diagnóstico de tipo de vuelco.
Implementa el sistema mejorado con análisis físico de ay, gy, roll.
"""
from typing import List, Dict, Optional, Union, Tuple
import numpy as np
import pandas as pd
from datetime import timedelta


def find_contiguous_regions(mask: pd.Series) -> List[Tuple[int, int]]:
    """
    Encuentra regiones contiguas donde mask == True.
    
    Args:
        mask: Serie booleana
        
    Returns:
        Lista de tuplas (inicio, fin) con índices
    """
    regions = []
    i = 0
    n = len(mask)
    
    while i < n:
        if mask.iloc[i]:
            j = i
            while j < n and mask.iloc[j]:
                j += 1
            regions.append((i, j))
            i = j
        else:
            i += 1
    
    return regions


def find_local_minima(si_series: pd.Series, min_prominence: float = 0.05, min_distance: int = 50) -> List[int]:
    """
    Encuentra mínimos locales en una serie de SI.
    
    Un mínimo local es un punto donde:
    - SI es menor que sus vecinos
    - SI sube al menos min_prominence después del mínimo
    - Hay al menos min_distance muestras entre mínimos consecutivos
    
    Args:
        si_series: Serie de valores de SI
        min_prominence: Prominencia mínima (cuánto debe subir SI después del mínimo)
        min_distance: Distancia mínima entre mínimos (en muestras)
        
    Returns:
        Lista de índices de mínimos locales
    """
    if len(si_series) < 3:
        return []
    
    si_values = si_series.values
    indices = si_series.index.tolist()
    minima = []
    
    # Buscar mínimos locales usando una ventana deslizante
    for i in range(1, len(si_values) - 1):
        # Verificar si es un mínimo local (menor que vecinos inmediatos)
        if si_values[i] < si_values[i-1] and si_values[i] < si_values[i+1]:
            # Verificar prominencia: debe haber una subida significativa después
            prominence_left = 0
            prominence_right = 0
            
            # Buscar hacia la izquierda
            for j in range(i-1, -1, -1):
                if si_values[j] > si_values[i]:
                    prominence_left = si_values[j] - si_values[i]
                    break
            
            # Buscar hacia la derecha
            for j in range(i+1, len(si_values)):
                if si_values[j] > si_values[i]:
                    prominence_right = si_values[j] - si_values[i]
                    break
            
            # Si tiene prominencia suficiente en algún lado
            max_prominence = max(prominence_left, prominence_right)
            if max_prominence >= min_prominence:
                minima.append(indices[i])
    
    # Filtrar mínimos que están muy cerca entre sí (mantener el más bajo)
    if len(minima) <= 1:
        return minima
    
    filtered_minima = []
    i = 0
    while i < len(minima):
        # Buscar grupo de mínimos cercanos
        group = [minima[i]]
        j = i + 1
        while j < len(minima) and (minima[j] - minima[j-1]) < min_distance:
            group.append(minima[j])
            j += 1
        
        # Mantener el más bajo del grupo
        group_values = [si_series.loc[idx] for idx in group]
        min_idx = group[np.argmin(group_values)]
        filtered_minima.append(min_idx)
        
        i = j
    
    return filtered_minima


def diagnosticar_tipo_vuelco(
    roll_max_abs: float,
    ay_max_abs_g: float,
    roll_rate_max_abs: float,
    umbrales: Optional[Dict] = None
) -> str:
    """
    Determina el tipo de vuelco según criterios físicos.
    
    Reglas (por prioridad):
    1. Inclinación lateral excesiva: roll > umbral_roll_critico
    2. Curva a alta velocidad: ay_g > umbral_ay y roll < roll_critico y roll_rate < roll_rate_critico
    3. Maniobra brusca: roll_rate > umbral_roll_rate_brusco y roll < roll_moderado
    4. No determinada
    
    Args:
        roll_max_abs: Máximo |roll| en grados
        ay_max_abs_g: Máximo |ay| en g (no mg)
        roll_rate_max_abs: Máximo |ω_roll| en °/s
        umbrales: Diccionario con umbrales personalizados
        
    Returns:
        Descripción del tipo de vuelco
    """
    # Umbrales por defecto
    default_umbrales = {
        "roll_critico": 20.0,           # grados
        "roll_moderado": 10.0,          # grados
        "ay_g_curva": 0.3,              # g
        "roll_rate_brusco": 15.0,       # °/s
        "roll_rate_curva_max": 10.0     # °/s
    }
    
    if umbrales:
        default_umbrales.update(umbrales)
    
    u = default_umbrales
    
    # Regla 1: Inclinación lateral excesiva (estático/cuasiestático)
    if roll_max_abs > u["roll_critico"]:
        return "Inclinación lateral excesiva (>{}°)".format(u["roll_critico"])
    
    # Regla 2: Curva a alta velocidad (dinámico)
    if (ay_max_abs_g > u["ay_g_curva"] and 
        roll_max_abs < u["roll_critico"] and 
        roll_rate_max_abs < u["roll_rate_curva_max"]):
        return "Curva a alta velocidad (ay>{}g)".format(u["ay_g_curva"])
    
    # Regla 3: Maniobra brusca (giro violento)
    if (roll_rate_max_abs > u["roll_rate_brusco"] and 
        roll_max_abs < u["roll_moderado"]):
        return "Maniobra lateral brusca (ω>{}°/s)".format(u["roll_rate_brusco"])
    
    # Regla 4: No determinada
    return "No determinada"


def diagnosticar_causa_clasica(
    roll_max: Optional[float],
    gy_max: Optional[float],
    az_max: Optional[float],
    pitch_max: Optional[float],
    accmag_max: Optional[float],
    umbrales: Optional[Dict] = None
) -> str:
    """
    Diagnóstico clásico por prioridad (compatibilidad con sistema anterior).
    
    Reglas:
    1. |roll| > 15° → Inclinación lateral excesiva
    2. |gy| > 45 °/s → Maniobra lateral brusca
    3. az > 1300 mg → Impacto o bache
    4. |pitch| > 12° → Pendiente o cabeceo brusco
    5. accmag > 1300 mg → Carga dinámica elevada
    6. Else → No determinada
    
    Args:
        roll_max: Valor con signo de roll en el mínimo (°)
        gy_max: Valor con signo de gy en el mínimo (°/s)
        az_max: Máximo de az (mg, positivo)
        pitch_max: Valor con signo de pitch (°)
        accmag_max: Máximo de magnitud de aceleración (mg)
        umbrales: Umbrales personalizados
        
    Returns:
        Descripción de la causa probable
    """
    # Umbrales por defecto
    default_umbrales = {
        "roll_clasico": 15.0,      # grados
        "gy_clasico": 45.0,        # °/s
        "az_bache": 1300.0,        # mg
        "pitch_clasico": 12.0,     # grados
        "accmag_clasico": 1300.0   # mg
    }
    
    if umbrales:
        default_umbrales.update(umbrales)
    
    u = default_umbrales
    
    def safe_abs(x):
        if x is None or np.isnan(x):
            return 0.0
        return abs(x)
    
    # Regla 1
    if safe_abs(roll_max) > u["roll_clasico"]:
        return "Inclinación lateral excesiva"
    
    # Regla 2
    if safe_abs(gy_max) > u["gy_clasico"]:
        return "Maniobra lateral brusca"
    
    # Regla 3
    if az_max is not None and not np.isnan(az_max) and az_max > u["az_bache"]:
        return "Impacto o bache"
    
    # Regla 4
    if safe_abs(pitch_max) > u["pitch_clasico"]:
        return "Pendiente o cabeceo brusco"
    
    # Regla 5
    if accmag_max is not None and not np.isnan(accmag_max) and accmag_max > u["accmag_clasico"]:
        return "Carga dinámica elevada"
    
    # Regla 6
    return "No determinada"


def clasificar_evento_por_riesgo(
    ev_df: pd.DataFrame,
    si_col: str = "si",
    time_col: str = "time"
) -> Tuple[str, str]:
    """
    Clasifica el evento según el nivel de riesgo de vuelco.
    
    Categorías basadas en índice de estabilidad y duración:
    
    🟢 LEVE: SI entre 50-70%, duración > 1s bajo 70%
       - Estado transitorio breve, recuperación automática
       
    🟡 MODERADO: SI entre 30-50%, duración > 1s
       - Requiere atención, riesgo medio
       
    🔴 GRAVE: SI < 30% O SI < 60% mantenido > 4s
       - Riesgo muy alto de vuelco
    
    Args:
        ev_df: DataFrame del evento (ventana de contexto)
        si_col: Nombre de la columna SI
        time_col: Nombre de la columna time
        
    Returns:
        Tupla (categoría, descripción_breve)
    """
    # Extraer serie de SI
    si = ev_df.get(si_col, pd.Series(dtype=float))
    time = ev_df.get(time_col, pd.Series(dtype='datetime64[ns]'))
    
    if si is None or len(si) == 0:
        return ("Moderado", "Datos insuficientes para clasificación")
    
    # Limpiar SI
    si_clean = si.ffill().fillna(1.0)
    
    # Calcular mínimo de SI
    si_min = float(np.nanmin(si_clean))
    
    # Calcular duración total del evento
    if time is not None and len(time) >= 2:
        duracion_total = (time.max() - time.min()).total_seconds()
    else:
        duracion_total = 0.0
    
    # Calcular tiempo bajo diferentes umbrales
    tiempo_bajo_70 = 0.0
    tiempo_bajo_60 = 0.0
    tiempo_bajo_50 = 0.0
    tiempo_bajo_30 = 0.0
    
    if time is not None and len(time) > 1:
        # Calcular intervalos de tiempo
        dt_mean = (time.max() - time.min()).total_seconds() / max(len(time) - 1, 1)
        
        tiempo_bajo_70 = float(np.sum(si_clean < 0.70) * dt_mean)
        tiempo_bajo_60 = float(np.sum(si_clean < 0.60) * dt_mean)
        tiempo_bajo_50 = float(np.sum(si_clean < 0.50) * dt_mean)
        tiempo_bajo_30 = float(np.sum(si_clean < 0.30) * dt_mean)
    
    # 🔴 GRAVE: SI < 30% O SI < 60% mantenido > 4s
    if si_min < 0.30:
        return (
            "🔴 Grave",
            f"Índice crítico < 30% (mín: {si_min*100:.1f}%). Riesgo muy alto de vuelco."
        )
    
    if tiempo_bajo_60 > 4.0:
        return (
            "🔴 Grave",
            f"Índice < 60% mantenido durante {tiempo_bajo_60:.1f}s. Situación prolongada de alto riesgo."
        )
    
    # 🟡 MODERADO: SI entre 30-50%, duración > 1s
    if 0.30 <= si_min < 0.50:
        if tiempo_bajo_50 > 1.0:
            return (
                "🟡 Moderado",
                f"Índice entre 30-50% (mín: {si_min*100:.1f}%) durante {tiempo_bajo_50:.1f}s. Requiere atención."
            )
        else:
            return (
                "🟡 Moderado",
                f"Índice entre 30-50% (mín: {si_min*100:.1f}%). Evento breve pero significativo."
            )
    
    # 🟢 LEVE: SI entre 50-70%, duración > 1s bajo 70%
    if 0.50 <= si_min < 0.70:
        if tiempo_bajo_70 > 1.0:
            return (
                "🟢 Leve",
                f"Índice entre 50-70% (mín: {si_min*100:.1f}%) durante {tiempo_bajo_70:.1f}s. Estado transitorio."
            )
        else:
            return (
                "🟢 Leve",
                f"Índice entre 50-70% (mín: {si_min*100:.1f}%). Evento momentáneo."
            )
    
    # SI >= 70%: Clasificar como LEVE (evento menor)
    if si_min >= 0.70:
        return (
            "🟢 Leve",
            f"Índice > 70% (mín: {si_min*100:.1f}%). Evento de bajo riesgo."
        )
    
    # Caso por defecto (no debería llegar aquí)
    return (
        "🟡 Moderado",
        f"Clasificación por defecto (SI mín: {si_min*100:.1f}%)."
    )


# Mantener función antigua por compatibilidad (deprecada)
def clasificar_evento_en_4_categorias(
    ev_df: pd.DataFrame,
    si_col: str = "si",
    roll_col: str = "roll"
) -> Tuple[str, str]:
    """
    DEPRECADA: Usar clasificar_evento_por_riesgo() en su lugar.
    
    Mantiene compatibilidad con código existente.
    """
    return clasificar_evento_por_riesgo(ev_df, si_col, "time")


def detectar_eventos(
    df: pd.DataFrame,
    si_threshold: float = 0.30,
    min_duration_s: float = 0.10,
    ventana_diagnostico: int = 5,
    umbrales_vuelco: Optional[Dict] = None,
    umbrales_clasicos: Optional[Dict] = None
) -> List[Dict]:
    """
    Detecta eventos de bajo SI y los diagnostica.
    
    Proceso:
    1. Crear máscara donde SI < threshold
    2. Encontrar regiones contiguas
    3. Para cada región:
       - Calcular duración
       - Si duración >= min_duration_s:
         - Encontrar mínimo de SI (instante crítico)
         - Analizar ventana ±N alrededor del mínimo
         - Calcular métricas
         - Diagnosticar tipo de vuelco y causa clásica
    
    Args:
        df: DataFrame con columnas: time, si, roll, ay, gy, pitch, az, accmag
        si_threshold: Umbral de SI para detectar eventos (0..1)
        min_duration_s: Duración mínima en segundos
        ventana_diagnostico: ±N muestras alrededor del mínimo
        umbrales_vuelco: Umbrales para diagnóstico de tipo de vuelco
        umbrales_clasicos: Umbrales para diagnóstico clásico
        
    Returns:
        Lista de diccionarios con info de cada evento
    """
    if "si" not in df.columns:
        raise ValueError("El DataFrame debe contener la columna 'si'")
    
    if "time" not in df.columns:
        raise ValueError("El DataFrame debe contener la columna 'time'")
    
    # Resetear índice para trabajar con índices enteros
    df = df.reset_index(drop=True)
    
    # Asegurar columnas necesarias
    required_cols = ["roll", "ay", "gy", "pitch", "az", "accmag"]
    for col in required_cols:
        if col not in df.columns:
            df[col] = np.nan
    
    # 1. Crear máscara de evento
    mask = df["si"] < float(si_threshold)
    
    # 2. Encontrar regiones contiguas
    regions = find_contiguous_regions(mask)
    
    eventos = []
    
    for i_start, i_end in regions:
        # Verificar duración
        t_start = pd.to_datetime(df.loc[i_start, "time"])
        t_end = pd.to_datetime(df.loc[i_end - 1, "time"])
        duration_s = (t_end - t_start).total_seconds()
        
        if duration_s < min_duration_s:
            continue
        
        # 3. Encontrar mínimos locales en la región (puede haber múltiples eventos)
        si_segment = df.loc[i_start:i_end-1, "si"]
        
        # Limpiar NaN antes de buscar mínimos
        si_segment_clean = si_segment.dropna()
        
        if len(si_segment_clean) == 0:
            continue
        
        # Encontrar mínimos locales con prominencia
        local_minima_indices = find_local_minima(
            si_segment_clean, 
            min_prominence=0.05,  # SI debe subir al menos 5% después del mínimo
            min_distance=50  # Al menos 50 muestras entre eventos
        )
        
        # Si no se encuentran mínimos locales, usar el mínimo global
        if len(local_minima_indices) == 0:
            idx_min_local = si_segment_clean.idxmin()
            if not pd.isna(idx_min_local):
                local_minima_indices = [int(idx_min_local)]
        
        # Procesar cada mínimo local como un evento separado
        for idx_min in local_minima_indices:
            si_min_value = df.loc[idx_min, "si"]
            
            # Validar que si_min no es NaN ni 0 (posible error de parseo)
            if pd.isna(si_min_value) or si_min_value == 0:
                # Si el valor es 0 o NaN, buscar alternativas cercanas
                # Buscar en ventana de ±10 muestras
                window_start = max(i_start, idx_min - 10)
                window_end = min(i_end, idx_min + 10)
                si_window = df.loc[window_start:window_end, "si"]
                si_window_no_zero = si_window[(si_window > 0) & (si_window.notna())]
                
                if len(si_window_no_zero) > 0:
                    idx_min = si_window_no_zero.idxmin()
                    si_min_value = df.loc[idx_min, "si"]
                else:
                    continue  # Saltar este mínimo
            
            si_min = float(si_min_value)
            t_min = pd.to_datetime(df.loc[idx_min, "time"])
            
            # 4. Definir ventana de diagnóstico ±N
            idx_ventana_start = max(0, idx_min - ventana_diagnostico)
            idx_ventana_end = min(len(df), idx_min + ventana_diagnostico + 1)
            
            # Timestamps de la ventana (para gráficas del informe)
            if "time" in df.columns:
                t_minus = pd.to_datetime(df.loc[idx_ventana_start, "time"])
                t_plus = pd.to_datetime(df.loc[idx_ventana_end - 1, "time"])
            else:
                delta_t = pd.Timedelta(seconds=max(ventana_diagnostico, 1) * 0.01)
                t_minus = t_min - delta_t
                t_plus = t_min + delta_t
            
            ventana_df = df.loc[idx_ventana_start:idx_ventana_end-1].copy()
            
            # 5. Calcular métricas en la ventana
            
            # Roll (grados)
            roll_values = pd.to_numeric(ventana_df["roll"], errors="coerce").values
            roll_max_abs = float(np.nanmax(np.abs(roll_values))) if roll_values.size > 0 else 0.0
            
            # Encontrar el valor con signo que tiene máximo |roll|
            if roll_values.size > 0:
                idx_roll_max = np.nanargmax(np.abs(roll_values))
                roll_max_signed = float(roll_values[idx_roll_max])
            else:
                roll_max_signed = 0.0
            
            # ay (convertir mg → g)
            ay_values_mg = pd.to_numeric(ventana_df["ay"], errors="coerce").values
            ay_values_g = ay_values_mg / 1000.0
            ay_max_abs_g = float(np.nanmax(np.abs(ay_values_g))) if ay_values_g.size > 0 else 0.0
            
            # gy = ω_roll (°/s)
            gy_values = pd.to_numeric(ventana_df["gy"], errors="coerce").values
            roll_rate_max_abs = float(np.nanmax(np.abs(gy_values))) if gy_values.size > 0 else 0.0
            
            # Valor con signo de gy en el máximo
            if gy_values.size > 0:
                idx_gy_max = np.nanargmax(np.abs(gy_values))
                gy_max_signed = float(gy_values[idx_gy_max])
            else:
                gy_max_signed = 0.0
            
            # pitch (grados)
            pitch_values = pd.to_numeric(ventana_df["pitch"], errors="coerce").values
            pitch_at_min = float(df.loc[idx_min, "pitch"]) if pd.notna(df.loc[idx_min, "pitch"]) else 0.0
            pitch_max_abs = float(np.nanmax(np.abs(pitch_values))) if pitch_values.size > 0 else 0.0
            
            # az (mg)
            az_values = pd.to_numeric(ventana_df["az"], errors="coerce").values
            az_max = float(np.nanmax(az_values)) if az_values.size > 0 and not np.all(np.isnan(az_values)) else None
            
            # accmag (mg)
            accmag_values = pd.to_numeric(ventana_df["accmag"], errors="coerce").values
            accmag_max = float(np.nanmax(accmag_values)) if accmag_values.size > 0 and not np.all(np.isnan(accmag_values)) else None
            
            # 6. Diagnóstico de tipo de vuelco (nuevo)
            tipo_vuelco = diagnosticar_tipo_vuelco(
                roll_max_abs=roll_max_abs,
                ay_max_abs_g=ay_max_abs_g,
                roll_rate_max_abs=roll_rate_max_abs,
                umbrales=umbrales_vuelco
            )
            
            # 7. Diagnóstico clásico (compatibilidad)
            causa_clasica = diagnosticar_causa_clasica(
                roll_max=roll_max_signed,
                gy_max=gy_max_signed,
                az_max=az_max,
                pitch_max=pitch_at_min,
                accmag_max=accmag_max,
                umbrales=umbrales_clasicos
            )
            
            # 8. Crear registro del evento
            evento = {
                "instante_idx": idx_min,
                "timestamp": t_min,
                "i_inicio": i_start,
                "i_fin": i_end - 1,
                "duracion_s": duration_s,
                "si_min": si_min,
                "tipo_vuelco": tipo_vuelco,
                "causa_probable": causa_clasica,
                # Métricas
                "roll_max_abs": roll_max_abs,
                "roll_max_signed": roll_max_signed,
                "ay_max_abs_g": ay_max_abs_g,
                "roll_rate_max_abs": roll_rate_max_abs,
                "gy_max_signed": gy_max_signed,
                "pitch_at_min": pitch_at_min,
                "pitch_max_abs": pitch_max_abs,
                "az_max": az_max,
                "accmag_max": accmag_max,
                # Índices de ventana
                "ventana_idx_start": idx_ventana_start,
                "ventana_idx_end": idx_ventana_end - 1,
                # Timestamps útiles para gráficas
                "timestamp_minus": t_minus,
                "timestamp_plus": t_plus,
            }
            
            eventos.append(evento)
    
    return eventos


def calcular_tiempos_recuperacion(
    df: pd.DataFrame,
    t_min: pd.Timestamp,
    umbrales: List[float] = [0.70, 0.85]
) -> Dict[float, float]:
    """
    Calcula el tiempo (en segundos) desde t_min hasta que SI supera cada umbral.
    
    Args:
        df: DataFrame con columnas 'time' y 'si'
        t_min: Timestamp del mínimo de SI
        umbrales: Lista de umbrales de SI (0..1)
        
    Returns:
        Diccionario {umbral: tiempo_s}
    """
    if "si" not in df.columns or "time" not in df.columns:
        return {}
    
    # Segmento después del mínimo
    seg = df[df["time"] >= t_min][["time", "si"]].dropna().copy()
    
    if seg.empty:
        return {}
    
    resultado = {}
    
    for umbral in umbrales:
        # Encontrar primera fila donde SI >= umbral
        hits = seg[seg["si"] >= umbral]
        
        if not hits.empty:
            t_hit = pd.to_datetime(hits.iloc[0]["time"])
            dt_s = (t_hit - pd.to_datetime(t_min)).total_seconds()
            resultado[umbral] = float(max(0.0, dt_s))
    
    return resultado

