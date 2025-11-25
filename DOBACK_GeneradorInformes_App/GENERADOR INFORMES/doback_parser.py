"""
Módulo de parseo y reconstrucción temporal de archivos DOBACK.
Maneja la ingesta de ficheros TXT/CSV con marcas de tiempo por segundo.
"""
import re
from datetime import datetime, timedelta
from typing import Dict, List, Tuple, Optional
import pandas as pd
import numpy as np


# Patrón para reconocer marcas de tiempo puras (HH:MM:SS AM/PM o HH:MM:SS)
TIME_ONLY_PATTERN = re.compile(
    r"^\s*(\d{2}):(\d{2}):(\d{2})(\s*(AM|PM))?\s*$", 
    re.IGNORECASE
)


def parse_session_header(lines: List[str]) -> Dict:
    """
    Extrae información de la cabecera ESTABILIDAD.
    
    Formato esperado:
    ESTABILIDAD;dd/mm/yyyy hh:mm:ss AM/PM;EQUIPO;...
    
    Args:
        lines: Primeras líneas del archivo
        
    Returns:
        Diccionario con 'fecha_inicio' (datetime) y 'equipo' (str)
    """
    for line in lines[:10]:  # Buscar en las primeras 10 líneas
        if line.upper().startswith("ESTABILIDAD;"):
            parts = [p.strip() for p in line.split(";") if p.strip()]
            info = {}
            
            # Extraer fecha/hora de inicio
            if len(parts) > 1:
                dt_txt = parts[1].replace("AM", " AM").replace("PM", " PM")
                # Intentar varios formatos
                for fmt in (
                    "%d/%m/%Y %I:%M:%S %p",    # 26/06/2025 08:31:56 AM
                    "%d/%m/%Y %I:%M:%S%p",     # 26/06/2025 08:31:56AM
                    "%d/%m/%Y %H:%M:%S",       # 26/06/2025 08:31:56
                ):
                    try:
                        info["fecha_inicio"] = datetime.strptime(dt_txt, fmt)
                        break
                    except ValueError:
                        continue
            
            # Extraer equipo
            if len(parts) > 2:
                info["equipo"] = parts[2]
            
            return info
    
    return {}


def parse_timeonly_to_datetime(
    time_txt: str, 
    reference_date: datetime
) -> Optional[datetime]:
    """
    Convierte una marca de tiempo (HH:MM:SS AM/PM) a datetime completo.
    
    Args:
        time_txt: Texto con hora (ej: "08:32:22AM")
        reference_date: Fecha de referencia para construir el datetime
        
    Returns:
        datetime completo o None si no se puede parsear
    """
    match = TIME_ONLY_PATTERN.match(time_txt)
    if not match:
        return None
    
    hh, mm, ss, _, ampm = match.groups()
    hh, mm, ss = int(hh), int(mm), int(ss)
    
    # Manejar formato 12 horas
    if ampm:
        ampm = ampm.upper()
        if ampm == "AM":
            if hh == 12:
                hh = 0
        else:  # PM
            if hh < 12:
                hh += 12
    
    # Construir datetime candidato
    try:
        candidate = reference_date.replace(
            hour=hh, minute=mm, second=ss, microsecond=0
        )
    except ValueError:
        return None
    
    # Si la hora es anterior a la referencia (más de 1 seg), 
    # probablemente cambió el día
    if candidate < reference_date - timedelta(seconds=1):
        candidate = candidate + timedelta(days=1)
    
    return candidate


