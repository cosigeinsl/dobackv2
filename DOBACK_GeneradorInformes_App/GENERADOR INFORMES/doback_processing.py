"""
Módulo de procesamiento de señales para datos DOBACK.
Incluye resampleo, suavizado, recorte de outliers y decimación.
"""
from typing import Optional, Tuple, List
import numpy as np
import pandas as pd


def resample_to_uniform_grid(
    df: pd.DataFrame,
    target_hz: float,
    time_col: str = "time"
) -> pd.DataFrame:
    """
    Reindexar a cuadrícula temporal uniforme con interpolación.
    
    Args:
        df: DataFrame con columna temporal
        target_hz: Frecuencia objetivo en Hz
        time_col: Nombre de la columna temporal
        
    Returns:
        DataFrame reindexado
    """
    if target_hz <= 0:
        return df
    
    # Asegurar que está ordenado
    df = df.sort_values(time_col).copy()
    
    # Calcular intervalo en milisegundos
    dt_ms = max(1, int(round(1000 / target_hz)))
    
    # Crear cuadrícula uniforme
    t_min = df[time_col].min()
    t_max = df[time_col].max()
    uniform_grid = pd.date_range(t_min, t_max, freq=f"{dt_ms}ms")
    
    # Reindexar
    df_indexed = df.set_index(time_col)
    df_reindexed = df_indexed.reindex(uniform_grid)
    
    # Interpolar temporalmente
    df_reindexed = df_reindexed.interpolate(method="time")
    
    # Rellenar NaN residuales
    df_reindexed = df_reindexed.ffill().bfill()
    
    # Restaurar índice
    df_reindexed = df_reindexed.reset_index().rename(columns={"index": time_col})
    
    return df_reindexed


def apply_smoothing(
    df: pd.DataFrame,
    columns: List[str],
    method: str = "mean",
    window_seconds: float = 1.0,
    sampling_hz: float = 10.0
) -> pd.DataFrame:
    """
    Aplica suavizado a las columnas especificadas.
    
    Args:
        df: DataFrame con los datos
        columns: Lista de columnas a suavizar
        method: 'none', 'mean', 'median', 'savgol', 'ema'
        window_seconds: Tamaño de ventana en segundos
        sampling_hz: Frecuencia de muestreo para calcular ventana
        
    Returns:
        DataFrame con columnas suavizadas
    """
    if method == "none" or method is None:
        return df
    
    df = df.copy()
    
    # Calcular tamaño de ventana en muestras
    window_samples = max(3, int(round(window_seconds * sampling_hz)))
    
    # Filtrar columnas que existen
    existing_cols = [c for c in columns if c in df.columns]
    
    if method == "mean":
        df[existing_cols] = df[existing_cols].rolling(
            window_samples, 
            center=True, 
            min_periods=1
        ).mean()
    
    elif method == "median":
        df[existing_cols] = df[existing_cols].rolling(
            window_samples,
            center=True,
            min_periods=1
        ).median()
    
    elif method == "savgol":
        try:
            from scipy.signal import savgol_filter
            
            # Savitzky-Golay requiere ventana impar
            if window_samples % 2 == 0:
                window_samples += 1
            
            # Aplicar a cada columna
            for col in existing_cols:
                values = df[col].astype(float).values
                if len(values) >= window_samples:
                    df[col] = savgol_filter(
                        values,
                        window_length=window_samples,
                        polyorder=2,
                        mode="interp"
                    )
        except ImportError:
            # Fallback a media móvil si no está scipy
            df[existing_cols] = df[existing_cols].rolling(
                window_samples,
                center=True,
                min_periods=1
            ).mean()
    
    elif method == "ema":
        # Calcular alpha para EMA
        alpha = min(0.99, max(0.01, 2 / (window_samples + 1)))
        df[existing_cols] = df[existing_cols].ewm(
            alpha=alpha,
            adjust=False
        ).mean()
    
    return df


