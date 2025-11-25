"""
Módulo de visualización con Plotly.
Gráficas con eje Y común, colores fijos y líneas verticales como shapes.
"""
from typing import Optional, List, Dict, Tuple
import numpy as np
import pandas as pd
import plotly.graph_objects as go


# Paleta de colores fija (consistencia app + informe)
# Nueva paleta según especificación: azul SI, rojo roll, verde roll_rate
COLOR_SI = "#1f77b4"      # Azul (Stability Index)
COLOR_ROLL = "#e74c3c"    # Rojo (Roll angle)
COLOR_ROLL_RATE = "#2ca02c"  # Verde (Roll rate / gy)
COLOR_PITCH = "#ff7f0e"   # Naranja (Pitch - opcional)
COLOR_YAW = "#8e44ad"     # Morado (Yaw - opcional)
COLOR_VLINE = "#2c3e50"   # Línea sólida (mínimo SI)
COLOR_VDOT = "#7f8c8d"    # Línea punteada (±N muestras)


def determine_time_tickformat(df_plot: pd.DataFrame) -> str:
    """
    Determina el formato de ticks del eje X según el span temporal.
    
    Args:
        df_plot: DataFrame con columna 'time'
        
    Returns:
        Cadena de formato Plotly (ej: "%H:%M:%S")
    """
    t_min = pd.to_datetime(df_plot["time"]).min()
    t_max = pd.to_datetime(df_plot["time"]).max()
    span_s = (t_max - t_min).total_seconds()
    
    if span_s <= 3600:  # ≤ 1 hora
        return "%H:%M:%S"
    elif span_s <= 86400:  # ≤ 24 horas
        return "%H:%M"
    else:  # > 24 horas
        return "%d/%m %H:%M"


def annotation_kwargs_for_position(position: str) -> Dict:
    """
    Genera kwargs para anotaciones según posición deseada.
    
    Args:
        position: 'top left', 'top right', etc.
        
    Returns:
        Diccionario con parámetros de posición
    """
    pos = (position or "").lower()
    
    y_pos = 1.02
    y_anchor = "bottom"
    y_shift = 4
    if "bottom" in pos:
        y_pos = -0.08
        y_anchor = "top"
        y_shift = -4
    elif "center" in pos or "middle" in pos:
        y_pos = 0.5
        y_anchor = "middle"
        y_shift = 0
    
    if "center" in pos or "middle" in pos:
        x_anchor = "center"
    elif "right" in pos:
        x_anchor = "right"
    else:
        x_anchor = "left"
    
    return {
        "yref": "paper",
        "y": y_pos,
        "yanchor": y_anchor,
        "xanchor": x_anchor,
        "showarrow": False,
        "bgcolor": "rgba(255,255,255,0.85)",
        "bordercolor": "#2c3e50",
        "font": {"size": 10},
        "pad": {"l": 4, "r": 4, "t": 2, "b": 2},
        "yshift": y_shift,
    }


