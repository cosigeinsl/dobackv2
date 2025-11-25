# app.py — DOBACK multi-día v4.5.1
# Cambios clave:
# - Comentarios extensos y didácticos (incluye “¿por qué no se volcó?”)
# - Fix: líneas verticales mediante shapes + annotations (no add_vline con Timestamp)
# - Mantiene: multi-archivo, diagnóstico SI<thr> ±N, colores fijos, eje X temporal correcto,
#             selección máx. 4 eventos/día, informe DOCX con imágenes en color.

import io, os, re
from datetime import datetime, timedelta
from io import BytesIO
from typing import List, Dict, Optional, Union

import numpy as np
import pandas as pd
import streamlit as st
import plotly.graph_objects as go
from docx import Document
from docx.shared import Inches

# (opcional) PDF con Matplotlib (no necesario aquí)
try:
    import matplotlib.pyplot as plt
    from matplotlib.backends.backend_pdf import PdfPages
    HAS_MPL = True
except Exception:
    HAS_MPL = False

st.set_page_config(page_title="DOBACK – Informe multi-día (v4.5.1)", layout="wide")

# ============================
# Sidebar
# ============================
st.sidebar.title("⚙️ Configuración")
files = st.sidebar.file_uploader("Sube 1–5 archivos DOBACK (.txt o .csv)", type=["txt", "csv"], accept_multiple_files=True)

st.sidebar.subheader("🛠️ Procesado (vista)")
target_hz = st.sidebar.select_slider("Resampleo uniforme (Hz)", options=[None, 1, 2, 5, 10, 20, 50], value=10)
smooth_opt = st.sidebar.selectbox("Suavizado", ["Ninguno", "Media móvil", "Mediana", "Savitzky-Golay", "EMA"], index=1)
win_s = st.sidebar.slider("Ventana de suavizado (s)", 0.1, 5.0, 1.0, 0.1)
clip_outliers = st.sidebar.checkbox("Recortar outliers (1%–99%)", value=True)
max_points = st.sidebar.slider("Puntos máximos a dibujar", 1000, 20000, 6000, 500)

st.sidebar.subheader("🔎 Detección de eventos")
si_thr = st.sidebar.slider("Umbral SI (0..1)", 0.0, 1.0, 0.30, 0.01)
min_dur = st.sidebar.slider("Duración mínima de evento (s)", 0.00, 5.0, 0.10, 0.05)
context_s = st.sidebar.slider("Contexto para gráficos del informe (±s)", 5, 40, 20, 1)
diag_window = st.sidebar.slider("Ventana de diagnóstico (±muestras)", 1, 20, 5, 1)
mark_event_lines = st.sidebar.checkbox("Marcar mínimo y ±N en gráficas de eventos", True)

_smooth_map = {"Ninguno":"none", "Media móvil":"mean", "Mediana":"median", "Savitzky-Golay":"savgol", "EMA":"ema"}

# ============================
# Paleta fija (app + informe)
# ============================
COLOR_SI    = "#f39c12"  # naranja
COLOR_ROLL  = "#1f77b4"  # azul
COLOR_PITCH = "#e74c3c"  # rojo
COLOR_YAW   = "#8e44ad"  # morado
COLOR_VLINE = "#2c3e50"  # vertical sólida (t_min)
COLOR_VDOT  = "#7f8c8d"  # vertical punteada (±N muestras)

# ============================
# Parseo DOBACK: reconstrucción del tiempo por marcas de segundo
# ============================
TIME_ONLY = re.compile(r"^\s*(\d{2}):(\d{2}):(\d{2})(\s*(AM|PM))?\s*$", re.I)

def parse_session_header(lines):
    for l in lines[:5]:
        if l.upper().startswith("ESTABILIDAD;"):
            parts = [p for p in l.split(";") if p != ""]
            info = {}
            if len(parts) > 1:
                dt_txt = parts[1].strip().replace("AM"," AM").replace("PM"," PM")
                for fmt in ("%d/%m/%Y %I:%M:%S %p", "%d/%m/%Y %I:%M:%S%p", "%d/%m/%Y %H:%M:%S"):
                    try:
                        info["fecha_inicio"] = datetime.strptime(dt_txt, fmt)
                        break
                    except Exception:
                        continue
            if len(parts) > 2:
                info["equipo"] = parts[2].strip()
            return info
    return {}

def parse_timeonly_to_dt(t_txt, ref_date):
    m = TIME_ONLY.match(t_txt)
    if not m: return None
    hh, mm, ss, _, ampm = m.groups()
    hh, mm, ss = int(hh), int(mm), int(ss)
    if ampm:
        ampm = ampm.upper()
        if ampm == "AM":
            if hh == 12: hh = 0
        else:
            if hh < 12: hh += 12
    candidate = ref_date.replace(hour=hh, minute=mm, second=ss, microsecond=0)
    if candidate < ref_date - timedelta(seconds=1):
        candidate = candidate + timedelta(days=1)
    return candidate