def _read_doback_without_time_marks(
    data_lines: List[str],
    column_names: List[str],
    session_info: Dict,
    samples_per_second: int = 100
) -> Tuple[pd.DataFrame, Dict]:
    """
    Procesa archivos DOBACK sin marcas de tiempo.
    
    Asume una frecuencia fija (por defecto 100 líneas/segundo) y genera
    los timestamps automáticamente desde la hora de inicio de la cabecera.
    
    Args:
        data_lines: Líneas de datos (sin cabecera)
        column_names: Nombres de las columnas
        session_info: Info de sesión parseada
        samples_per_second: Número de muestras por segundo (default: 100)
        
    Returns:
        Tupla (DataFrame con columnas + 'time', info_sesión)
    """
    rows = []
    timestamps = []
    
    # Obtener fecha/hora de inicio
    fecha_inicio = session_info.get(
        "fecha_inicio",
        datetime(1970, 1, 1, 0, 0, 0)
    )
    
    # Tiempo entre muestras en segundos
    dt_seconds = 1.0 / samples_per_second
    
    sample_count = 0
    
    for line in data_lines:
        # Saltar líneas que parezcan marcas de tiempo (por si acaso)
        if TIME_ONLY_PATTERN.match(line):
            continue
        
        # Parsear fila de datos
        parts = [p.strip() for p in line.split(";") if p.strip() != ""]
        
        # Ajustar longitud
        if len(parts) < len(column_names):
            parts += [""] * (len(column_names) - len(parts))
        elif len(parts) > len(column_names):
            parts = parts[:len(column_names)]
        
        # Calcular timestamp para esta muestra
        timestamp = fecha_inicio + timedelta(seconds=sample_count * dt_seconds)
        
        rows.append(parts)
        timestamps.append(timestamp)
        sample_count += 1
    
    if not rows:
        raise ValueError(
            "No se detectaron filas de datos válidas. "
            "Verifica que el archivo contenga datos numéricos tras la cabecera."
        )
    
    # Crear DataFrame
    df = pd.DataFrame(rows, columns=column_names)
    
    # Convertir a numérico
    for col in df.columns:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    
    # Añadir columna de tiempo
    df["time"] = pd.to_datetime(timestamps)
    
    # Manejar SI
    if "si" not in df.columns and df.shape[1] >= 17:
        df["si"] = pd.to_numeric(df.iloc[:, 15], errors="coerce")
    
    # Normalizar SI: detectar si está en escala 0-100 o 0-1
    if "si" in df.columns:
        si_values = df["si"].dropna()
        
        if len(si_values) > 0:
            si_max = si_values.max()
            
            # Si el máximo es mayor a 1.5, probablemente está en escala 0-100
            if si_max > 1.5:
                # Convertir de 0-100 a 0-1
                df["si"] = df["si"] / 100.0
        
        # Asegurar que SI está en rango [0, 1]
        df["si"] = df["si"].clip(0, 1)
    
    # Ordenar por tiempo
    df = df.sort_values("time").reset_index(drop=True)
    
    # Añadir info de que se usó modo automático
    session_info["modo_temporal"] = f"automático ({samples_per_second} Hz)"
    
    return df, session_info


