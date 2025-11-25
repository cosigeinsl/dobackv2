# 🎯 Actualización: Sistema de Categorización por Riesgo

## Versión 2.0.2 - Cambio Importante

### ✨ **Cambio Principal**

Se ha reemplazado el sistema de **4 categorías descriptivas** por un sistema de **3 categorías por nivel de riesgo** basado en criterios objetivos de índice de estabilidad (SI) y duración.

---

## 📊 **Nuevas Categorías** (v2.0.2)

### 🟢 **1. LEVE**

**Criterios**:
- Índice de estabilidad (SI) entre **50% y 70%**
- Duración: más de 1 segundo por debajo de 70%
- Estado transitorio breve con recuperación automática

**Características**:
- ✅ Situación normal de conducción
- ✅ Maniobras típicas (curvas suaves, correcciones menores)
- ✅ No requiere acción correctiva
- ✅ Sirve como referencia de límites operacionales seguros

**Ejemplo**: Curva ligera, apoyo momentáneo en corrección de dirección

---

### 🟡 **2. MODERADO**

**Criterios**:
- Índice de estabilidad (SI) entre **30% y 50%**
- Duración: más de 1 segundo en ese rango
- Requiere atención, pero no es crítico

**Características**:
- ⚠️ Evento significativo
- ⚠️ Estabilidad comprometida
- ⚠️ Requiere anticipación en zonas críticas
- ⚠️ Recomendar moderación de velocidad

**Ejemplo**: Curva pronunciada con bache, maniobra evasiva moderada

---

### 🔴 **3. GRAVE**

**Criterios**:
- Índice de estabilidad (SI) **por debajo de 30%**
- **O** índice **< 60% mantenido por más de 4 segundos**
- Riesgo muy alto de vuelco

**Características**:
- 🚨 Situación crítica
- 🚨 Vehículo cerca del límite de vuelco
- 🚨 Requiere acción correctiva inmediata
- 🚨 Combinación peligrosa de baja estabilidad + inclinación

**Ejemplo**: Curva rápida con pérdida de adherencia, maniobra de emergencia

---

## 🔄 **Comparación: Antes vs Ahora**

### **ANTES** (v2.0.0 - v2.0.1):

4 categorías descriptivas:
1. ✅ Curva a alta velocidad (alto esfuerzo lateral)
2. ✅ ZIG-ZAG (oscilaciones con inversiones de apoyo)
3. ✅ Recuperación de estabilidad
4. ✅ Combinación de maniobra y bache / curva suave

**Problema**: Descriptivo pero subjetivo, no cuantificable

### **AHORA** (v2.0.2):

3 categorías por riesgo:
1. 🟢 **LEVE** (SI: 50-70%)
2. 🟡 **MODERADO** (SI: 30-50%)
3. 🔴 **GRAVE** (SI < 30% o < 60% × 4s)

**Ventaja**: Objetivas, cuantificables, basadas en física del vehículo

---

## 🎨 **Visualización en la Aplicación**

### **Tabla de Eventos**

La columna "Categoría" ahora muestra:

```
┌────────────────────────────────────────────────────┐
│ ID  │ SI mín  │  Categoría  │  Descripción        │
├────────────────────────────────────────────────────┤
│ #1  │  23.5%  │ 🔴 Grave    │ Índice crítico...   │
│ #2  │  42.1%  │ 🟡 Moderado │ Índice 30-50%...    │
│ #3  │  65.8%  │ 🟢 Leve     │ Estado transitorio..│
└────────────────────────────────────────────────────┘
```

**Leyenda visible**:
> 💡 **Tip**: Las categorías indican el nivel de riesgo:  
> 🟢 **Leve** (SI: 50-70%), 🟡 **Moderado** (SI: 30-50%), 🔴 **Grave** (SI < 30% o < 60% por > 4s)

---

## 📝 **Informes Word**

### **Interpretación Técnica Adaptada**