def read_doback_with_timegrid(uploaded_bytes):
    text = uploaded_bytes.decode("utf-8", errors="ignore")
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if not lines: raise ValueError("Archivo vacío.")
    session = parse_session_header(lines)

    header_idx = None
    for i, l in enumerate(lines[:100]):
        if l.lower().startswith("ax;"):
            header_idx = i; break
    if header_idx is None:
        raise ValueError("No se encontró la cabecera de variables 'ax; ...'.")

    columns = [c.strip() for c in lines[header_idx].split(";") if c.strip()]
    data_lines = lines[header_idx+1:]

    rows, times = [], []
    buffer_rows = []
    last_second_dt = session.get("fecha_inicio", datetime(1970,1,1))
    current_second_dt = None
    current_date_ref = last_second_dt

    def flush_second(second_dt, buff):
        if not buff or second_dt is None: return [], []
        n = len(buff); step = 1.0/max(n,1)
        out_rows, out_times = [], []
        for i, row in enumerate(buff):
            out_rows.append(row); out_times.append(second_dt + timedelta(seconds=i*step))
        return out_rows, out_times

    for l in data_lines:
        if TIME_ONLY.match(l):
            if buffer_rows and current_second_dt is not None:
                r, t = flush_second(current_second_dt, buffer_rows)
                rows.extend(r); times.extend(t)
                buffer_rows = []; last_second_dt = current_second_dt
            ref = last_second_dt if last_second_dt else current_date_ref
            current_second_dt = parse_timeonly_to_dt(l, ref)
            if last_second_dt and current_second_dt.date() > last_second_dt.date():
                current_date_ref = current_second_dt
            continue
        parts = [p for p in l.split(";") if p != ""]
        if len(parts) < len(columns): parts += [""]*(len(columns)-len(parts))
        elif len(parts) > len(columns): parts = parts[:len(columns)]
        buffer_rows.append(parts)

    if buffer_rows and current_second_dt is not None:
        r, t = flush_second(current_second_dt, buffer_rows)
        rows.extend(r); times.extend(t)

    if not rows: raise ValueError("No se detectaron filas de datos tras procesar las marcas de tiempo.")

    df = pd.DataFrame(rows, columns=columns)
    df.columns = [c.strip().lower() for c in df.columns]
    for c in df.columns: df[c] = pd.to_numeric(df[c], errors="coerce")
    df["time"] = pd.to_datetime(times)

    # SI por nombre o por posición (16ª columna 1-based => índice 15)
    if "si" not in df.columns and df.shape[1] >= 16:
        df["si"] = pd.to_numeric(df.iloc[:, 15], errors="coerce")
    if "si" in df.columns:
        df["si"] = df["si"].clip(0, 1)

    return df, session

# ============================
# Procesado (resampleo, suavizado, outliers, decimación)
# ============================
def _estimate_hz_from_index(t_index: pd.DatetimeIndex) -> float:
    if len(t_index) < 2: return 0.0
    dt = (t_index[-1] - t_index[0]).total_seconds()
    return 0.0 if dt <= 0 else len(t_index)/dt

def build_plot_df(df: pd.DataFrame, cols: list, target_hz: float|None,
                  smooth: str="none", win_s: float=1.0,
                  clip_q: tuple[float,float]|None=(0.01,0.99), max_points:int=5000) -> pd.DataFrame:
    assert "time" in df.columns
    cols = [c for c in cols if c in df.columns]
    s = df[["time"]+cols].dropna(subset=["time"]).sort_values("time").copy()
    s = s.set_index("time")

    if clip_q:
        ql, qh = clip_q
        for c in cols:
            lo, hi = s[c].quantile(ql), s[c].quantile(qh)
            s[c] = s[c].clip(lower=lo, upper=hi)

    if target_hz and target_hz>0:
        dt_ms = max(1, int(round(1000/target_hz)))
        grid = pd.date_range(s.index.min(), s.index.max(), freq=f"{dt_ms}ms")
        s = s.reindex(grid).interpolate(method="time").ffill().bfill()
        s.index.name="time"

    base_hz = target_hz if (target_hz and target_hz>0) else _estimate_hz_from_index(s.index)
    N = max(3, int(round(max(0.05,win_s) * max(1.0, base_hz))))
    if smooth=="mean":
        s[cols] = s[cols].rolling(N, center=True, min_periods=1).mean()
    elif smooth=="median":
        s[cols] = s[cols].rolling(N, center=True, min_periods=1).median()
    elif smooth=="savgol":
        try:
            from scipy.signal import savgol_filter
            if N%2==0: N+=1
            for c in cols:
                s[c] = savgol_filter(s[c].astype(float).values, window_length=N, polyorder=2, mode="interp")
        except Exception:
            s[cols] = s[cols].rolling(N, center=True, min_periods=1).mean()
    elif smooth=="ema":
        alpha = min(0.99, max(0.01, 2/(N+1)))
        s[cols] = s[cols].ewm(alpha=alpha, adjust=False).mean()

    if len(s) > max_points:
        idx = np.linspace(0, len(s)-1, max_points).astype(int)
        s = s.iloc[idx]

    return s.reset_index().rename(columns={"index":"time"})

# ============================
# Gráfica: eje común y colores fijos (con shapes/annotations para vlines)
# ============================
def _pick_time_tickformat(df_plot: pd.DataFrame) -> str:
    tmin = pd.to_datetime(df_plot["time"]).min()
    tmax = pd.to_datetime(df_plot["time"]).max()
    span = (tmax - tmin).total_seconds()
    if span <= 3600:
        return "%H:%M:%S"
    elif span <= 86400:
        return "%H:%M"
    else:
        return "%d/%m %H:%M"

def _annotation_position_to_kwargs(pos: str):
    pos = (pos or "").lower()
    yref = "paper"; y = 1.02; yanchor = "bottom"
    xanchor = "right" if "right" in pos else "left"
    return dict(yref=yref, y=y, yanchor=yanchor, xanchor=xanchor, showarrow=False)

