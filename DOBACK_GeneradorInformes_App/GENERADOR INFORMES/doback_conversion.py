"""
Módulo de detección y conversión de valores raw de sensores IMU.
Aplica factores de conversión cuando se detectan valores fuera de rango físico.
"""
import numpy as np
import pandas as pd
from typing import Dict, Tuple, Optional


def detectar_valores_raw(df: pd.DataFrame) -> Dict[str, bool]:
    """
    Detecta si las columnas contienen valores raw (sin convertir) del sensor.
    
    Rangos físicos razonables para un vehículo:
    - roll, pitch: [-45°, +45°]
    - yaw: [-180°, +180°]
    - gx, gy, gz: [-200 °/s, +200 °/s] (valores muy extremos)
    - ax, ay, az: [-4000 mg, +4000 mg] (±4g para vehículos)
    
    Args:
        df: DataFrame con columnas de sensores
        
    Returns:
        Diccionario {columna: es_raw}
    """
    resultado = {}
    
    # Umbrales para detectar raw
    umbrales = {
        'roll': 90.0,      # Si > 90°, probablemente es raw
        'pitch': 90.0,
        'yaw': 360.0,
        'gx': 500.0,       # Si > 500°/s, probablemente es raw
        'gy': 500.0,
        'gz': 500.0,
        'ax': 10000.0,     # Si > 10000mg (10g), probablemente es raw
        'ay': 10000.0,
        'az': 10000.0
    }
    
    for col, umbral in umbrales.items():
        if col in df.columns:
            valores = df[col].dropna()
            if len(valores) > 0:
                max_abs = float(np.nanmax(np.abs(valores)))
                # Si el máximo supera el umbral, es raw
                resultado[col] = max_abs > umbral
            else:
                resultado[col] = False
    
    return resultado


def obtener_factores_conversion_tipicos() -> Dict[str, float]:
    """
    Factores de conversión típicos para sensores IMU comunes.
    
    Basado en sensores típicos como MPU6050, MPU9250, etc.
    
    Returns:
        Diccionario {columna: factor_de_conversion}
    """
    # Factores típicos (estos son estimaciones, pueden variar por sensor)
    return {
        'roll': 1/16.384,      # LSB to degrees (típico ±2000°/s range)
        'pitch': 1/16.384,
        'yaw': 1/16.384,
        'gx': 1/16.384,        # LSB to °/s (±2000°/s range)
        'gy': 1/16.384,
        'gz': 1/16.384,
        'ax': 1.0,             # Si ya está en mg, no convertir
        'ay': 1.0,
        'az': 1.0
    }


def convertir_columnas_raw(
    df: pd.DataFrame,
    columnas_raw: Dict[str, bool],
    factores: Optional[Dict[str, float]] = None
) -> Tuple[pd.DataFrame, Dict]:
    """
    Convierte columnas raw a unidades físicas.
    
    Args:
        df: DataFrame con los datos
        columnas_raw: Dict indicando qué columnas son raw
        factores: Factores de conversión personalizados (opcional)
        
    Returns:
        Tupla (DataFrame convertido, info_conversiones)
    """
    if factores is None:
        factores = obtener_factores_conversion_tipicos()
    
    df_conv = df.copy()
    info_conversiones = {}
    
    for col, es_raw in columnas_raw.items():
        if es_raw and col in df_conv.columns and col in factores:
            # Calcular valor original promedio
            valor_orig_medio = float(df_conv[col].abs().mean())
            
            # Aplicar conversión
            df_conv[col] = df_conv[col] * factores[col]
            
            # Calcular valor convertido promedio
            valor_conv_medio = float(df_conv[col].abs().mean())
            
            info_conversiones[col] = {
                'factor': factores[col],
                'original_medio': valor_orig_medio,
                'convertido_medio': valor_conv_medio
            }
    
    return df_conv, info_conversiones


def validar_rangos_fisicos(df: pd.DataFrame) -> Dict[str, str]:
    """
    Valida que los valores estén en rangos físicamente razonables.
    
    Args:
        df: DataFrame con datos convertidos
        
    Returns:
        Diccionario {columna: mensaje_advertencia} (solo si hay problemas)
    """
    advertencias = {}
    
    # Rangos físicos esperados (después de conversión)
    rangos_esperados = {
        'roll': (-45, 45, "°"),
        'pitch': (-45, 45, "°"),
        'yaw': (-180, 180, "°"),
        'gx': (-200, 200, "°/s"),
        'gy': (-200, 200, "°/s"),
        'gz': (-200, 200, "°/s"),
        'ax': (-4000, 4000, "mg"),
        'ay': (-4000, 4000, "mg"),
        'az': (-4000, 4000, "mg"),
        'si': (0, 1, "")
    }
    
    for col, (min_esp, max_esp, unidad) in rangos_esperados.items():
        if col in df.columns:
            valores = df[col].dropna()
            if len(valores) > 0:
                min_real = float(valores.min())
                max_real = float(valores.max())
                
                # Verificar si está fuera de rango razonable
                if min_real < min_esp * 2 or max_real > max_esp * 2:
                    advertencias[col] = (
                        f"Valores fuera de rango esperado: "
                        f"[{min_real:.1f}, {max_real:.1f}] {unidad} "
                        f"(esperado: [{min_esp}, {max_esp}] {unidad})"
                    )
    
    return advertencias

