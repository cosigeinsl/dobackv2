"""
Módulo de generación de informes Word (DOCX).
Crea documentos con estructura clara, gráficas en color y análisis didáctico.
"""
import os
import re
from io import BytesIO
from typing import List, Dict, Optional
from datetime import datetime
import pandas as pd
from docx import Document
from docx.shared import Inches
from docx.enum.text import WD_PARAGRAPH_ALIGNMENT


def add_markdown_paragraph(doc: Document, markdown_text: str) -> None:
    """
    Añade párrafos al documento procesando texto Markdown básico.
    
    Convierte:
    - **texto** → negrita (run.bold = True)
    - *texto* → cursiva (run.italic = True)
    - Líneas que empiezan con "- " → lista con viñetas
    
    Divide el texto por dobles saltos de línea (\n\n) para crear párrafos separados.
    
    Args:
        doc: Documento de Word (python-docx)
        markdown_text: Texto con formato Markdown básico
    """
    if not markdown_text or not markdown_text.strip():
        return
    
    # Dividir por párrafos (doble salto de línea)
    bloques = re.split(r'\n\n+', markdown_text.strip())
    
    for bloque in bloques:
        if not bloque.strip():
            continue
        
        # Dividir bloque en líneas para detectar si es lista
        lineas = bloque.split('\n')
        lineas_limpias = [l.strip() for l in lineas if l.strip()]
        
        # Detectar si todas las líneas empiezan con "- " (lista)
        es_lista = all(
            linea.startswith('- ') for linea in lineas_limpias
        ) and len(lineas_limpias) > 0
        
        if es_lista:
            # Crear lista con viñetas
            for linea in lineas_limpias:
                # Quitar el prefijo "- " y procesar formato Markdown
                texto_item = linea[2:].strip()
                p = doc.add_paragraph(style='List Bullet')
                _add_formatted_runs(p, texto_item)
        else:
            # Párrafo normal: unir líneas y procesar formato Markdown
            texto_parrafo = bloque.replace('\n', ' ').strip()
            p = doc.add_paragraph()
            _add_formatted_runs(p, texto_parrafo)


def _add_formatted_runs(paragraph, text: str) -> None:
    """
    Añade runs formateados a un párrafo según tokens Markdown.
    
    Procesa:
    - **texto** → run.bold = True
    - *texto* → run.italic = True
    
    Usa regex no codiciosa (lazy) para permitir múltiples tokens en el mismo texto.
    
    Args:
        paragraph: Párrafo de Word donde añadir los runs
        text: Texto que puede contener tokens Markdown
    """
    if not text:
        return
    
    # Patrones regex no codiciosos (lazy)
    # **texto** para negrita (debe evitar coincidir con *texto*)
    pattern_bold = r'\*\*([^*]+?)\*\*'
    # *texto* para cursiva (pero no **texto**)
    pattern_italic = r'(?<!\*)\*([^*]+?)\*(?!\*)'
    
    # Obtener todas las posiciones de negrita y cursiva
    matches = []
    
    # Buscar negritas **texto**
    for match in re.finditer(pattern_bold, text):
        matches.append({
            'start': match.start(),
            'end': match.end(),
            'text': match.group(1),
            'type': 'bold'
        })
    
    # Buscar cursivas *texto* (excluyendo las que son parte de **)
    for match in re.finditer(pattern_italic, text):
        # Verificar que no esté dentro de una negrita
        esta_en_negrita = any(
            m['start'] <= match.start() < m['end']
            for m in matches
            if m['type'] == 'bold'
        )
        if not esta_en_negrita:
            matches.append({
                'start': match.start(),
                'end': match.end(),
                'text': match.group(1),
                'type': 'italic'
            })
    
    # Si no hay matches, añadir texto normal completo
    if not matches:
        paragraph.add_run(text)
        return
    
    # Ordenar por posición
    matches.sort(key=lambda x: x['start'])
    
    # Construir los runs
    pos_actual = 0
    
    for match in matches:
        # Añadir texto normal antes del match
        if match['start'] > pos_actual:
            texto_normal = text[pos_actual:match['start']]
            if texto_normal:
                paragraph.add_run(texto_normal)
        
        # Añadir texto formateado
        if match['type'] == 'bold':
            run = paragraph.add_run(match['text'])
            run.bold = True
        elif match['type'] == 'italic':
            run = paragraph.add_run(match['text'])
            run.italic = True
        
        pos_actual = match['end']
    
    # Añadir texto final normal
    if pos_actual < len(text):
        texto_final = text[pos_actual:]
        if texto_final:
            paragraph.add_run(texto_final)


