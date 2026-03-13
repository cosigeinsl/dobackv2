import io
import re
import tempfile
from datetime import datetime
from typing import List, Dict, Tuple

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
import streamlit as st
from docx import Document
from docx.shared import Inches, Pt
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT


# ======================== Utilidades ========================

def try_decode_bytes_to_str(data: bytes) -> str:
    """Intenta decodificar bytes a str con varios codecs."""
    for enc in ["utf-8", "latin-1", "cp1252"]:
        try:
            return data.decode(enc)
        except Exception:
            continue
    return data.decode(errors="ignore")


def read_doback_csv(uploaded_file) -> Tuple[pd.DataFrame, Dict[int, pd.Timestamp]]:
    """
    Lee ficheros DOBACK/HUMS con filas numéricas separadas por ';' (>=23 columnas)
    intercaladas con líneas que son solo 'hh:mm:ss'. Devuelve:
      - DataFrame numérico con 23 columnas mapeadas a nombres estándar
      - time_map: dict {sample_index -> Timestamp} con anclas de tiempo
    """
    content = uploaded_file.read()
    text = try_decode_bytes_to_str(content)
    lines = [ln.strip() for ln in text.splitlines()]

    rows = []
    time_map: Dict[int, pd.Timestamp] = {}
    sample_index = -1

    # Intenta detectar fecha en cabecera (dd-mm-aaaa o dd/mm/aaaa)
    file_date = None
    date_pat = re.compile(r"(\d{2})[-/](\d{2})[-/](\d{4})")
    for ln in lines[:20]:
        m = date_pat.search(ln)
        if m:
            d, mth, y = m.groups()
            try:
                file_date = datetime(int(y), int(mth), int(d))
                break
            except Exception:
                pass
    if file_date is None:
        today = datetime.utcnow().date()
        file_date = datetime(today.year, today.month, today.day)

    time_only_pat = re.compile(r"^\d{2}:\d{2}:\d{2}$")

    for ln in lines:
        if time_only_pat.fullmatch(ln):
            h, m, s = map(int, ln.split(":"))
            time_map[sample_index + 1] = pd.Timestamp(file_date.year, file_date.month, file_date.day, h, m, s)
        else:
            parts = [p.strip() for p in ln.split(";")]
            if len(parts) >= 23:
                rows.append(parts[:23])
                sample_index += 1

    if not rows:
        raise ValueError("No se detectaron filas de datos (>=23 columnas separadas por ';').")

    df = pd.DataFrame(rows)
    col_names = [
        'ax', 'ay', 'az', 'gx', 'gy', 'gz', 'roll', 'pitch', 'yaw',
        'c10', 'c11', 'c12', 'c13', 'stability', 'c15', 'c16', 'c17', 'c18', 'c19', 'c20', 'c21', 'c22', 'c23'
    ]
    df.columns = col_names
    for c in col_names:
        df[c] = pd.to_numeric(df[c].str.replace(",", "."), errors="coerce")
    df["sample"] = np.arange(len(df))
    return df, time_map


def estimate_fs_from_time_map(time_map: Dict[int, pd.Timestamp]) -> float:
    """Estima la frecuencia (Hz) como la mediana de filas por segundo entre anclas hh:mm:ss."""
    if not time_map:
        return 200.0
    anchors = sorted(time_map.keys())
    if len(anchors) < 2:
        return 200.0
    diffs = np.diff(anchors)
    med = np.median(diffs)  # filas/seg
    return float(med) if med and med > 0 else 200.0


def contiguous_regions(mask_bool: np.ndarray):
    """Devuelve [(start,end), ...] de índices contiguos True en un array booleano."""
    idx = np.where(mask_bool)[0]
    if len(idx) == 0:
        return []
    splits = np.where(np.diff(idx) > 1)[0]
    starts = np.insert(idx[splits + 1], 0, idx[0])
    ends = np.append(idx[splits], idx[-1])
    return list(zip(starts, ends))