def create_multi_yaxis_figure(
    df_plot: pd.DataFrame,
    show_si: bool = True,
    show_roll: bool = True,
    show_roll_rate: bool = True,
    title: str = "Análisis de Estabilidad - Ejes Y Múltiples",
    force_time_axis: bool = True,
    vlines: Optional[List[Dict]] = None,
    thresholds: Optional[Dict] = None
) -> go.Figure:
    """
    Crea una figura con 3 ejes Y independientes para mejor visualización.
    
    - Eje Y1 (izquierda): Stability Index (SI) [0-100%]
    - Eje Y2 (derecha): Roll angle (φ) [-30 a 30°]
    - Eje Y3 (derecha superpuesto): Roll rate (ω) [-50 a 50 °/s]
    
    Args:
        df_plot: DataFrame con columnas 'time', 'si', 'roll', 'gy'/'yaw'
        show_si: Mostrar Stability Index
        show_roll: Mostrar Roll angle
        show_roll_rate: Mostrar Roll rate (velocidad angular)
        title: Título de la gráfica
        force_time_axis: Forzar eje X como temporal
        vlines: Lista de líneas verticales para eventos
        thresholds: Dict con umbrales para marcar (ej: {'si': 30, 'roll': 20})
        
    Returns:
        Figura de Plotly con múltiples ejes Y
    """
    fig = go.Figure()
    
    # Convertir tiempo a datetime nativo
    x_time = np.array(pd.to_datetime(df_plot["time"]).dt.to_pydatetime())
    
    # Calcular rangos dinámicos
    roll_range = [-30, 30]
    roll_rate_range = [-50, 50]
    
    # Eje Y1 (izquierda): Stability Index [0-100%]
    if show_si and "si" in df_plot.columns:
        si_pct = (df_plot["si"] * 100.0).clip(0, 100)
        fig.add_trace(go.Scatter(
            x=x_time,
            y=si_pct,
            name="Stability Index [%]",
            mode="lines",
            line=dict(color=COLOR_SI, width=2.5),
            yaxis="y1"
        ))
        
        # Threshold opcional para SI
        if thresholds and 'si' in thresholds:
            fig.add_hline(
                y=thresholds['si'],
                line_dash="dash",
                line_color=COLOR_SI,
                opacity=0.4,
                annotation_text=f"SI threshold: {thresholds['si']}%",
                annotation_position="left"
            )
    
    # Eje Y2 (derecha): Roll angle [rango dinámico]
    # Priorizar roll_corregido si existe
    roll_col = "roll_corregido" if "roll_corregido" in df_plot.columns else "roll"
    if show_roll and roll_col in df_plot.columns:
        roll_data = df_plot[roll_col].dropna()
        if len(roll_data) > 0:
            roll_min = float(roll_data.min())
            roll_max = float(roll_data.max())
            # Añadir margen del 20%
            roll_margin = max(5, (roll_max - roll_min) * 0.2)
            roll_range = [roll_min - roll_margin, roll_max + roll_margin]
            # Asegurar simetría alrededor de 0
            roll_abs_max = max(abs(roll_range[0]), abs(roll_range[1]))
            roll_range = [-roll_abs_max, roll_abs_max]
        
        # Nombre con indicador si es corregido
        roll_name = "Roll angle φ [°] (corregido)" if roll_col == "roll_corregido" else "Roll angle φ [°]"
        
        fig.add_trace(go.Scatter(
            x=x_time,
            y=df_plot[roll_col],
            name=roll_name,
            mode="lines",
            line=dict(color=COLOR_ROLL, width=2.5),
            yaxis="y2"
        ))
        
        # Thresholds opcionales para roll
        if thresholds and 'roll' in thresholds:
            # Línea positiva
            fig.add_hline(
                y=thresholds['roll'],
                line_dash="dash",
                line_color=COLOR_ROLL,
                opacity=0.4,
                annotation_text=f"Roll +{thresholds['roll']}°",
                annotation_position="right",
                yref="y2"
            )
            # Línea negativa
            fig.add_hline(
                y=-thresholds['roll'],
                line_dash="dash",
                line_color=COLOR_ROLL,
                opacity=0.4,
                annotation_text=f"Roll -{thresholds['roll']}°",
                annotation_position="right",
                yref="y2"
            )
    
    # Eje Y3 (derecha overlaid): Roll rate [rango dinámico]
    if show_roll_rate:
        roll_rate_col = "gy" if "gy" in df_plot.columns else ("yaw" if "yaw" in df_plot.columns else None)
        if roll_rate_col:
            roll_rate_data = df_plot[roll_rate_col].dropna()
            if len(roll_rate_data) > 0:
                rr_min = float(roll_rate_data.min())
                rr_max = float(roll_rate_data.max())
                # Añadir margen del 20%
                rr_margin = max(5, (rr_max - rr_min) * 0.2)
                roll_rate_range = [rr_min - rr_margin, rr_max + rr_margin]
                # Asegurar simetría alrededor de 0
                rr_abs_max = max(abs(roll_rate_range[0]), abs(roll_rate_range[1]))
                roll_rate_range = [-rr_abs_max, rr_abs_max]
            
            fig.add_trace(go.Scatter(
                x=x_time,
                y=df_plot[roll_rate_col],
                name="Roll rate ω [°/s]",
                mode="lines",
                line=dict(color=COLOR_ROLL_RATE, width=2, dash="dot"),
                yaxis="y3"
            ))
    
    # Configurar eje X
    tickformat = determine_time_tickformat(df_plot)
    xaxis_cfg = {
        "title": "Tiempo",
        "showgrid": True,
        "domain": [0.0, 0.92]  # Dejar espacio para Y2 y Y3
    }
    
    if force_time_axis:
        xaxis_cfg.update({"type": "date", "tickformat": tickformat})
    
    # Layout con 3 ejes Y
    fig.update_layout(
        title=title,
        xaxis=xaxis_cfg,
        
        # Y1: Stability Index (izquierda)
        yaxis=dict(
            title=dict(
                text="<b>Stability Index [%]</b>",
                font=dict(color=COLOR_SI)
            ),
            tickfont=dict(color=COLOR_SI),
            range=[0, 100],
            side="left",
            showgrid=True,
            zeroline=True
        ),
        
        # Y2: Roll angle (derecha) - rango dinámico
        yaxis2=dict(
            title=dict(
                text="<b>Roll angle φ [°]</b>",
                font=dict(color=COLOR_ROLL)
            ),
            tickfont=dict(color=COLOR_ROLL),
            range=roll_range,
            side="right",
            overlaying="y",
            showgrid=False,
            zeroline=True
        ),
        
        # Y3: Roll rate (derecha, más adentro) - rango dinámico
        yaxis3=dict(
            title=dict(
                text="<b>Roll rate ω [°/s]</b>",
                font=dict(color=COLOR_ROLL_RATE)
            ),
            tickfont=dict(color=COLOR_ROLL_RATE),
            range=roll_rate_range,
            side="right",
            overlaying="y",
            position=0.98,
            showgrid=False,
            zeroline=True
        ),
        
        legend=dict(
            x=0.01,
            y=0.99,
            xanchor="left",
            yanchor="top",
            bgcolor="rgba(255,255,255,0.8)",
            bordercolor="gray",
            borderwidth=1
        ),
        template="plotly_white",
        hovermode="x unified"
    )
    
    # Añadir líneas verticales para eventos
    if vlines:
        for vl in vlines:
            x_dt = pd.to_datetime(vl.get("x")).to_pydatetime()
            
            line_style = {
                "width": vl.get("width", 1.5),
                "dash": vl.get("dash", "dot"),
                "color": vl.get("color", COLOR_VDOT)
            }
            
            fig.add_shape(
                type="line",
                x0=x_dt, x1=x_dt,
                y0=0, y1=1,
                xref="x",
                yref="paper",
                line=line_style
            )
            
            label = vl.get("label")
            if label:
                ann_kwargs = annotation_kwargs_for_position(vl.get("pos", "top left"))
                fig.add_annotation(
                    x=x_dt,
                    text=label,
                    **ann_kwargs
                )
    
    return fig