def crear_informe_docx(
    eventos_seleccionados: List[Dict],
    datasets: List[Dict],
    imagenes: Dict[str, str],
    comentarios: Dict[str, str],
    metadatos: Dict[str, str]
) -> BytesIO:
    """
    Genera un informe Word completo.
    
    Estructura:
    - Portada con metadatos
    - 1. Introducción
    - 2. Resumen por día
      - 2.1 Tabla de eventos
      - 2.2 Análisis detallado de cada evento (hasta 4)
    - 3. Conclusiones
    
    Args:
        eventos_seleccionados: Lista de eventos a incluir (máx 4 por día)
        datasets: Lista de datasets con info de los archivos
        imagenes: Dict {evento_id: ruta_imagen}
        comentarios: Dict {evento_id: texto_comentario}
        metadatos: Dict con 'titulo', 'cliente', 'vehiculo', 'autor', 'fecha'
        
    Returns:
        BytesIO con el documento Word
    """
    doc = Document()
    
    # ========== PORTADA ==========
    doc.add_heading(metadatos.get("titulo", "Informe de Estabilidad DOBACK"), 0)
    
    meta_para = doc.add_paragraph()
    meta_para.add_run("Cliente/Proyecto: ").bold = True
    meta_para.add_run(metadatos.get("cliente", "—"))
    
    meta_para.add_run("\nVehículo: ").bold = True
    meta_para.add_run(metadatos.get("vehiculo", "—"))
    
    meta_para.add_run("\nAutor: ").bold = True
    meta_para.add_run(metadatos.get("autor", "—"))
    
    meta_para.add_run("\nFecha: ").bold = True
    fecha_str = metadatos.get("fecha", "")
    if isinstance(fecha_str, datetime):
        fecha_str = fecha_str.strftime("%d/%m/%Y")
    meta_para.add_run(str(fecha_str))
    
    doc.add_page_break()
    
    # ========== 1. INTRODUCCIÓN ==========
    doc.add_heading("1. Introducción", level=1)
    
    intro_texto = (
        "El sistema **DOBACK 2.0** monitoriza la estabilidad del vehículo mediante un "
        "**Índice de Estabilidad (SI)** que varía entre 0 y 1 (mostrado en porcentaje). "
        "Valores altos de SI indican mayor margen de estabilidad, mientras que valores bajos "
        "señalan riesgo de vuelco.\n\n"
        
        "Además del SI, el sistema registra:\n"
        "- **roll** (inclinación lateral en grados)\n"
        "- **pitch** (inclinación longitudinal en grados)\n"
        "- **yaw** (velocidad de rotación en °/s)\n"
        "- Aceleraciones lineales y angulares en tres ejes\n\n"
        
        "Este informe se centra en los **eventos** donde el SI descendió por debajo del "
        "umbral configurado. Para cada evento detectado, se analiza una ventana temporal "
        "alrededor del momento de mínima estabilidad (±N muestras) y se diagnostica:\n"
        "- **Tipo de vuelco** según criterios físicos (inclinación, aceleración lateral, velocidad angular)\n"
        "- **Causa probable** mediante reglas clásicas (bache, maniobra brusca, etc.)\n"
        "- **Categoría** del evento (curva rápida, zig-zag, recuperación o combinación)\n\n"
        
        "El análisis incluye gráficas en color con las series superpuestas y comentarios " 
        "didácticos dirigidos tanto a expertos como a usuarios sin formación técnica."
    )
    
    add_markdown_paragraph(doc, intro_texto)
    
    # ========== 2. RESUMEN POR DÍA ==========
    doc.add_heading("2. Resumen del/los día(s) seleccionado(s)", level=1)
    
    # Agrupar eventos por día
    eventos_por_dia = {}
    for ev in eventos_seleccionados:
        dia = ev.get("day")
        if dia not in eventos_por_dia:
            eventos_por_dia[dia] = []
        eventos_por_dia[dia].append(ev)
    
    # Procesar cada día
    for dia in sorted(eventos_por_dia.keys()):
        evs_dia = eventos_por_dia[dia]
        
        # Título del día
        dia_str = dia.strftime("%d/%m/%Y") if hasattr(dia, 'strftime') else str(dia)
        doc.add_heading(f"Día {dia_str}", level=2)
        
        # Buscar dataset correspondiente
        dataset_info = None
        for ds in datasets:
            if ds.get("day") == dia:
                dataset_info = ds
                break
        
        # Párrafo introductorio
        if dataset_info:
            n_muestras = len(dataset_info.get("df", []))
            doc.add_paragraph(
                f"Durante el recorrido del {dia_str} se registraron aproximadamente "
                f"{n_muestras:,} mediciones."
            )
        else:
            doc.add_paragraph(f"Eventos del día {dia_str}:")
        
        # Tabla resumen
        tabla = doc.add_table(rows=1, cols=6)
        tabla.style = 'Light Grid Accent 1'
        
        hdr_cells = tabla.rows[0].cells
        hdr_cells[0].text = "Evento"
        hdr_cells[1].text = "Duración (s)"
        hdr_cells[2].text = "Estab. mínima (%)"
        hdr_cells[3].text = "Categoría"
        hdr_cells[4].text = "Tipo de vuelco"
        hdr_cells[5].text = "Hora mínima"
        
        # Ordenar por SI mínimo (más severo primero)
        evs_dia_sorted = sorted(evs_dia, key=lambda e: e.get("si_min", 1.0))
        
        # Limitar a 4 eventos
        for ev in evs_dia_sorted[:4]:
            row_cells = tabla.add_row().cells
            row_cells[0].text = ev.get("evento_id", "—")
            row_cells[1].text = f"{ev.get('duracion_s', 0):.2f}"
            row_cells[2].text = f"{ev.get('si_min', 0) * 100:.2f}"
            row_cells[3].text = ev.get("categoria", "—")
            row_cells[4].text = ev.get("tipo_vuelco", "—")
            
            t_min = ev.get("timestamp")
            if t_min:
                if hasattr(t_min, 'strftime'):
                    row_cells[5].text = t_min.strftime("%H:%M:%S")
                else:
                    row_cells[5].text = str(t_min)
            else:
                row_cells[5].text = "—"
        
        doc.add_paragraph()  # Espacio
        
        # ========== 2.X ANÁLISIS DETALLADO POR EVENTO ==========
        for ev in evs_dia_sorted[:4]:
            evento_id = ev.get("evento_id", "")
            
            doc.add_heading(f"Evento {evento_id}", level=3)
            
            # Comentario
            comentario = comentarios.get(evento_id, "")
            if comentario:
                # Procesar comentario con Markdown
                add_markdown_paragraph(doc, comentario)
            
            # Imagen
            img_path = imagenes.get(evento_id)
            if img_path and os.path.exists(img_path):
                try:
                    doc.add_picture(img_path, width=Inches(6.5))
                except Exception as e:
                    doc.add_paragraph(
                        f"(Nota: No se pudo insertar la imagen. Error: {e})"
                    )
            else:
                doc.add_paragraph(
                    "(Nota: Imagen no disponible. Asegúrate de que kaleido esté instalado "
                    "para exportar gráficas de Plotly.)"
                )
            
            doc.add_paragraph()  # Espacio entre eventos
    
    # ========== 3. CONCLUSIONES ==========
    doc.add_heading("3. Conclusiones", level=1)
    
    # Contar categorías
    categorias_count = pd.Series([ev.get("categoria", "—") for ev in eventos_seleccionados]).value_counts()
    
    # Contar tipos de vuelco
    tipos_vuelco_count = pd.Series([ev.get("tipo_vuelco", "—") for ev in eventos_seleccionados]).value_counts()
    
    # Contar causas probables
    causas_count = pd.Series([ev.get("causa_probable", "—") for ev in eventos_seleccionados]).value_counts()
    
    # Texto de conclusiones
    concl_texto = "**Patrones observados**: "
    concl_texto += "; ".join([f"{cat} (×{n})" for cat, n in categorias_count.items()])
    concl_texto += ".\n\n"
    
    concl_texto += "**Tipos de vuelco identificados**: "
    concl_texto += "; ".join([f"{tipo} (×{n})" for tipo, n in tipos_vuelco_count.items()])
    concl_texto += ".\n\n"
    
    concl_texto += "**Diagnósticos probables (sistema clásico)**: "
    concl_texto += "; ".join([f"{causa} (×{n})" for causa, n in causas_count.items()])
    concl_texto += ".\n\n"
    
    concl_texto += (
        "**Recomendaciones generales**:\n"
        "- Moderar la velocidad **antes** de entrar en curvas cerradas\n"
        "- Trazar con **volante progresivo**, evitando correcciones bruscas\n"
        "- Anticipar irregularidades del terreno (baches, juntas) que coincidan con curvas\n"
        "- Mantener neumáticos en buen estado y presión adecuada\n"
        "- Revisar el sistema de suspensión y reparto de cargas del vehículo\n"
        "- Considerar formación en conducción preventiva para operadores"
    )
    
    add_markdown_paragraph(doc, concl_texto)
    
    # ========== EXPORTAR A BYTESIO ==========
    buffer = BytesIO()
    doc.save(buffer)
    buffer.seek(0)
    
    return buffer


def exportar_eventos_a_csv(
    eventos: List[Dict],
    output_path: str
) -> None:
    """
    Exporta la lista de eventos a un archivo CSV para trazabilidad.
    
    Args:
        eventos: Lista de eventos detectados
        output_path: Ruta del archivo CSV de salida
    """
    if not eventos:
        return
    
    # Convertir a DataFrame
    df = pd.DataFrame(eventos)
    
    # Seleccionar columnas relevantes
    columnas_exportar = [
        "evento_id", "timestamp", "duracion_s", "si_min",
        "tipo_vuelco", "causa_probable", "categoria",
        "roll_max_abs", "ay_max_abs_g", "roll_rate_max_abs",
        "pitch_max_abs", "az_max", "accmag_max"
    ]
    
    # Filtrar columnas que existen
    columnas_disponibles = [c for c in columnas_exportar if c in df.columns]
    
    df_export = df[columnas_disponibles]
    
    # Guardar
    df_export.to_csv(output_path, index=False, encoding="utf-8-sig")