def classify_event(seg: pd.DataFrame) -> str:
    """
    Heurística simple para clasificar el evento:
    - Curva rápida (alto esfuerzo lateral)
    - Pendiente lateral / apoyo prolongado
    - Rotonda / giro sostenido
    - Contramanillar / zigzag
    - Bache / terreno irregular
    - Combinación leve
    """
    ay = seg["ay"].astype(float)
    gz = seg["gz"].astype(float)
    roll = seg["roll"].astype(float)

    dur = len(seg)
    mean_ay = np.nanmean(np.abs(ay))
    mean_gz = np.nanmean(np.abs(gz))
    mean_roll = np.nanmean(np.abs(roll))
    yaw_range = np.nanmax(gz) - np.nanmin(gz)

    if mean_ay > 0.8 and mean_gz > 8:
        return "Curva rápida (alto esfuerzo lateral)"
    if mean_roll > 15 and mean_gz < 5:
        return "Pendiente lateral / apoyo prolongado"
    if dur > 120 and mean_gz > 8 and mean_roll > 10:
        return "Rotonda / giro sostenido"
    if (np.nanmax(np.abs(ay)) > 0.45) and yaw_range > 20 and dur < 120:
        return "Contramanillar / zigzag"
    if (np.nanmax(np.abs(roll)) > 10) and (mean_gz < 5):
        return "Bache / terreno irregular"
    return "Combinación leve"


def event_side_from_roll(roll_mean: float) -> str:
    if pd.isna(roll_mean):
        return ""
    return "giro a derechas (roll +)" if roll_mean > 0 else "giro a izquierdas (roll -)"


def map_sample_to_time(sample_idx: int, time_map: Dict[int, pd.Timestamp], fs: float) -> pd.Timestamp | None:
    if not time_map:
        return None
    base_candidates = [idx for idx in time_map.keys() if idx <= sample_idx]
    if not base_candidates:
        return None
    base_idx = max(base_candidates)
    base_time = time_map[base_idx]
    delta_s = (sample_idx - base_idx) / fs
    return base_time + pd.to_timedelta(delta_s, unit="s")


def build_time_series_for_segment(s_idx: int, e_idx: int, time_map: Dict[int, pd.Timestamp], fs: float) -> pd.Series:
    """Serie temporal absoluta (Timestamp) para cada muestra entre s_idx y e_idx."""
    base_candidates = [idx for idx in time_map.keys() if idx <= s_idx]
    if base_candidates:
        base_idx = max(base_candidates)
        base_time = time_map[base_idx]
    else:
        base_time = pd.Timestamp(datetime.utcnow().date())

    n = e_idx - s_idx + 1
    offsets = pd.to_timedelta(np.arange(n) / fs, unit="s")
    times = base_time + offsets
    return pd.Series(times)


def detect_events(df: pd.DataFrame, time_map: Dict[int, pd.Timestamp], fs: float, threshold: float = 70.0) -> pd.DataFrame:
    """Detecta eventos con estabilidad <= threshold y calcula métricas + intervalos reales."""
    mask = (df["stability"] <= threshold)
    regs = contiguous_regions(mask.values)
    events = []
    for i, (s, e) in enumerate(regs, start=1):
        seg = df.iloc[s:e + 1]
        if len(seg) < 3:
            continue
        event = {
            "evento_id": i,
            "muestra_inicio": int(s),
            "muestra_fin": int(e),
            "duracion_muestras": int(e - s + 1),
            "min_estabilidad": float(seg["stability"].min()),
            "media_estabilidad": float(seg["stability"].mean()),
            "ay_max": float(seg["ay"].abs().max()),
            "yaw_rate_medio_abs": float(seg["gz"].abs().mean()),
            "roll_medio": float(seg["roll"].mean()),
            "clasificacion": classify_event(seg),
            "direccion": event_side_from_roll(float(seg["roll"].mean())),
        }
        event["duracion_s"] = round(event["duracion_muestras"] / fs, 2)
        t0 = map_sample_to_time(s, time_map, fs)
        t1 = map_sample_to_time(e, time_map, fs)
        event["intervalo_tiempo"] = f"{t0.time() if t0 is not None else 'N/A'} – {t1.time() if t1 is not None else 'N/A'}"
        events.append(event)
    return pd.DataFrame(events)


# ======================== Gráficas ========================

def plot_event(df: pd.DataFrame,
               s_idx: int,
               e_idx: int,
               fs: float,
               time_map: Dict[int, pd.Timestamp],
               show_roll: bool = True,
               show_pitch: bool = True,
               show_yaw: bool = True) -> io.BytesIO:
    """
    Figura con 2 paneles compartiendo eje X (tiempo real):
      - Arriba: Estabilidad [%]
      - Abajo: roll/pitch/gz conmutables
    """
    seg = df.iloc[s_idx:e_idx + 1].copy()
    tseries = build_time_series_for_segment(s_idx, e_idx, time_map, fs)

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5), sharex=True, gridspec_kw={"height_ratios": [2, 2]})

    # Arriba: Estabilidad
    ax1.plot(tseries, seg["stability"], label="Estabilidad [%]")
    ax1.set_ylabel("Estabilidad [%]")
    ax1.grid(True, linewidth=0.3)
    ax1.legend(loc="upper right")

    # Abajo: dinámicas
    if show_roll:
        ax2.plot(tseries, seg["roll"], label="Inclinación lateral (roll) [°]")
    if show_pitch:
        ax2.plot(tseries, seg["pitch"], label="Inclinación frontal (pitch) [°]")
    if show_yaw:
        ax2.plot(tseries, seg["gz"], label="Velocidad angular (yaw rate) [u]")

    ax2.set_ylabel("Ángulos / Vel. angular")
    ax2.grid(True, linewidth=0.3)
    ax2.legend(loc="upper right")

    # Formato del tiempo en eje X
    ax2.xaxis.set_major_formatter(mdates.DateFormatter("%H:%M:%S.%f"))
    fig.autofmt_xdate(rotation=15)

    fig.tight_layout()
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=160)
    plt.close(fig)
    return buf


