"""
Módulo de generación de comentarios didácticos para eventos.
Produce explicaciones estructuradas para expertos y no expertos.
"""
from typing import Optional
import numpy as np
import pandas as pd
from datetime import timedelta


def clasificar_nivel_riesgo(si_min: float) -> str:
    """
    Clasifica el nivel de riesgo según el SI mínimo.
    
    Args:
        si_min: Valor mínimo de SI (0..1)
        
    Returns:
        'bajo', 'moderado', 'alto' o 'crítico'
    """
    if si_min >= 0.85:
        return "bajo"
    elif si_min >= 0.70:
        return "moderado"
    elif si_min >= 0.40:
        return "alto"
    else:
        return "crítico"


def safe_format(value, decimals: int = 1, default: str = "—") -> str:
    """
    Formatea un valor numérico de forma segura.
    
    Args:
        value: Valor a formatear
        decimals: Número de decimales
        default: Valor por defecto si no se puede formatear
        
    Returns:
        Cadena formateada
    """
    try:
        if value is None or (isinstance(value, float) and np.isnan(value)):
            return default
        return f"{value:.{decimals}f}"
    except Exception:
        return default


def calcular_tiempos_recuperacion(
    ev_df: pd.DataFrame,
    t_min: pd.Timestamp,
    umbrales: list = [0.70, 0.85]
) -> dict:
    """
    Calcula tiempos de recuperación del SI tras el mínimo.
    
    Args:
        ev_df: DataFrame del evento con 'time' y 'si'
        t_min: Timestamp del mínimo
        umbrales: Lista de umbrales de SI
        
    Returns:
        Diccionario {umbral: tiempo_s}
    """
    if "si" not in ev_df.columns or "time" not in ev_df.columns:
        return {}
    
    # Segmento después del mínimo
    seg = ev_df[ev_df["time"] >= t_min][["time", "si"]].dropna()
    
    if seg.empty:
        return {}
    
    resultado = {}
    
    for umbral in umbrales:
        hits = seg[seg["si"] >= umbral]
        if not hits.empty:
            t_hit = pd.to_datetime(hits.iloc[0]["time"])
            dt_s = (t_hit - pd.to_datetime(t_min)).total_seconds()
            resultado[umbral] = float(max(0.0, dt_s))
    
    return resultado