def create_overlay_figure(
    df_plot: pd.DataFrame,
    show_si: bool = True,
    show_roll: bool = True,
    show_pitch: bool = True,
    show_yaw: bool = True,
    y_range: Tuple[float, float] = (-100, 100),
    title: str = "SI (%), roll (°), pitch (°), yaw (°/s) — eje común",
    force_time_axis: bool = True,
    vlines: Optional[List[Dict]] = None
) -> go.Figure:
    """
    Crea una figura Plotly con todas las series superpuestas en un eje común.
    
    Args:
        df_plot: DataFrame con columnas 'time', 'si', 'roll', 'pitch', 'yaw'/'gz'
        show_si: Mostrar línea de SI
        show_roll: Mostrar línea de roll
        show_pitch: Mostrar línea de pitch
        show_yaw: Mostrar línea de yaw (o gz)
        y_range: Rango del eje Y
        title: Título de la gráfica
        force_time_axis: Forzar eje X como temporal
        vlines: Lista de líneas verticales. Cada elemento es un dict con:
                - 'x': datetime
                - 'dash': 'solid' o 'dot'
                - 'color': color hex
                - 'label': texto de anotación
                - 'pos': posición de label ('top left', 'top right')
                - 'width': grosor de línea
        
    Returns:
        Figura de Plotly
    """
    fig = go.Figure()
    
    # Convertir tiempo a datetime nativo de Python
    x_time = np.array(pd.to_datetime(df_plot["time"]).dt.to_pydatetime())
    
    # Añadir trazas
    if show_si and "si" in df_plot.columns:
        # Convertir SI a porcentaje y limitar a [0, 100]
        si_pct = (df_plot["si"] * 100.0).clip(0, 100)
        fig.add_trace(go.Scatter(
            x=x_time,
            y=si_pct,
            name="Stability [%]",
            mode="lines",
            line=dict(color=COLOR_SI, width=2)
        ))
    
    # Priorizar roll_corregido si existe
    roll_col = "roll_corregido" if "roll_corregido" in df_plot.columns else "roll"
    if show_roll and roll_col in df_plot.columns:
        roll_name = "Sideinclination [°] (corregido)" if roll_col == "roll_corregido" else "Sideinclination [°]"
        fig.add_trace(go.Scatter(
            x=x_time,
            y=df_plot[roll_col],
            name=roll_name,
            mode="lines",
            line=dict(color=COLOR_ROLL, width=2)
        ))
    
    if show_pitch and "pitch" in df_plot.columns:
        fig.add_trace(go.Scatter(
            x=x_time,
            y=df_plot["pitch"],
            name="Frontinclination [°]",
            mode="lines",
            line=dict(color=COLOR_PITCH, width=2)
        ))
    
    if show_yaw:
        # Usar yaw si existe, sino gz
        yaw_col = "yaw" if "yaw" in df_plot.columns else ("gz" if "gz" in df_plot.columns else None)
        if yaw_col:
            fig.add_trace(go.Scatter(
                x=x_time,
                y=df_plot[yaw_col],
                name="Rotation [°/s]",
                mode="lines",
                line=dict(color=COLOR_YAW, width=2)
            ))
    
    # Configurar eje X
    tickformat = determine_time_tickformat(df_plot)
    xaxis_cfg = {"title": "Tiempo", "showgrid": True}
    
    if force_time_axis:
        xaxis_cfg.update({"type": "date", "tickformat": tickformat})
    
    # Layout
    fig.update_layout(
        title=title,
        xaxis=xaxis_cfg,
        yaxis={
            "title": "Valor común (SI %, roll/pitch °, yaw °/s)",
            "range": list(y_range),
            "zeroline": True
        },
        legend={"title": "Series"},
        template="plotly_white",
        hovermode="x unified"
    )
    
    # Asegurar que las líneas se conectan
    fig.update_traces(connectgaps=True, mode="lines")
    
    # Añadir líneas verticales como shapes + annotations
    if vlines:
        for vl in vlines:
            x_dt = pd.to_datetime(vl.get("x")).to_pydatetime()
            
            line_style = {
                "width": vl.get("width", 1.5),
                "dash": vl.get("dash", "dot"),
                "color": vl.get("color", COLOR_VDOT)
            }
            
            # Shape (línea vertical)
            fig.add_shape(
                type="line",
                x0=x_dt, x1=x_dt,
                y0=0, y1=1,
                xref="x",
                yref="paper",
                line=line_style
            )
            
            # Annotation (etiqueta)
            label = vl.get("label")
            if label:
                ann_kwargs = annotation_kwargs_for_position(vl.get("pos", "top left"))
                fig.add_annotation(
                    x=x_dt,
                    text=label,
                    **ann_kwargs
                )
    
    return fig


def export_figure_to_image(
    fig: go.Figure,
    output_path: str,
    width: int = 1200,
    height: int = 550,
    scale: int = 2
) -> bool:
    """
    Exporta una figura de Plotly a imagen PNG.
    
    Requiere kaleido instalado.
    
    Args:
        fig: Figura de Plotly
        output_path: Ruta de salida (debe terminar en .png)
        width: Ancho en píxeles
        height: Alto en píxeles
        scale: Factor de escala (2 = doble resolución)
        
    Returns:
        True si tuvo éxito, False si falló
    """
    try:
        import plotly.io as pio
        pio.write_image(
            fig,
            output_path,
            width=width,
            height=height,
            scale=scale
        )
        return True
    except Exception as e:
        print(f"Error al exportar imagen: {e}")
        return False