# ======================== Informe Word ========================

def add_day_section_to_doc(doc: Document, day_title: str, df_events: pd.DataFrame, charts: dict | None = None):
    doc.add_heading(day_title, level=1)
    if df_events is None or df_events.empty:
        doc.add_paragraph("No se detectaron episodios con Índice de Estabilidad por debajo del 70%.")
        return

    table = doc.add_table(rows=1, cols=5)
    table.style = "Light List Accent 1"
    hdr = table.rows[0].cells
    hdr[0].text = "Evento"
    hdr[1].text = "Duración (s)"
    hdr[2].text = "Estabilidad mínima (%)"
    hdr[3].text = "Situación detectada"
    hdr[4].text = "Intervalo de tiempo"

    for _, r in df_events.iterrows():
        row = table.add_row().cells
        row[0].text = str(r["evento_id"])
        row[1].text = f"{r['duracion_s']:.2f}"
        row[2].text = f"{r['min_estabilidad']:.2f}"
        row[3].text = str(r["clasificacion"])
        row[4].text = str(r["intervalo_tiempo"])

    doc.add_paragraph("")
    doc.add_heading("Eventos seleccionados", level=2)
    for _, r in df_events.iterrows():
        doc.add_heading(f"Evento {int(r['evento_id'])}", level=3)
        doc.add_paragraph(
            f"Índice de Estabilidad mínimo {r['min_estabilidad']:.1f}% durante {r['duracion_s']:.2f} s. "
            f"Se detecta {r['clasificacion'].lower()}. Dirección: {r['direccion'] or 'N/D'}. "
            f"Intervalo: {r['intervalo_tiempo']}."
        )
        if charts and int(r["evento_id"]) in charts:
            img = charts[int(r["evento_id"])]
            p = doc.add_paragraph()
            run = p.add_run()
            img.seek(0)
            run.add_picture(img, width=Inches(6))
        doc.add_paragraph("")


def build_report(doc_title: str,
                 client_name: str,
                 logo_bytes: bytes | None,
                 per_file_sections: List[tuple]) -> bytes:
    doc = Document()

    # Portada
    if logo_bytes:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tmp:
            tmp.write(logo_bytes)
            tmp.flush()
            doc.add_picture(tmp.name, width=Inches(3))
        doc.paragraphs[-1].alignment = WD_PARAGRAPH_ALIGNMENT.CENTER

    title = doc.add_paragraph(doc_title)
    title.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
    title.runs[0].bold = True
    title.runs[0].font.size = Pt(20)

    doc.add_paragraph("")
    info = doc.add_paragraph(f"Cliente: {client_name}\nFecha de generación: {datetime.now().strftime('%d/%m/%Y')}")
    info.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER
    doc.add_page_break()

    # Introducción
    doc.add_heading("1. Introducción", level=1)
    doc.add_paragraph(
        "El sistema DOBACK 2.0 ayuda a mejorar la seguridad durante la conducción, avisando cuando el vehículo se encuentra "
        "en riesgo de vuelco. El Índice de Estabilidad (IE) varía entre 0% y 100%. Valores por debajo del 70% indican riesgo elevado."
    )

    # Secciones por archivo
    section_idx = 2
    for day_title, df_events, charts in per_file_sections:
        doc.add_page_break()
        add_day_section_to_doc(doc, f"{section_idx}. {day_title}", df_events, charts)
        section_idx += 1

    # Conclusiones
    doc.add_page_break()
    doc.add_heading(f"{section_idx}. Conclusiones generales", level=1)
    doc.add_paragraph(
        "Reducir velocidad antes de curvas y zonas irregulares; realizar correcciones de volante progresivas; "
        "atender a las alertas del sistema DOBACK 2.0 para mantener el IE en niveles seguros."
    )

    out = io.BytesIO()
    doc.save(out)
    out.seek(0)
    return out.read()


