# ✅ MEJORAS DE SUBCATEGORIZACIÓN DE EVENTOS - 16 de Enero 2026

## 📊 RESUMEN

Se han implementado mejoras significativas en la subcategorización y detalle de eventos de estabilidad para proporcionar información más rica y específica por tipo de evento.

---

## 🎯 MEJORAS IMPLEMENTADAS

### 1. ✅ Detalles Específicos por Tipo de Evento

Cada tipo de evento ahora incluye información específica en el campo `details.eventSpecifics`:

#### **DERIVA_PELIGROSA**
```json
{
  "deriva": {
    "gx": 45.5,              // Velocidad angular lateral (°/s)
    "gy": 12.3,              // Velocidad angular de roll (°/s)
    "gz": 5.2,               // Velocidad angular vertical (°/s)
    "roll": 8.5,             // Inclinación lateral (grados)
    "angular_velocity": 52.3, // Velocidad angular total (°/s)
    "magnitud": "severa"     // extrema/severa/moderada
  }
}
```

#### **RIESGO_VUELCO_FRONTAL / VUELCO_FRONTAL_CRITICO**
```json
{
  "vuelco_frontal": {
    "sif": 0.15,             // Índice de estabilidad frontal
    "si": 0.25,              // Índice de estabilidad general
    "pitch": 5.2,            // Inclinación frontal (grados)
    "longitudinal_accel": -4.5, // Aceleración longitudinal (m/s²)
    "vertical_accel": 8.2,   // Aceleración vertical (m/s²)
    "diferencia_si_sif": 0.10, // Diferencia SI - SIF
    "riesgo": "alto"         // critico/alto
  }
}
```

#### **ACELERACION_SEVERA / ACELERACION_FUERTE**
```json
{
  "aceleracion": {
    "longitudinal_accel": 6.2,  // m/s²
    "vertical_accel": 10.5,      // m/s²
    "pitch": -3.5,               // Inclinación hacia atrás (grados)
    "magnitud": "severa",        // severa/fuerte
    "umbral_superado": 3.2       // Cuánto supera el umbral (m/s²)
  }
}
```

#### **FRENADA_SEVERA / FRENADA_BRUSCA**
```json
{
  "frenada": {
    "longitudinal_accel": -6.5,  // m/s² (negativo)
    "vertical_accel": 8.8,        // m/s²
    "pitch": 4.2,                 // Inclinación hacia adelante (grados)
    "magnitud": "severa",         // severa/brusca
    "umbral_superado": 3.5,       // Cuánto supera el umbral (m/s²)
    "con_emergencia": true        // Si el rotativo estaba activo
  }
}
```

#### **ZONA_INESTABLE**
```json
{
  "inestabilidad": {
    "gz": 1200,                  // Alta variación vertical (°/s)
    "angular_velocity": 1250,    // Velocidad angular total (°/s)
    "roll": 6.5,                 // Inclinación lateral (grados)
    "pitch": 3.2,                // Inclinación frontal (grados)
    "variacion_total": 1250      // Variación total calculada
  }
}
```

#### **RIESGO_VUELCO**
```json
{
  "riesgo_vuelco": {
    "si": 0.25,                  // Índice de estabilidad
    "roll": 12.5,                // Inclinación lateral (grados)
    "gx": 35.2,                  // Velocidad angular lateral (°/s)
    "gy": 28.5,                  // Velocidad angular de roll (°/s)
    "lateral_accel": 4.5,        // Aceleración lateral (m/s²)
    "angular_velocity": 45.2,    // Velocidad angular total (°/s)
    "inclinacion": "alta"        // extrema/alta/moderada
  }
}
```

#### **VUELCO_INMINENTE**
```json
{
  "vuelco_inminente": {
    "si": 0.08,                  // Índice de estabilidad crítico
    "roll": 18.5,                // Inclinación lateral extrema (grados)
    "gx": 55.2,                  // Velocidad angular lateral alta (°/s)
    "lateral_accel": 6.8,        // Aceleración lateral (m/s²)
    "angular_velocity": 65.5,    // Velocidad angular total (°/s)
    "critico": "alto"            // extremo/alto
  }
}
```

