
# Generador de Informes DOBACK (Streamlit)

Esta app permite cargar un CSV con los datos del análisis de estabilidad, visualizar:
- Índice de estabilidad (eje X = tiempo, eje Y = índice).
- Inclinación lateral y frontal.
- Velocidad angular (yaw rate).

Además, genera un **informe .docx** descargable con resumen, tabla de puntos críticos y (si está disponible `kaleido`) las gráficas incrustadas.

## Estructura
```
GENERADOR INFORMES/
├─ app.py
├─ requirements.txt
├─ templates/
│  └─ plantilla_informe.docx  (opcional, no requerida por la app actual)
└─ sample_data.csv
```

> Nota: La app genera el Word dinámicamente con `python-docx`. Si lo prefieres, puedes adaptar `app.py` para usar una plantilla DOCX fija con `docxtpl`.

## Cómo ejecutar en Windows (ejemplo)
1) Copia esta carpeta a: `G:\Mi unidad\01_DISPOSITIVOS\02_DOBACK 2.0\00_INFO GENERAL\02-SOFTWARES\GENERADOR INFORMES`

2) Abre *PowerShell* o *CMD* y escribe:
```
cd "G:\Mi unidad\01_DISPOSITIVOS\02_DOBACK 2.0\00_INFO GENERAL\02-SOFTWARES\GENERADOR INFORMES"

# (opcional) crea entorno virtual
python -m venv .venv
# actívalo:
# PowerShell
.\.venv\Scripts\Activate.ps1
# CMD clásico
.\.venv\Scripts\activate.bat

# instala dependencias
pip install -r requirements.txt

# lanza la app
streamlit run app.py
```

## Formato de CSV
La app intenta autodetectar columnas, pero puedes mapearlas manualmente. Se recomiendan nombres como:
- `time` / `timestamp` / `fecha` (columna de tiempo)
- `stability_index` (índice de estabilidad)
- `roll_deg` (inclinación lateral)
- `pitch_deg` (inclinación frontal)
- `yaw_rate_deg_s` (velocidad angular)

Si el tiempo está en milisegundos UNIX, la app lo reconocerá automáticamente al intentar convertir el campo.

---

**Sugerencias futuras**
- Cargar la “plantilla de informe” corporativa y volcar datos/figuras en posiciones concretas.
- Incorporar selección de segmentos/puntos manualmente en la UI para destacarlos en el informe.