# ======================== Interfaz Streamlit ========================

st.set_page_config(page_title="Informe DOBACK 2.0", layout="wide")
st.title("Informe de Conducción – Sistema DOBACK 2.0")

st.sidebar.header("Configuración")
client_name = st.sidebar.text_input("Cliente", value="BOMBEROS MAIRENA")
title_text = st.sidebar.text_input("Título del informe", value="Informe de Conducción – Sistema DOBACK 2.0")
logo_file = st.sidebar.file_uploader("Logo (opcional, PNG/JPG)", type=["png", "jpg", "jpeg"])

uploaded_files = st.file_uploader(
    "Sube uno o más archivos DOBACK/HUMS (.CSV/.TXT)",
    type=["csv", "CSV", "txt", "TXT"],
    accept_multiple_files=True
)

# Conmutadores para el segundo panel
st.sidebar.subheader("Series a mostrar (panel inferior)")
show_roll = st.sidebar.checkbox("Inclinación lateral (roll)", value=True)
show_pitch = st.sidebar.checkbox("Inclinación frontal (pitch)", value=True)
show_yaw = st.sidebar.checkbox("Velocidad angular (yaw rate)", value=True)

if uploaded_files:
    per_file_sections = []

    for file in uploaded_files:
        st.subheader(f"Archivo: {file.name}")
        with st.spinner("Procesando..."):
            file.seek(0)
            df, time_map = read_doback_csv(file)
            fs = estimate_fs_from_time_map(time_map)
            events_df = detect_events(df, time_map, fs, threshold=70.0)

        st.write(f"**Muestras:** {len(df):,}  |  **Eventos IE ≤ 70%:** {len(events_df)}  |  **fs estimada:** {fs:.1f} Hz")

        if events_df.empty:
            st.info("No se detectaron eventos con IE ≤ 70%.")
            continue

        sel_mode = st.radio(
            f"Selección de eventos para {file.name}",
            ["Automática (3 severos + 1 prolongado)", "Manual (elige filas)"],
            horizontal=True,
            key=f"sel_{file.name}"
        )

        events_view = events_df.copy()
        events_view_display = events_view[
            ["evento_id", "duracion_s", "min_estabilidad", "clasificacion", "intervalo_tiempo"]
        ].rename(columns={
            "evento_id": "Evento",
            "duracion_s": "Duración (s)",
            "min_estabilidad": "Estabilidad mínima (%)",
            "clasificacion": "Situación detectada",
            "intervalo_tiempo": "Intervalo de tiempo"
        })
        st.dataframe(events_view_display, use_container_width=True)

        if sel_mode.startswith("Automática"):
            sev_top3 = events_df.sort_values(["min_estabilidad", "duracion_muestras"], ascending=[True, False]).head(3)
            longest1 = events_df.sort_values("duracion_muestras", ascending=False).head(1)
            selected = pd.concat([sev_top3, longest1]).drop_duplicates(subset=["evento_id"]).reset_index(drop=True)
        else:
            chosen_ids = st.multiselect(
                "Elige eventos por ID",
                options=list(events_df["evento_id"].values),
                default=list(events_df.sort_values("min_estabilidad").head(3)["evento_id"].values)
            )
            selected = events_df[events_df["evento_id"].isin(chosen_ids)].copy()

        charts = {}
        st.markdown("### Gráficas de eventos seleccionados (X = tiempo)")
        for _, r in selected.iterrows():
            s_idx, e_idx = int(r["muestra_inicio"]), int(r["muestra_fin"])
            img = plot_event(
                df, s_idx, e_idx, fs, time_map,
                show_roll=show_roll, show_pitch=show_pitch, show_yaw=show_yaw
            )
            charts[int(r["evento_id"])] = img
            st.image(
                img.getvalue(),
                caption=f"Evento {int(r['evento_id'])} – Estabilidad (arriba) / Roll-Pitch-Yaw (abajo)",
                use_column_width=True
            )

        per_file_sections.append((f"Resumen del día (archivo {file.name})", selected, charts))

    st.markdown("---")
    if st.button("Generar informe Word (DOCX)"):
        logo_bytes = logo_file.read() if logo_file is not None else None
        doc_bytes = build_report(title_text, client_name, logo_bytes, per_file_sections)
        st.success("Informe generado correctamente.")
        st.download_button(
            "Descargar DOCX",
            data=doc_bytes,
            file_name="Informe_DOBACK_autogenerado.docx",
            mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
else:
    st.info("Sube uno o más ficheros DOBACK/HUMS para comenzar.")