def clip_outliers(
    df: pd.DataFrame,
    columns: List[str],
    lower_percentile: float = 0.01,
    upper_percentile: float = 0.99
) -> pd.DataFrame:
    """
    Recorta valores extremos según percentiles.
    
    Args:
        df: DataFrame con los datos
        columns: Lista de columnas a recortar
        lower_percentile: Percentil inferior (0.01 = 1%)
        upper_percentile: Percentil superior (0.99 = 99%)
        
    Returns:
        DataFrame con valores recortados
    """
    df = df.copy()
    
    for col in columns:
        if col in df.columns:
            lower = df[col].quantile(lower_percentile)
            upper = df[col].quantile(upper_percentile)
            df[col] = df[col].clip(lower=lower, upper=upper)
    
    return df


def decimate_for_plotting(
    df: pd.DataFrame,
    max_points: int = 6000
) -> pd.DataFrame:
    """
    Reduce el número de puntos para visualización eficiente.
    
    Args:
        df: DataFrame con los datos
        max_points: Número máximo de puntos a mantener
        
    Returns:
        DataFrame decimado
    """
    if len(df) <= max_points:
        return df
    
    # Muestreo uniforme
    indices = np.linspace(0, len(df) - 1, max_points).astype(int)
    return df.iloc[indices].reset_index(drop=True)


def build_plot_dataframe(
    df: pd.DataFrame,
    columns: List[str],
    target_hz: Optional[float] = None,
    smooth_method: str = "mean",
    smooth_window_s: float = 1.0,
    clip_outliers_flag: bool = True,
    max_points: int = 6000
) -> pd.DataFrame:
    """
    Pipeline completo de procesamiento para visualización.
    
    Args:
        df: DataFrame original con columna 'time'
        columns: Columnas a procesar
        target_hz: Frecuencia de resampleo (None = no resamplear)
        smooth_method: Método de suavizado
        smooth_window_s: Ventana de suavizado en segundos
        clip_outliers_flag: Si recortar outliers
        max_points: Máximo de puntos para dibujar
        
    Returns:
        DataFrame procesado listo para graficar
    """
    # Asegurar que 'time' existe
    if "time" not in df.columns:
        raise ValueError("El DataFrame debe contener una columna 'time'")
    
    # Filtrar columnas que existen
    columns = [c for c in columns if c in df.columns]
    
    # Copiar solo las columnas necesarias
    work_df = df[["time"] + columns].dropna(subset=["time"]).copy()
    work_df = work_df.sort_values("time")
    
    # 1. Recortar outliers (antes de resampleo para mejor interpolación)
    if clip_outliers_flag:
        work_df = clip_outliers(work_df, columns, 0.01, 0.99)
    
    # 2. Resampleo a cuadrícula uniforme
    if target_hz and target_hz > 0:
        work_df = resample_to_uniform_grid(work_df, target_hz, "time")
        sampling_hz = target_hz
    else:
        # Estimar Hz actual
        if len(work_df) >= 2:
            duration = (work_df["time"].max() - work_df["time"].min()).total_seconds()
            sampling_hz = len(work_df) / max(duration, 0.001)
        else:
            sampling_hz = 10.0
    
    # 3. Suavizado
    work_df = apply_smoothing(
        work_df,
        columns,
        method=smooth_method,
        window_seconds=smooth_window_s,
        sampling_hz=sampling_hz
    )
    
    # 4. Decimación para visualización
    work_df = decimate_for_plotting(work_df, max_points)
    
    return work_df


def estimate_hz_from_dataframe(df: pd.DataFrame, time_col: str = "time") -> float:
    """
    Estima la frecuencia de muestreo de un DataFrame.
    
    Args:
        df: DataFrame con columna temporal
        time_col: Nombre de la columna temporal
        
    Returns:
        Frecuencia estimada en Hz
    """
    if len(df) < 2:
        return 0.0
    
    time_series = pd.to_datetime(df[time_col])
    duration_s = (time_series.max() - time_series.min()).total_seconds()
    
    if duration_s <= 0:
        return 0.0
    
    return len(df) / duration_s