def read_doback_file(
    file_bytes: bytes,
    samples_per_second: int = 100
) -> Tuple[pd.DataFrame, Dict]:
    """
    Lee un archivo DOBACK y reconstruye el eje temporal.
    
    Proceso:
    1. Parsea la cabecera ESTABILIDAD para obtener fecha/hora inicial
    2. Identifica la línea de nombres de columnas (empieza con 'ax;')
    3. Agrupa las filas de datos por segundo según marcas de tiempo
    4. Si NO hay marcas de tiempo, genera automáticamente con frecuencia configurable
    5. Distribuye uniformemente las muestras dentro de cada segundo
    
    Args:
        file_bytes: Contenido del archivo en bytes
        samples_per_second: Muestras por segundo para archivos sin marcas (default: 100)
        
    Returns:
        Tupla (DataFrame con columnas + 'time', info_sesión)
        
    Raises:
        ValueError: Si no se encuentra la cabecera o no hay datos
    """
    # Decodificar
    text = file_bytes.decode("utf-8", errors="ignore")
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    
    if not lines:
        raise ValueError("Archivo vacío o sin contenido válido.")
    
    # 1. Parsear cabecera
    session_info = parse_session_header(lines)
    
    # 2. Buscar línea de columnas (empieza con 'ax;')
    header_idx = None
    for i, line in enumerate(lines[:100]):
        if line.lower().startswith("ax;"):
            header_idx = i
            break
    
    if header_idx is None:
        raise ValueError(
            "No se encontró la cabecera de variables (debe empezar con 'ax;'). "
            "Verifica el formato del archivo."
        )
    
    # 3. Extraer nombres de columnas
    column_names = [c.strip().lower() for c in lines[header_idx].split(";") if c.strip()]
    
    # 4. Procesar datos línea por línea
    data_lines = lines[header_idx + 1:]
    
    # 4.1 Detectar si hay marcas de tiempo en el archivo
    has_time_marks = any(TIME_ONLY_PATTERN.match(line) for line in data_lines[:100])
    
    # 4.2 Si NO hay marcas de tiempo, usar modo automático
    if not has_time_marks:
        return _read_doback_without_time_marks(
            data_lines, 
            column_names, 
            session_info,
            samples_per_second=samples_per_second
        )
    
    # 4.3 Si SÍ hay marcas de tiempo, procesar modo normal
    rows = []
    timestamps = []
    
    # Buffer temporal para acumular filas de un mismo segundo
    buffer_rows = []
    
    # Referencias temporales
    fecha_inicio = session_info.get(
        "fecha_inicio", 
        datetime(1970, 1, 1, 0, 0, 0)
    )
    last_second_dt = fecha_inicio
    current_second_dt = None
    current_date_ref = fecha_inicio
    
    def flush_second_buffer(second_dt: datetime, buffer: List) -> Tuple[List, List]:
        """
        Distribuye uniformemente las filas del buffer dentro del segundo.
        """
        if not buffer or second_dt is None:
            return [], []
        
        n = len(buffer)
        step_seconds = 1.0 / max(n, 1)
        
        out_rows = []
        out_times = []
        
        for i, row in enumerate(buffer):
            out_rows.append(row)
            out_times.append(second_dt + timedelta(seconds=i * step_seconds))
        
        return out_rows, out_times
    
    # Procesar líneas
    for line in data_lines:
        # ¿Es una marca de tiempo?
        if TIME_ONLY_PATTERN.match(line):
            # Vaciar buffer del segundo anterior
            if buffer_rows and current_second_dt is not None:
                r, t = flush_second_buffer(current_second_dt, buffer_rows)
                rows.extend(r)
                timestamps.extend(t)
                buffer_rows = []
                last_second_dt = current_second_dt
            
            # Parsear nueva marca de tiempo
            ref = last_second_dt if last_second_dt else current_date_ref
            current_second_dt = parse_timeonly_to_datetime(line, ref)
            
            # Detectar cambio de día
            if (last_second_dt and current_second_dt and 
                current_second_dt.date() > last_second_dt.date()):
                current_date_ref = current_second_dt
            
            continue
        
        # Es una fila de datos numéricos
        parts = [p.strip() for p in line.split(";") if p.strip() != ""]
        
        # Ajustar longitud al número de columnas esperadas
        if len(parts) < len(column_names):
            parts += [""] * (len(column_names) - len(parts))
        elif len(parts) > len(column_names):
            parts = parts[:len(column_names)]
        
        buffer_rows.append(parts)
    
    # Vaciar buffer final
    if buffer_rows and current_second_dt is not None:
        r, t = flush_second_buffer(current_second_dt, buffer_rows)
        rows.extend(r)
        timestamps.extend(t)
    
    # Verificar que hay datos
    if not rows:
        raise ValueError(
            "No se detectaron filas de datos tras procesar las marcas de tiempo. "
            "Verifica que el archivo contenga marcas de tiempo (HH:MM:SS) y datos numéricos."
        )
    
    # 5. Crear DataFrame
    df = pd.DataFrame(rows, columns=column_names)
    
    # 6. Convertir columnas a numéricas
    for col in df.columns:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    
    # 7. Añadir columna de tiempo
    df["time"] = pd.to_datetime(timestamps)
    
    # 8. Manejar SI (Índice de Estabilidad)
    # Puede venir como columna 'si' o como columna 16 (1-based, índice 15)
    if "si" not in df.columns and df.shape[1] >= 17:  # 16 columnas + time
        # Extraer por posición (columna 16, 1-based = índice 15)
        df["si"] = pd.to_numeric(df.iloc[:, 15], errors="coerce")
    
    # Normalizar SI: detectar si está en escala 0-100 o 0-1
    if "si" in df.columns:
        si_values = df["si"].dropna()
        
        if len(si_values) > 0:
            si_max = si_values.max()
            
            # Si el máximo es mayor a 1.5, probablemente está en escala 0-100
            if si_max > 1.5:
                # Convertir de 0-100 a 0-1
                df["si"] = df["si"] / 100.0
        
        # Asegurar que SI está en rango [0, 1]
        df["si"] = df["si"].clip(0, 1)
    
    # 9. Ordenar por tiempo
    df = df.sort_values("time").reset_index(drop=True)
    
    return df, session_info


def estimate_sampling_rate(time_index: pd.DatetimeIndex) -> float:
    """
    Estima la frecuencia de muestreo en Hz a partir del índice temporal.
    
    Args:
        time_index: Serie temporal ordenada
        
    Returns:
        Frecuencia estimada en Hz
    """
    if len(time_index) < 2:
        return 0.0
    
    duration_s = (time_index[-1] - time_index[0]).total_seconds()
    
    if duration_s <= 0:
        return 0.0
    
    return len(time_index) / duration_s