def make_single_axis_overlay_figure(
    df_plot,
    show_si=True, show_roll=True, show_pitch=True, show_yaw=True,
    y_range=(-100, 100),
    title="SI (%), roll (°), pitch (°), yaw (°/s) — eje común",
    force_time_axis=True,
    vlines: Optional[List[Dict]] = None  # cada item: {"x": dt, "dash": "dot|solid", "color": "#", "label": "...", "pos": "...", "width": 2}
):
    fig = go.Figure()
    x_time = pd.to_datetime(df_plot["time"]).dt.to_pydatetime()

    if show_si and "si" in df_plot.columns:
        si_pct = (df_plot["si"] * 100.0).clip(0, 100)
        fig.add_trace(go.Scatter(x=x_time, y=si_pct, name="Stability [%]", mode="lines",
                                 line=dict(color=COLOR_SI, width=2)))
    if show_roll and "roll" in df_plot.columns:
        fig.add_trace(go.Scatter(x=x_time, y=df_plot["roll"], name="Sideinclination [°]", mode="lines",
                                 line=dict(color=COLOR_ROLL, width=2)))
    if show_pitch and "pitch" in df_plot.columns:
        fig.add_trace(go.Scatter(x=x_time, y=df_plot["pitch"], name="Frontinclination [°]", mode="lines",
                                 line=dict(color=COLOR_PITCH, width=2)))
    if show_yaw and ("yaw" in df_plot.columns or "gz" in df_plot.columns):
        ycol = "yaw" if "yaw" in df_plot.columns else "gz"
        fig.add_trace(go.Scatter(x=x_time, y=df_plot[ycol], name="Rotation [°/s]", mode="lines",
                                 line=dict(color=COLOR_YAW, width=2)))

    tickformat = _pick_time_tickformat(df_plot)
    xaxis_cfg = dict(title="Tiempo", showgrid=True)
    if force_time_axis:
        xaxis_cfg.update(type="date", tickformat=tickformat)

    fig.update_layout(
        title=title,
        xaxis=xaxis_cfg,
        yaxis=dict(title="Valor común (SI %, roll/pitch °, yaw °/s)", range=list(y_range), zeroline=True),
        legend=dict(title="Series"),
        template="plotly_white"
    )
    fig.update_traces(connectgaps=True, mode="lines")

    # --- Vlines como shapes + annotations (evita error con pandas.Timestamp) ---
    if vlines:
        for vl in vlines:
            x_dt = pd.to_datetime(vl.get("x")).to_pydatetime()
            line_kw = dict(width=vl.get("width", 1.5),
                           dash=vl.get("dash", "dot"),
                           color=vl.get("color", COLOR_VDOT))
            fig.add_shape(
                type="line",
                x0=x_dt, x1=x_dt,
                y0=0, y1=1,
                xref="x", yref="paper",
                line=line_kw
            )
            label = vl.get("label")
            if label:
                ann_kw = _annotation_position_to_kwargs(vl.get("pos", "top left"))
                fig.add_annotation(x=x_dt, text=label, **ann_kw)

    return fig

# ============================
# Detección / Clasificación y helpers
# ============================
def contiguous_regions(mask):
    regs, i = [], 0
    while i < len(mask):
        if mask[i]:
            j = i
            while j < len(mask) and mask[j]:
                j += 1
            regs.append((i, j)); i = j
        else:
            i += 1
    return regs