---

### 2. ✅ Subcategorización con Dirección

Los eventos de curva/deriva ahora incluyen la dirección en el tipo:

- `DERIVA_PELIGROSA_DERECHA` - Deriva peligrosa hacia la derecha
- `DERIVA_PELIGROSA_IZQUIERDA` - Deriva peligrosa hacia la izquierda
- `CURVA_RAPIDA_DERECHA` - Curva rápida hacia la derecha
- `CURVA_RAPIDA_IZQUIERDA` - Curva rápida hacia la izquierda

**Ejemplo de tipo combinado:**
```
DERIVA_PELIGROSA_DERECHA,RIESGO_VUELCO_FRONTAL,ACELERACION_SEVERA
```

---

### 3. ✅ Información Contextual Adicional

Todos los eventos ahora incluyen información contextual en `eventSpecifics`:

```json
{
  "turn_direction": "derecha",      // Dirección de la maniobra
  "speed": 65,                      // Velocidad (km/h)
  "rotativo_on": false,             // Si el rotativo estaba activo
  "angular_velocity": 52.3,        // Velocidad angular total (°/s)
  "lateral_accel": 3.2,            // Aceleración lateral (m/s²)
  "longitudinal_accel": -4.5,       // Aceleración longitudinal (m/s²)
  "vertical_accel": 8.2            // Aceleración vertical (m/s²)
}
```

---

## 📋 CAMPOS REQUERIDOS POR TIPO

| Tipo de Evento | Campos Requeridos | Campos Recomendados |
|----------------|-------------------|---------------------|
| **DERIVA_PELIGROSA** | `gx`, `angular_velocity`, `turn_direction` | `lateral_accel`, `speed`, `roll`, `gy`, `gz` |
| **RIESGO_VUELCO_FRONTAL** | `sif`, `si`, `turn_direction`, `longitudinal_accel` | `vertical_accel`, `speed`, `ay`, `pitch` |
| **VUELCO_FRONTAL_CRITICO** | `sif`, `si`, `longitudinal_accel`, `speed` | `vertical_accel`, `pitch`, `ay`, `turn_direction` |
| **ACELERACION** | `longitudinal_accel`, `ay`, `speed`, `turn_direction` | `vertical_accel`, `pitch`, `angular_velocity` |
| **FRENADA** | `longitudinal_accel`, `ay`, `speed`, `turn_direction` | `vertical_accel`, `pitch`, `angular_velocity`, `rotativoState` |
| **ZONA_INESTABLE** | `gz`, `angular_velocity`, `vertical_accel` | `lateral_accel`, `longitudinal_accel`, `roll`, `pitch`, `turn_direction` |
| **RIESGO_VUELCO** | `si`, `turn_direction`, `lateral_accel`, `angular_velocity` | `roll`, `gx`, `gy`, `speed`, `vertical_accel` |
| **VUELCO_INMINENTE** | `si`, `roll`, `gx`, `turn_direction`, `lateral_accel` | `angular_velocity`, `speed`, `vertical_accel`, `gy` |

---

## 🎯 BENEFICIOS

1. **Información más rica**: Cada evento incluye detalles específicos de su tipo
2. **Mejor análisis**: Los campos específicos permiten análisis más detallados
3. **Subcategorización clara**: Dirección explícita en tipos de curva/deriva
4. **Contexto completo**: Información contextual siempre disponible
5. **Magnitud cuantificada**: Umbrales superados y magnitudes calculadas

---

## 📝 NOTAS TÉCNICAS

- Los campos específicos se agregan automáticamente según el tipo de evento detectado
- La subcategorización con dirección solo se aplica a eventos de curva/deriva
- Todos los campos están en unidades estándar (m/s², °/s, grados, km/h)
- La información contextual está siempre presente en `eventSpecifics`

---

**Fecha de implementación**: 2026-01-16  
**Archivo modificado**: `backend/src/services/EventDetectorWithGPS.ts`