def generar_comentario_evento(
    ev_df: pd.DataFrame,
    categoria: str,
    tipo_vuelco: str,
    causa_probable: str,
    si_min: float,
    t_min: pd.Timestamp,
    metricas: dict
) -> str:
    """
    Genera un comentario completo y didáctico sobre el evento.
    
    Estructura:
    1. Diagnóstico probable (tipo de vuelco + causa)
    2. Explicación sencilla (para no expertos)
    3. Lectura de la gráfica
    4. Interpretación técnica (según categoría)
    5. Nivel de riesgo + métricas
    6. ¿Por qué no se volcó? (análisis de recuperación)
    7. Recomendaciones prácticas
    
    Args:
        ev_df: DataFrame del evento (ventana de contexto)
        categoria: Una de las 4 categorías (Curva, ZIG-ZAG, Recuperación, Combinación)
        tipo_vuelco: Resultado del diagnóstico de tipo de vuelco
        causa_probable: Resultado del diagnóstico clásico
        si_min: Valor mínimo de SI (0..1)
        t_min: Timestamp del mínimo
        metricas: Diccionario con métricas calculadas
        
    Returns:
        Texto formateado en Markdown
    """
    # Extraer métricas
    roll_max_abs = metricas.get("roll_max_abs", 0.0)
    roll_max_signed = metricas.get("roll_max_signed", 0.0)
    ay_max_abs_g = metricas.get("ay_max_abs_g", 0.0)
    roll_rate_max_abs = metricas.get("roll_rate_max_abs", 0.0)
    pitch_max_abs = metricas.get("pitch_max_abs", 0.0)
    az_max = metricas.get("az_max")
    accmag_max = metricas.get("accmag_max")
    
    # Determinar dirección de inclinación
    if roll_max_signed >= 0:
        direccion_roll = "derecha"
    else:
        direccion_roll = "izquierda"
    
    # SI en porcentaje
    si_min_pct = si_min * 100.0
    
    # Calcular SI previo (promedio 3-1 segundos antes del mínimo)
    if "si" in ev_df.columns and "time" in ev_df.columns:
        mask_previo = (
            (ev_df["time"] >= (t_min - pd.Timedelta(seconds=3))) &
            (ev_df["time"] < (t_min - pd.Timedelta(seconds=1)))
        )
        si_previo = ev_df.loc[mask_previo, "si"]
        if len(si_previo) > 0:
            si_pre_pct = float(np.nanmedian(si_previo)) * 100.0
        else:
            si_pre_pct = None
    else:
        si_pre_pct = None
    
    # Tiempos de recuperación
    tiempos_rec = calcular_tiempos_recuperacion(ev_df, t_min, [0.70, 0.85])
    t_rec_70 = tiempos_rec.get(0.70)
    t_rec_85 = tiempos_rec.get(0.85)
    
    # Nivel de riesgo
    nivel_riesgo = clasificar_nivel_riesgo(si_min)
    
    # ========== 1. DIAGNÓSTICO ==========
    seccion_diagnostico = (
        f"**Diagnóstico**: {tipo_vuelco}  \n"
        f"**Causa probable**: {causa_probable}\n\n"
    )
    
    # ========== 2. EXPLICACIÓN SENCILLA ==========
    seccion_explicacion = (
        "**Explicación sencilla**: La línea **azul** es el *Índice de Estabilidad (SI)*: "
        "cuanto más alto, más margen tiene el vehículo para no volcarse. "
        "La línea **roja** (roll) muestra la inclinación lateral de la carrocería, "
        "y la **verde punteada** indica la velocidad angular de balanceo. "
        f"En este evento, el SI **descendió** hasta {safe_format(si_min_pct, 0)}%, "
        f"mientras la carrocería se inclinó hacia la **{direccion_roll}** con un máximo de "
        f"{safe_format(roll_max_abs, 1)}°. La velocidad angular alcanzó aproximadamente "
        f"{safe_format(roll_rate_max_abs, 1)} °/s.\n\n"
    )
    
    # ========== 3. LECTURA DE LA GRÁFICA ==========
    texto_si_previo = ""
    if si_pre_pct is not None:
        texto_si_previo = f"Antes del mínimo, el SI estaba aproximadamente en {safe_format(si_pre_pct, 0)}%. "
    
    seccion_lectura = (
        "**Lectura de la gráfica**: Se observa una **caída del SI** alrededor del instante "
        "marcado con línea sólida, acompañada de un aumento de la inclinación lateral y "
        f"picos en las velocidades angulares. {texto_si_previo}"
        "Tras el mínimo, el SI comienza a recuperarse hacia valores más seguros.\n\n"
    )
    
    # ========== 4. INTERPRETACIÓN TÉCNICA (según categoría de riesgo) ==========
    if "Grave" in categoria or "🔴" in categoria:
        interp_tecnica = (
            f"**Interpretación técnica (🔴 RIESGO GRAVE)**: Situación crítica con SI descendiendo hasta {safe_format(si_min_pct,0)}%. "
            f"La carrocería alcanzó una inclinación lateral de {safe_format(roll_max_abs,1)}° hacia la {direccion_roll}, "
            f"con velocidades angulares de hasta {safe_format(roll_rate_max_abs,1)} °/s. "
            "Este nivel de estabilidad indica que el vehículo estaba muy cerca del límite de vuelco. "
            "La combinación de baja estabilidad con inclinación significativa representa el escenario más peligroso. "
            "Se requiere acción correctiva inmediata (reducción de velocidad, enderezamiento de trayectoria).\n\n"
        )
    elif "Moderado" in categoria or "🟡" in categoria:
        interp_tecnica = (
            f"**Interpretación técnica (🟡 RIESGO MODERADO)**: Evento significativo con SI en rango {safe_format(si_min_pct,0)}%. "
            f"La inclinación lateral alcanzó {safe_format(roll_max_abs,1)}° hacia la {direccion_roll}, "
            f"con picos de velocidad angular de {safe_format(roll_rate_max_abs,1)} °/s. "
            "Aunque el vehículo mantuvo margen de seguridad, el evento requiere atención. "
            "La estabilidad se vio comprometida por la combinación de maniobra (curva/corrección) y posibles irregularidades del terreno. "
            "Se recomienda anticipar estas situaciones y moderar la velocidad en zonas críticas.\n\n"
        )
    elif "Leve" in categoria or "🟢" in categoria:
        interp_tecnica = (
            f"**Interpretación técnica (🟢 RIESGO LEVE)**: Evento transitorio con SI descendiendo a {safe_format(si_min_pct,0)}%. "
            f"La inclinación lateral fue moderada ({safe_format(roll_max_abs,1)}° hacia la {direccion_roll}), "
            f"y las velocidades angulares controladas ({safe_format(roll_rate_max_abs,1)} °/s). "
            "El sistema mostró comportamiento estable con recuperación natural. "
            "Representa una situación normal de conducción con maniobras típicas (curvas suaves, correcciones menores). "
            "No requiere acción correctiva, pero sirve como referencia de los límites operacionales seguros.\n\n"
        )
    else:
        interp_tecnica = (
            f"**Interpretación técnica**: Caída del SI hasta {safe_format(si_min_pct,0)}% "
            f"con inclinación lateral de {safe_format(roll_max_abs,1)}° y dinamismo moderado. "
            "El patrón es compatible con maniobra exigente y/o irregularidad de la calzada.\n\n"
        )
    
    # ========== 5. NIVEL DE RIESGO + MÉTRICAS ==========
    seccion_riesgo = (
        f"**Nivel de riesgo estimado**: **{nivel_riesgo.upper()}** (SI mínimo ≈ {safe_format(si_min_pct, 0)}%)  \n"
        f"**Métricas clave**:  \n"
        f"- Inclinación lateral máx: {safe_format(roll_max_abs, 1)}°  \n"
        f"- Aceleración lateral máx: {safe_format(ay_max_abs_g, 2)}g  \n"
        f"- Velocidad angular máx (yaw): {safe_format(roll_rate_max_abs, 1)} °/s  \n"
        f"- Cabeceo máx: {safe_format(pitch_max_abs, 1)}°  \n"
    )
    
    if az_max is not None:
        seccion_riesgo += f"- Aceleración vertical máx: {safe_format(az_max, 0)} mg  \n"
    
    if accmag_max is not None:
        seccion_riesgo += f"- Magnitud de aceleración máx: {safe_format(accmag_max, 0)} mg  \n"
    
    seccion_riesgo += "\n"
    
    # ========== 6. ¿POR QUÉ NO SE VOLCÓ? ==========
    motivos = []
    
    if t_rec_70 is not None:
        motivos.append(f"el SI se recuperó a ≥70% en ~{safe_format(t_rec_70, 1)} s")
    
    if t_rec_85 is not None:
        motivos.append(f"alcanzó ≥85% en ~{safe_format(t_rec_85, 1)} s")
    
    if not motivos:
        motivos.append("se observa tendencia clara de recuperación del SI tras el mínimo")
    
    motivos.append("la inclinación lateral disminuye después del pico de apoyo")
    motivos.append("probable reducción de velocidad y suavizado del volante tras el mínimo")
    motivos.append("adherencia suficiente del firme y reparto de cargas dentro del límite del vehículo")
    
    seccion_no_vuelco = (
        "**¿Por qué no se volcó el vehículo?**: " +
        "; ".join(motivos) + ".\n\n"
    )
    
    # ========== 7. RECOMENDACIONES ==========
    seccion_recomendaciones = (
        "**Recomendaciones**: Reducir velocidad **antes** de la curva, trazar con **volante progresivo** "
        "evitando correcciones bruscas, mantener neumáticos en buen estado y prever baches o juntas "
        "que puedan coincidir con el máximo apoyo lateral.\n"
    )
    
    # ========== ENSAMBLAR ==========
    comentario_completo = (
        seccion_diagnostico +
        seccion_explicacion +
        seccion_lectura +
        interp_tecnica +
        seccion_riesgo +
        seccion_no_vuelco +
        seccion_recomendaciones
    )
    
    return comentario_completo