def classify_event(ev_df: pd.DataFrame) -> tuple[str, str]:
    si = ev_df.get("si")
    roll = ev_df.get("roll")
    abs_roll_max = float(np.nanmax(np.abs(roll))) if roll is not None else np.nan
    abs_roll_pp  = float(np.nanmax(roll) - np.nanmin(roll)) if roll is not None else np.nan
    sign_changes_roll = int(np.nansum(np.abs(np.diff(np.sign(roll.fillna(method="ffill").fillna(0))))) if roll is not None else 0)

    si_series = si.fillna(method="ffill").fillna(1.0) if si is not None else pd.Series([1.0]*len(ev_df), index=ev_df.index)
    mid = si_series.index[len(si_series)//2]
    si_start = float(np.nanmean(si_series.loc[:mid])) if len(si_series.loc[:mid])>0 else float(si_series.iloc[0])
    si_end   = float(np.nanmean(si_series.loc[mid:])) if len(si_series.loc[mid:])>0 else float(si_series.iloc[-1])
    roll_series = roll.fillna(method="ffill").fillna(0) if roll is not None else pd.Series([0]*len(ev_df), index=ev_df.index)
    roll_start = float(np.nanmean(np.abs(roll_series.loc[:mid]))) if len(roll_series.loc[:mid])>0 else float(abs(roll_series.iloc[0]))
    roll_end   = float(np.nanmean(np.abs(roll_series.loc[mid:]))) if len(roll_series.loc[mid:])>0 else float(abs(roll_series.iloc[-1]))
    is_recovery = (si_end - si_start >= 0.20) and (roll_start - roll_end > 2.0)

    if is_recovery:
        return ("Recuperación de estabilidad", "Mejora clara del SI y descenso del ángulo tras el mínimo.")
    if (sign_changes_roll >= 4) and (abs_roll_pp >= 10.0):
        return ("ZIG-ZAG", "Oscilaciones laterales con varias inversiones de apoyo.")
    if (abs_roll_max >= 20.0) and (sign_changes_roll <= 2):
        return ("Curva a alta velocidad (alto esfuerzo lateral)", "Apoyo lateral sostenido con elevada inclinación.")
    if (8.0 <= (abs_roll_max if not np.isnan(abs_roll_max) else 0) < 20.0):
        return ("Combinación de maniobra y bache / curva suave", "Apoyo moderado y/o picos compatibles con bache o corrección suave.")
    return ("Combinación de maniobra y bache / curva suave", "Patrón no concluyente.")

# ============================
# Ayudas para comentarios y métricas
# ============================
def _safe(x, nd=1, default="—"):
    try:
        if x is None or np.isnan(x): return default
        return f"{x:.{nd}f}"
    except Exception:
        return default

def _risk_label(si_min: float) -> str:
    # si_min en [0..1]
    if si_min >= 0.85: return "bajo"
    if si_min >= 0.70: return "moderado"
    if si_min >= 0.40: return "alto"
    return "crítico"

def _recovery_times(ev_df: pd.DataFrame, t_min: pd.Timestamp, thr_list=(0.70, 0.85)):
    """Devuelve dict con tiempos (s) hasta que SI supera cada umbral después de t_min."""
    out = {}
    if "si" not in ev_df.columns or "time" not in ev_df.columns:
        return out
    seg = ev_df[ev_df["time"] >= t_min][["time","si"]].dropna().copy()
    if seg.empty: return out
    for thr in thr_list:
        hit = seg[seg["si"] >= thr]
        if not hit.empty:
            dt = (pd.to_datetime(hit.iloc[0]["time"]) - pd.to_datetime(t_min)).total_seconds()
            out[thr] = float(max(0.0, dt))
    return out

# ============================
# Comentario extendido (divulgativo + técnico + por qué no volcó)
# ============================
def build_event_comment(ev_df: pd.DataFrame, categoria: str, si_min: float, t_min: pd.Timestamp, causa_probable: Optional[str]=None) -> str:
    # Series
    roll = ev_df.get("roll", pd.Series(dtype=float))
    pitch = ev_df.get("pitch", pd.Series(dtype=float))
    yaw   = ev_df.get("yaw", ev_df.get("gz", pd.Series(dtype=float)))
    si    = ev_df.get("si", pd.Series(dtype=float))
    az    = ev_df.get("az", pd.Series(dtype=float))
    accmag= ev_df.get("accmag", pd.Series(dtype=float))

    # Métricas clave
    si_min_pct = float(np.nanmin(si)*100.0) if len(si) else float(si_min*100.0)
    si_pre_mask = (ev_df["time"] >= (t_min - pd.Timedelta(seconds=3))) & (ev_df["time"] < (t_min - pd.Timedelta(seconds=1)))
    si_pre = np.nanmedian(si[si_pre_mask]) if len(si) and si_pre_mask.any() else np.nan
    si_pre_pct = si_pre * 100.0 if not np.isnan(si_pre) else np.nan

    roll_abs_max = float(np.nanmax(np.abs(roll))) if len(roll) else np.nan
    try:
        center_mask = (ev_df["time"] >= (t_min - pd.Timedelta(seconds=1))) & (ev_df["time"] <= (t_min + pd.Timedelta(seconds=1)))
        roll_center_mean = float(np.nanmean(roll[center_mask])) if center_mask.any() else float(np.nanmean(roll))
        roll_sign = "derecha" if roll_center_mean >= 0 else "izquierda"
    except Exception:
        roll_sign = "derecha"

    yaw_peak = float(np.nanmax(np.abs(yaw))) if len(yaw) else np.nan
    pitch_peak = float(np.nanmax(np.abs(pitch))) if len(pitch) else np.nan
    az_peak = float(np.nanmax(az)) if len(az) else np.nan
    accmag_peak = float(np.nanmax(accmag)) if len(accmag) else np.nan

    r = roll.fillna(method="ffill").fillna(0).values if len(roll) else np.array([])
    sign_changes = int(np.sum(np.abs(np.diff(np.sign(r))))) if r.size else 0

    rec = _recovery_times(ev_df, t_min, thr_list=(0.70, 0.85))
    t_rec70 = rec.get(0.70, None)
    t_rec85 = rec.get(0.85, None)

    riesgo = _risk_label(si_min)

    diag_txt = f"Diagnóstico probable: **{causa_probable}**.\n\n" if causa_probable else ""

    # 1) Explicación sencilla
    no_experto = (
        "Explicación sencilla: la línea **naranja** es el *Índice de Estabilidad (SI)*: cuanto más alto, más margen para que el vehículo no vuelque. "
        "Las líneas **azul** y **roja** muestran la inclinación de la carrocería (*roll* y *pitch*), y la **morada** indica la rapidez con la que el coche gira (*yaw*). "
        "En este evento el SI **descendió** hasta "
        f"{_safe(si_min_pct,0)}%, mientras la carrocería se inclinó hacia la **{roll_sign}** con un máximo de "
        f"{_safe(roll_abs_max,1)}°. La rapidez de giro alcanzó aproximadamente {_safe(yaw_peak,1)} °/s. "
        "Este patrón sugiere una situación con poco margen de estabilidad."
    )

    # 2) Lectura de la gráfica
    lectura = (
        "Lectura de la gráfica: se observa una **caída del SI** alrededor del instante marcado (línea sólida), "
        f"acompañada de un aumento de la inclinación lateral y picos en yaw/az. "
        f"Antes del mínimo, el SI estaba aproximadamente en {_safe(si_pre_pct,0)}%. "
        "Tras el mínimo, el SI comienza a recuperarse y vuelve a valores seguros."
    )

    # 3) Interpretación técnica (según categoría)
    if categoria.startswith("Curva a alta velocidad"):
        interp = (
            "Interpretación técnica: el vehículo entra en **curva rápida** con apoyo sostenido hacia la "
            f"{roll_sign} (roll máx ≈ {_safe(roll_abs_max,1)}°). Esto provoca transferencia lateral de carga a las ruedas exteriores. "
            "Si se mantiene el apoyo o aparece un bache, el margen de estabilidad baja (SI), aumentando el riesgo de vuelco. "
            "Los picos de yaw confirman la rapidez del giro y la exigencia de la trayectoria."
        )
    elif categoria.startswith("Combinación de maniobra"):
        interp = (
            "Interpretación técnica: **maniobra + pequeñas irregularidades**. La inclinación es moderada "
            f"(roll máx ±{_safe(roll_abs_max,1)}°), con picos puntuales (|yaw| ≈ {_safe(yaw_peak,1)} °/s, az ≈ {_safe(az_peak,0)} mg), "
            "compatibles con una corrección de volante y/o un bache en curva suave. El SI cae por el esfuerzo combinado."
        )
    elif categoria == "ZIG-ZAG":
        interp = (
            "Interpretación técnica: **zig-zag** con múltiples cambios de apoyo "
            f"({sign_changes} inversiones). Estas transiciones rápidas cargan alternativamente ambos lados del vehículo, "
            "reduciendo sucesivamente el SI hasta el mínimo observado."
        )
    elif categoria == "Recuperación de estabilidad":
        interp = (
            "Interpretación técnica: tras el mínimo de SI, se observa **recuperación** clara. "
            "El ángulo lateral disminuye y el SI sube de forma sostenida, señal de que el conductor redujo el esfuerzo lateral (menos giro/velocidad)."
        )
    else:
        interp = (
            "Interpretación técnica: caída del SI con apoyo lateral apreciable y dinamismo moderado. "
            "El patrón es compatible con maniobra exigente y/o irregularidad de la calzada."
        )

    # 4) Nivel de riesgo + métricas
    riesgo_txt = (
        f"Nivel de riesgo estimado: **{riesgo.upper()}** (SI mínimo ≈ {_safe(si_min_pct,0)}%). "
        f"Inclinación lateral máx ≈ {_safe(roll_abs_max,1)}°, |yaw| máx ≈ {_safe(yaw_peak,1)} °/s, "
        f"|pitch| máx ≈ {_safe(pitch_peak,1)}°. "
        f"Picos de aceleración: az ≈ {_safe(az_peak,0)} mg, accmag ≈ {_safe(accmag_peak,0)} mg."
    )

    # 5) ¿Por qué no se volcó?
    porque_no = "¿Por qué no se volcó el vehículo?: "
    motivos = []
    if t_rec70 is not None:
        motivos.append(f"**el SI se recuperó ≥70% en ~{_safe(t_rec70,1)} s**")
    if t_rec85 is not None:
        motivos.append(f"y alcanzó **≥85% en ~{_safe(t_rec85,1)} s**")
    if not motivos:
        motivos.append("se observa **tendencia clara de recuperación del SI** tras el mínimo")
    motivos.append("la **inclinación lateral disminuye** después del pico de apoyo")
    motivos.append("probable **reducción de velocidad** y **suavizado del volante** tras el mínimo")
    motivos.append("**adherencia suficiente** del firme y reparto de cargas dentro del límite del vehículo")
    porque_no += ", ".join(motivos) + "."

    # 6) Recomendaciones prácticas
    recom = (
        "Recomendaciones: reducir velocidad **antes** de la curva, trazar con **volante progresivo** evitando correcciones bruscas, "
        "mantener neumáticos en buen estado y prever baches o juntas que puedan coincidir con el máximo apoyo."
    )

    texto = (
        (diag_txt if diag_txt else "") +
        no_experto + "\n\n" +
        lectura + "\n\n" +
        interp + "\n\n" +
        riesgo_txt + "\n\n" +
        porque_no + "\n\n" +
        recom
    )
    return texto

# ============================
# Diagnóstico (umbral SI ±N muestras)
# ============================
def diagnosticar_evento(
    si_series: Union[pd.Series, np.ndarray, list],
    data_series: pd.DataFrame,
    ventana: int = 5,
    umbral: float = 0.30
) -> List[Dict]:
    """
    Detecta eventos donde si < umbral y, por cada región, toma el mínimo de SI.
    Analiza ±`ventana` muestras alrededor del mínimo y aplica reglas de diagnóstico.

    Reglas (prioridad):
      if abs(roll) > 15       -> "Inclinación lateral excesiva"
      elif abs(gy) > 45       -> "Maniobra lateral brusca"
      elif az > 1300          -> "Impacto o bache"
      elif abs(pitch) > 12    -> "Pendiente o cabeceo brusco"
      elif accmag > 1300      -> "Carga dinámica elevada"
      else                    -> "No determinada"
    """
    si = pd.Series(si_series, dtype="float64").reset_index(drop=True)
    data = pd.DataFrame(data_series).reset_index(drop=True)
    if len(si) != len(data):
        raise ValueError("si_series y data_series deben tener la misma longitud.")

    for col in ["roll","gy","pitch","az","accmag"]:
        if col not in data.columns: data[col] = np.nan

    time_col = "time" if "time" in data.columns else None

    n = len(si)
    mask = si < float(umbral)
    eventos: List[Dict] = []
    i = 0
    while i < n:
        if bool(mask.iloc[i]):
            j = i
            while j < n and bool(mask.iloc[j]):
                j += 1
            seg = si.iloc[i:j]
            idx_min = int(seg.idxmin())  # índice GLOBAL del mínimo de SI
            lo = max(0, idx_min - int(ventana))
            hi = min(n, idx_min + int(ventana) + 1)
            win = data.iloc[lo:hi]

            def _peak_signed(series: str) -> Optional[float]:
                arr = pd.to_numeric(win.get(series, np.nan), errors="coerce").values
                if arr.size == 0 or np.all(np.isnan(arr)): return None
                k = int(np.nanargmax(np.abs(arr)))
                return float(arr[k])

            roll_peak = _peak_signed("roll")
            gy_peak   = _peak_signed("gy")
            az_max    = float(np.nanmax(pd.to_numeric(win.get("az", np.nan), errors="coerce").values)) if "az" in win.columns else None
            accmag_max= float(np.nanmax(pd.to_numeric(win.get("accmag", np.nan), errors="coerce").values)) if "accmag" in win.columns else None
            pitch_at_min = float(data.loc[idx_min, "pitch"]) if "pitch" in data.columns and pd.notna(data.loc[idx_min, "pitch"]) else None

            def _abs(x): return abs(x) if (x is not None and not np.isnan(x)) else -np.inf
            if _abs(roll_peak) > 15:
                causa = "Inclinación lateral excesiva"
            elif _abs(gy_peak) > 45:
                causa = "Maniobra lateral brusca"
            elif (az_max is not None and not np.isnan(az_max) and az_max > 1300):
                causa = "Impacto o bache"
            elif _abs(pitch_at_min) > 12:
                causa = "Pendiente o cabeceo brusco"
            elif (accmag_max is not None and not np.isnan(accmag_max) and accmag_max > 1300):
                causa = "Carga dinámica elevada"
            else:
                causa = "No determinada"

            ev = {
                "instante": idx_min,
                "si": float(si.iloc[idx_min]),
                "causa_probable": causa,
                "roll_max": None if roll_peak is None else float(roll_peak),
                "gy_max": None if gy_peak is None else float(gy_peak),
                "pitch": None if pitch_at_min is None else float(pitch_at_min),
                "az": None if az_max is None or np.isnan(az_max) else float(az_max),
                "accmag": None if accmag_max is None or np.isnan(accmag_max) else float(accmag_max),
                "i_inicio": int(i),
                "i_fin": int(j-1),
            }
            if time_col:
                ev["timestamp"] = data.loc[idx_min, time_col]
            eventos.append(ev)
            i = j
        else:
            i += 1
    return eventos

# ============================
# UI principal
# ============================
st.title("📄 Informe de Estabilidad – DOBACK (v4.5.1)")

if files:
    # Parseo multi-archivo
    datasets = []
    for f in files:
        try:
            df, ses = read_doback_with_timegrid(f.read())
            day = (ses.get("fecha_inicio") or df["time"].min()).date()
            datasets.append({"name": f.name, "df": df, "session": ses, "day": day})
        except Exception as e:
            st.error(f"{f.name}: {e}")

    if not datasets: st.stop()

    # ---- Vista por archivo (gráfica superpuesta) ----
    for pack in datasets:
        st.markdown(f"### 📁 {pack['name']} — Día {pack['day']}")
        df = pack["df"]

        with st.expander("Primeras filas"):
            st.dataframe(df.head(20), use_container_width=True)

        col1, col2, col3, col4 = st.columns(4)
        _show_si    = col1.checkbox(f"Stability [%] — {pack['name']}", True,  key=f"si_{pack['name']}")
        _show_roll  = col2.checkbox(f"Sideinclination [°] — {pack['name']}", True, key=f"roll_{pack['name']}")
        _show_pitch = col3.checkbox(f"Frontinclination [°] — {pack['name']}", True, key=f"pitch_{pack['name']}")
        _show_yaw   = col4.checkbox(f"Rotation [°/s] — {pack['name']}", True, key=f"yaw_{pack['name']}")

        cols_exist = ["si","roll","pitch"] + (["yaw"] if "yaw" in df.columns else (["gz"] if "gz" in df.columns else []))
        df_plot = build_plot_df(
            df, cols=cols_exist,
            target_hz=(None if target_hz in (None,"None") else target_hz),
            smooth=_smooth_map[smooth_opt], win_s=win_s,
            clip_q=(0.01,0.99) if clip_outliers else None,
            max_points=max_points
        )
        fig = make_single_axis_overlay_figure(
            df_plot,
            show_si=_show_si, show_roll=_show_roll, show_pitch=_show_pitch, show_yaw=_show_yaw,
            y_range=(-100, 100),
            title=f"{pack['name']} — Comparativa en eje común",
            force_time_axis=True
        )
        st.plotly_chart(fig, use_container_width=True)

    st.markdown("---")

    # ============================
    # Detección + diagnóstico + clasificación (máx 4 por día)
    # ============================
    st.subheader("🔎 Eventos detectados, diagnosticados y catalogados (máximo 4 por día)")

    all_rows = []
    for pack in datasets:
        df = pack["df"]

        evs_diag = diagnosticar_evento(
            si_series=df["si"],
            data_series=df[["roll","gy","pitch","az","accmag","time"]],
            ventana=diag_window,
            umbral=si_thr
        )

        for ev in evs_diag:
            i0, i1 = ev["i_inicio"], ev["i_fin"]
            t_start = pd.to_datetime(df.loc[i0, "time"])
            t_end   = pd.to_datetime(df.loc[i1, "time"])
            dur = (t_end - t_start).total_seconds()
            if dur < float(min_dur):
                continue

            t_min = pd.to_datetime(df.loc[ev["instante"], "time"])
            t0 = t_min - pd.Timedelta(seconds=context_s)
            t1 = t_min + pd.Timedelta(seconds=context_s)
            ev_df = df[(df["time"] >= t0) & (df["time"] <= t1)].copy()
            categoria, _ = classify_event(ev_df)

            all_rows.append({
                "id": len(all_rows)+1,
                "src": pack["name"],
                "day": pack["day"],
                "t_start": t_start,
                "t_end": t_end,
                "t_min": t_min,
                "instante": ev["instante"],
                "dur": dur,
                "si_min": ev["si"],
                "categoria": categoria,
                "causa_probable": ev["causa_probable"],
                "roll_max": ev["roll_max"], "gy_max": ev["gy_max"],
                "pitch": ev["pitch"], "az": ev["az"], "accmag": ev["accmag"]
            })

    if not all_rows:
        st.info("No se han encontrado eventos por debajo del umbral de SI configurado.")
        st.stop()

    table_df = pd.DataFrame([{
        "🔢 ID": f"{r['src']}#{r['id']}",
        "Día": r["day"],
        "Archivo": r["src"],
        "Inicio": r["t_start"],
        "Fin": r["t_end"],
        "t_min": r["t_min"],
        "Duración (s)": round(r["dur"], 2),
        "SI min (%)": round(100*r["si_min"], 2),
        "Categoría (4)": r["categoria"],
        "Causa probable": r["causa_probable"]
    } for r in all_rows]).sort_values(["Día","SI min (%)"]).reset_index(drop=True)

    st.dataframe(table_df, use_container_width=True)
    st.caption("Elige hasta 4 eventos por cada día (ordena por 'SI min (%)' para ver los más severos).")

    # ---- Selección por día (máx. 4) ----
    sel_by_day = {}
    for day, sub in table_df.groupby("Día", sort=True):
        st.markdown(f"**Día {day:%d/%m/%Y}** — selecciona hasta 4 eventos")
        opts = list(sub["🔢 ID"])
        picks = st.multiselect(" ", options=opts, max_selections=4, key=f"pick_{day.isoformat()}")
        sel_by_day[day] = picks

    selected_ids = [rid for day_ids in sel_by_day.values() for rid in day_ids]
    if not selected_ids:
        st.warning("Selecciona al menos un evento (hasta 4 por día) para generar el informe.")
        st.stop()

    # Map a estructura de eventos seleccionados
    chosen = []
    for rid in selected_ids:
        src, idtxt = rid.split("#", 1)
        ev = next(r for r in all_rows if r["src"] == src and f"{r['id']}" == idtxt)
        chosen.append(ev)

    # ============================
    # Informe DOCX
    # ============================
    st.markdown("---")
    st.subheader("🧾 Generar informe Word (.docx)")

    titulo  = st.text_input("Título", "Informe de Conducción – Sistema DOBACK 2.0")
    cliente = st.text_input("Cliente / Proyecto", "")
    vehiculo= st.text_input("Vehículo", "")
    autor   = st.text_input("Autor", "")
    fecha   = st.date_input("Fecha", datetime.today().date())

    if st.button("📥 Generar y descargar informe"):
        os.makedirs("tmp_report", exist_ok=True)
        img_map, comment_map = {}, {}

        for ev in chosen:
            pkt = next(p for p in datasets if p["name"] == ev["src"])
            df = pkt["df"]

            # Ventana ±context_s para el gráfico y comentario
            t_min = ev["t_min"]
            t0 = t_min - pd.Timedelta(seconds=context_s)
            t1 = t_min + pd.Timedelta(seconds=context_s)
            win = df[(df["time"] >= t0) & (df["time"] <= t1)].copy()

            series_report = [c for c in ["si","roll","pitch","yaw","gz","az","accmag"] if c in win.columns]
            winp = build_plot_df(
                win, cols=series_report,
                target_hz=10, smooth="mean", win_s=0.6,
                clip_q=(0.01,0.99), max_points=2000
            )

            # Comentario extendido
            comment_map[f"{ev['src']}#{ev['id']}"] = build_event_comment(
                winp, ev["categoria"], ev["si_min"], ev["t_min"], causa_probable=ev["causa_probable"]
            )

            # Líneas verticales (t_min y ±N muestras)
            vlines = None
            if mark_event_lines:
                k = ev["instante"]
                k0 = max(0, k - diag_window)
                k1 = min(len(df)-1, k + diag_window)
                t_minus = pd.to_datetime(df.loc[k0, "time"]).to_pydatetime()
                t_plus  = pd.to_datetime(df.loc[k1, "time"]).to_pydatetime()
                vlines = [
                    {"x": t_minus, "dash":"dot",   "color":COLOR_VDOT, "label": f"-{diag_window} muestras", "pos":"top left", "width":1.5},
                    {"x": t_min,   "dash":"solid", "color":COLOR_VLINE,"label": "SI mínimo",               "pos":"top left", "width":2.5},
                    {"x": t_plus,  "dash":"dot",   "color":COLOR_VDOT, "label": f"+{diag_window} muestras", "pos":"top left", "width":1.5},
                ]

            # Figura con paleta fija y eje X temporal
            title = f"{ev['src']} – {ev['categoria']} (SImin={100*ev['si_min']:.1f}%)"
            fig = make_single_axis_overlay_figure(
                winp, show_si=True, show_roll=True, show_pitch=True, show_yaw=True,
                y_range=(-100, 100), title=title, force_time_axis=True, vlines=vlines
            )

            path = os.path.join("tmp_report", f"ev_{ev['src'].replace('.','_')}_{ev['id']}.png")
            try:
                import plotly.io as pio
                pio.write_image(fig, path, scale=2, width=1200, height=550)  # color + líneas
                img_map[f"{ev['src']}#{ev['id']}"] = path
            except Exception:
                pass

        # ---- DOCX ----
        doc = Document()
        doc.add_heading(titulo, 0)
        meta = doc.add_paragraph()
        meta.add_run("Cliente/Proyecto: ").bold = True; meta.add_run(cliente or "—")
        meta.add_run("\nVehículo: ").bold = True; meta.add_run(vehiculo or "—")
        meta.add_run("\nAutor: ").bold = True; meta.add_run(autor or "—")
        meta.add_run("\nFecha: ").bold = True; meta.add_run(str(fecha))

        # 1) Introducción
        doc.add_heading("1. Introducción", level=1)
        intro = (
            "El sistema DOBACK 2.0 monitoriza la estabilidad del vehículo mediante un Índice de Estabilidad (SI) "
            "entre 0 y 1 (se muestra en %), así como roll (°), pitch (°) y yaw (°/s). "
            "Se detectan eventos cuando el SI baja del umbral configurado y se diagnostica la causa probable "
            "analizando una ventana ±N muestras alrededor del mínimo de SI."
        )
        doc.add_paragraph(intro)

        # 2) Resumen por día
        doc.add_heading("2. Resumen del/los día(s) seleccionado(s)", level=1)
        chosen_by_day = {}
        for ev in chosen: chosen_by_day.setdefault(ev["day"], []).append(ev)

        for day, evs in sorted(chosen_by_day.items()):
            doc.add_heading(f"2.{day.strftime('%d%m%y')} – Resumen del día {day:%d/%m/%Y}", level=2)
            pkt = next(p for p in datasets if p["day"] == day)
            n_muestras = len(pkt["df"])
            doc.add_paragraph(f"Durante el recorrido del {day:%d/%m/%Y} se registraron aproximadamente {n_muestras:,} mediciones.")

            table = doc.add_table(rows=1, cols=6)
            hdr = table.rows[0].cells
            hdr[0].text = "Evento"; hdr[1].text = "Duración (s)"
            hdr[2].text = "Estab. mínima (%)"
            hdr[3].text = "Categoría (4)"
            hdr[4].text = "Causa probable"
            hdr[5].text = "Hora mínima"

            evs_sorted = sorted(evs, key=lambda r: r["si_min"])
            for ev in evs_sorted[:4]:
                row = table.add_row().cells
                row[0].text = f"{ev['src']}#{ev['id']}"
                row[1].text = f"{ev['dur']:.2f}"
                row[2].text = f"{100*ev['si_min']:.2f}"
                row[3].text = ev["categoria"]
                row[4].text = ev["causa_probable"]
                row[5].text = ev["t_min"].strftime("%H:%M:%S")

            for ev in evs_sorted[:4]:
                doc.add_heading(f"Evento {ev['src']}#{ev['id']}", level=3)
                key = f"{ev['src']}#{ev['id']}"
                for para in comment_map.get(key, "").split("\n\n"):
                    doc.add_paragraph(para)
                if key in img_map and os.path.exists(img_map[key]):
                    doc.add_picture(img_map[key], width=Inches(6.5))
                else:
                    doc.add_paragraph("(*) Nota: no se pudo incrustar la imagen (instala 'kaleido').")

        # 3) Conclusiones
        doc.add_heading("3. Conclusiones", level=1)
        cats = pd.Series([ev["categoria"] for ev in chosen]).value_counts()
        causes = pd.Series([ev["causa_probable"] for ev in chosen]).value_counts()
        concl = "Patrones observados: " + "; ".join([f"{c} (x{n})" for c, n in cats.items()]) + ". "
        concl += "Diagnósticos probables: " + "; ".join([f"{c} (x{n})" for c, n in causes.items()]) + ". "
        concl += "Recomendaciones: moderar velocidad antes de curvas, trazar con volante progresivo y anticipar irregularidades."
        doc.add_paragraph(concl)

        buf = BytesIO(); doc.save(buf); buf.seek(0)
        st.download_button(
            "⬇️ Descargar informe Word",
            data=buf,
            file_name=f"Informe_DOBACK_{datetime.now().strftime('%Y%m%d_%H%M%S')}.docx",
            mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
else:
    st.info("Sube 1–5 archivos DOBACK (.txt/.csv). Se reconstruirá el tiempo por marcas/segundo, "
            "se detectarán eventos (SI<thr), se diagnosticará la causa probable (±N muestras) y podrás "
            "seleccionar hasta 4 eventos por día para generar el informe.")
