# 🚀 Guía Rápida - DOBACK v2.0

## ⚡ Inicio rápido (5 minutos)

### 1️⃣ Instalación

```bash
# Navegar al directorio del proyecto
cd /ruta/al/proyecto

# Instalar dependencias
pip install -r requirements_v2.txt

# Verificar instalación
python test_modulos.py
```

### 2️⃣ Iniciar aplicación

```bash
streamlit run app_doback_v2.py
```

Se abrirá automáticamente en tu navegador: `http://localhost:8501`

### 3️⃣ Flujo básico

```
┌─────────────────────────────────────────────────────────┐
│  1. CARGAR archivos (.txt o .csv)                       │
│     └─ Panel lateral → "Sube 1–5 archivos DOBACK"      │
├─────────────────────────────────────────────────────────┤
│  2. CONFIGURAR parámetros (opcional)                    │
│     ├─ Umbral SI: 0.30 (recomendado)                   │
│     ├─ Resampleo: 10 Hz                                │
│     └─ Suavizado: Media móvil, 1s                      │
├─────────────────────────────────────────────────────────┤
│  3. REVISAR eventos detectados                          │
│     └─ Tabla ordenable por SI mínimo                   │
├─────────────────────────────────────────────────────────┤
│  4. SELECCIONAR eventos (máx 4 por día)                 │
│     └─ Los más severos ya vienen preseleccionados      │
├─────────────────────────────────────────────────────────┤
│  5. COMPLETAR metadatos                                 │
│     ├─ Título, cliente, vehículo, autor                │
│     └─ Marcar CSV si quieres exportar métricas         │
├─────────────────────────────────────────────────────────┤
│  6. GENERAR informe                                     │
│     └─ Clic en "Generar y descargar informe"           │
└─────────────────────────────────────────────────────────┘
```

---

## 📋 Parámetros principales

### Umbral de SI
- **0.20-0.30**: Muy sensible (muchos eventos)
- **0.30-0.40**: Recomendado (eventos significativos)
- **0.40-0.50**: Conservador (solo eventos severos)

### Resampleo
- **None**: Mantener frecuencia original
- **10 Hz**: Recomendado para visualización
- **20 Hz**: Mayor detalle (archivos más pesados)

### Suavizado
- **Media móvil**: Recomendado (rápido y efectivo)
- **Savitzky-Golay**: Mejor preservación de picos
- **Ninguno**: Para análisis crítico sin filtrado

---

## 🎯 Casos de uso comunes

### Análisis estándar (1 día)
```
✓ 1 archivo DOBACK
✓ Umbral SI: 0.30
✓ Seleccionar 4 eventos más severos
✓ Generar informe
⏱️ Tiempo: ~1 minuto
```

### Análisis multi-día (3-5 días)
```
✓ 3-5 archivos DOBACK
✓ Umbral SI: 0.30
✓ Seleccionar 4 eventos por día
✓ Marcar exportar CSV
✓ Generar informe
⏱️ Tiempo: ~2-3 minutos
```

### Análisis exhaustivo (todos los eventos)
```
✓ Umbral SI: 0.50 (más permisivo)
✓ Duración mínima: 0.05s
✓ Exportar CSV con todas las métricas
✓ Análisis manual del CSV
⏱️ Tiempo: Variable según nº eventos
```

---

## 🔧 Configuración avanzada

### Umbrales personalizados

Expandir **"Umbrales avanzados"** en el sidebar:

| Parámetro | Valor por defecto | Descripción |
|-----------|-------------------|-------------|
| Roll crítico | 20° | Umbral para inclinación excesiva |
| ay curva rápida | 0.3g | Aceleración lateral mínima |
| Vel. angular brusca | 15°/s | Umbral para maniobra violenta |

### Ventanas de análisis

| Parámetro | Recomendado | Rango | Efecto |
|-----------|-------------|-------|--------|
| Ventana diagnóstico | 5 muestras | 1-20 | ±N alrededor del mínimo |
| Contexto informe | 20s | 5-60s | Segundos antes/después en gráficas |
| Ventana suavizado | 1.0s | 0.1-5.0s | Tamaño filtro temporal |

---

## ❓ Preguntas frecuentes

### ¿Cuántos archivos puedo cargar?
**1-5 archivos** simultáneamente. Cada archivo representa típicamente un día de recorrido.

### ¿Qué tamaño máximo de archivo?
Configurado en **200 MB**. Archivos típicos son 5-50 MB.

### ¿Qué pasa si mi archivo no tiene marcas de tiempo (HH:MM:SS)?
¡No hay problema! La aplicación **detecta automáticamente** la ausencia de marcas y:
- Usa la fecha/hora de inicio de la cabecera
- Genera timestamps automáticamente
- Asume **100 líneas por segundo** por defecto
- Puedes cambiar este valor en el sidebar: "Muestras/segundo (sin marcas de tiempo)"
- Te mostrará un mensaje informativo indicando que usó el modo automático

### ¿Por qué solo 4 eventos por día?
Para mantener informes concisos y enfocados en los eventos más relevantes. Si necesitas más, puedes:
- Exportar CSV con todos los eventos
- Generar múltiples informes con diferentes selecciones

### ¿Las gráficas salen en blanco y negro?
No, si **kaleido** está instalado, las gráficas son en **color** con la paleta consistente:
- 🟠 SI (naranja)
- 🔵 Roll (azul)
- 🔴 Pitch (rojo)
- 🟣 Yaw (morado)

Si kaleido falla, aparece una nota en el informe.

### ¿Puedo cambiar los umbrales después?
Sí, ajusta los umbrales en el sidebar y los eventos se recalculan automáticamente.

---

## 🐛 Soluciones rápidas

### "No se encontró la cabecera"
```
❌ Problema: Archivo sin línea "ax; ay; ..."
✅ Solución: Verifica formato del archivo
```

### "kaleido no funciona"
```bash
pip uninstall kaleido
pip install kaleido --upgrade
```

### "No se detectan eventos"
```
❌ Problema: Umbral muy bajo
✅ Solución: Aumentar umbral SI (ej. 0.30 → 0.40)
```

### App muy lenta
```
✅ Reducir "Máx. puntos a dibujar" (6000 → 3000)
✅ Aumentar resampleo (10 Hz → 5 Hz)
✅ Reducir ventana de suavizado (1.0s → 0.5s)
```

---

## 📞 Soporte

**Verificación del sistema**:
```bash
python test_modulos.py
```

**Logs de Streamlit**:
Revisa la terminal donde ejecutaste `streamlit run` para ver errores detallados.

**Archivos temporales**:
Las imágenes se guardan en `tmp_report/`. Puedes eliminar este directorio manualmente si es necesario.

---

## 📚 Recursos adicionales

- **README_v2.md**: Documentación completa
- **CHANGELOG.md**: Historial de versiones
- **test_modulos.py**: Verificación de sistema

---

**¡Listo para analizar! 🚀**

Para iniciar: `streamlit run app_doback_v2.py`