Ahora cada evento tiene un análisis específico según su categoría:

#### **🔴 GRAVE**:
> *"Situación crítica con SI descendiendo hasta X%. La carrocería alcanzó una inclinación lateral de Y°... Este nivel de estabilidad indica que el vehículo estaba muy cerca del límite de vuelco. Se requiere acción correctiva inmediata..."*

#### **🟡 MODERADO**:
> *"Evento significativo con SI en rango X%. Aunque el vehículo mantuvo margen de seguridad, el evento requiere atención. Se recomienda anticipar estas situaciones y moderar la velocidad..."*

#### **🟢 LEVE**:
> *"Evento transitorio con SI descendiendo a X%. El sistema mostró comportamiento estable con recuperación natural. Representa una situación normal de conducción... No requiere acción correctiva."*

---

## 🔧 **Cambios Técnicos**

### **Archivos Modificados**:

1. ✅ `doback_detection.py`:
   - Nueva función: `clasificar_evento_por_riesgo()`
   - Antigua función mantenida como deprecada (compatibilidad)
   - Cálculo de tiempos bajo diferentes umbrales

2. ✅ `app_doback_v2.py`:
   - Importación actualizada
   - Caption informativo con leyenda de categorías
   - Descripción de categoría almacenada en evento

3. ✅ `doback_comments.py`:
   - Interpretación técnica adaptada por riesgo
   - Comentarios específicos para cada nivel
   - Emojis para mejor visualización

4. ✅ `CHANGELOG.md`:
   - Versión 2.0.2 con cambios documentados

---

## 📊 **Ejemplo de Clasificación**

### **Evento 1**:
- **SI mínimo**: 25%
- **Duración < 30%**: 2.3 segundos
- **Clasificación**: 🔴 **GRAVE**
- **Razón**: SI < 30% (criterio crítico)

### **Evento 2**:
- **SI mínimo**: 58%
- **Duración < 60%**: 5.1 segundos
- **Clasificación**: 🔴 **GRAVE**
- **Razón**: SI < 60% durante > 4s (criterio temporal)

### **Evento 3**:
- **SI mínimo**: 42%
- **Duración < 50%**: 1.8 segundos
- **Clasificación**: 🟡 **MODERADO**
- **Razón**: SI entre 30-50% por > 1s

### **Evento 4**:
- **SI mínimo**: 63%
- **Duración < 70%**: 1.2 segundos
- **Clasificación**: 🟢 **LEVE**
- **Razón**: SI entre 50-70% por > 1s

---

## 🚀 **Para Aplicar los Cambios**

### **La aplicación ya está actualizada**:

1. **Recarga** la página en tu navegador (F5 o Ctrl+R)
2. Sube un archivo con datos
3. Verás las **nuevas categorías** en la tabla de eventos
4. Los **emojis** indican visualmente el nivel de riesgo
5. Al generar un **informe**, los comentarios reflejarán el nivel de riesgo

---

## ✅ **Ventajas del Nuevo Sistema**

| Aspecto | Sistema Antiguo | Sistema Nuevo |
|---------|----------------|---------------|
| **Base** | Descriptivo/subjetivo | Cuantitativo/objetivo |
| **Categorías** | 4 (difuso) | 3 (claro) |
| **Criterios** | Heurísticas complejas | SI + duración |
| **Priorización** | Difícil | Inmediata (color) |
| **Acción** | No clara | Clara por nivel |
| **Comunicación** | Técnica | Universal |

---

## 📚 **Documentación Actualizada**

- ✅ `CHANGELOG.md` → Versión 2.0.2
- ✅ `ACTUALIZACION_CATEGORIAS_RIESGO.md` → Este archivo
- ✅ Comentarios en código con docstrings

---

**Versión**: 2.0.2  
**Fecha**: 27 de octubre de 2025  
**Estado**: ✅ Completado y probado  
**Compatibilidad**: Mantiene función antigua (deprecada)

