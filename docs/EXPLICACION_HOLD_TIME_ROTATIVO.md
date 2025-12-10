# ⏱️ Explicación: Hold Time del Rotativo

**Fecha:** 2025-12-09  
**Objetivo:** Explicar qué es el "hold time" y por qué es necesario

---

## 🤔 ¿Qué es el Hold Time?

El **hold time** (tiempo de retención) es un mecanismo para **evitar cambios muy rápidos** en el estado del rotativo que pueden ser **ruido** o **errores de medición**.

### **Concepto Simple:**
Si el rotativo cambia de estado, **no se acepta el cambio inmediatamente**. Se mantiene el estado anterior durante un período de tiempo (hold time) antes de aceptar el nuevo estado.

---

## 📊 Ejemplo Práctico

### **Escenario Real:**
```
09:28:05 → Rotativo OFF (estado: 0)
09:28:06 → Rotativo ON (estado: 1)  ← Cambio detectado
09:28:07 → Rotativo OFF (estado: 0) ← ¿Es real o es ruido?
09:28:08 → Rotativo ON (estado: 1)  ← ¿Es real o es ruido?
```

### **Sin Hold Time (❌ Problema):**
- El sistema detectaría: OFF → ON → OFF → ON en 3 segundos
- Esto generaría cambios constantes de clave (REGRESO → EMERGENCIA → REGRESO → EMERGENCIA)
- **Resultado:** Segmentos muy cortos, ruido, datos inconsistentes

### **Con Hold Time (✅ Solución):**
- Cuando el rotativo cambia a ON, se mantiene ON durante **15 minutos**
- Aunque haya mediciones que digan OFF, se ignora hasta que pasen 15 minutos
- **Resultado:** Estados estables, sin ruido, datos consistentes

---

## ⏱️ Valores de Hold Time

### **Rotativo ON → OFF:**
- **Hold time:** 15 minutos (900 segundos)
- **Significado:** Si el rotativo se enciende, se mantiene encendido durante 15 minutos, incluso si hay mediciones que dicen que está apagado

### **Rotativo OFF → ON:**
- **Hold time:** 12 horas (43,200 segundos)
- **Significado:** Si el rotativo se apaga, se mantiene apagado durante 12 horas, incluso si hay mediciones que dicen que está encendido

---

## 🔍 ¿Por qué Diferentes Hold Times?

### **Rotativo ON (15 minutos):**
- **Razón:** Cuando el rotativo se enciende, es para una emergencia/intervención
- **Duración típica:** Las intervenciones duran varios minutos
- **Ruido común:** Mediciones erróneas que dicen OFF durante la intervención
- **Solución:** Mantener ON durante 15 minutos evita que se apague por error

### **Rotativo OFF (12 horas):**
- **Razón:** Cuando el rotativo se apaga, el vehículo vuelve al parque
- **Duración típica:** El vehículo puede estar en parque durante horas
- **Ruido común:** Mediciones erróneas que dicen ON cuando está en parque
- **Solución:** Mantener OFF durante 12 horas evita que se encienda por error

---

## 💻 Cómo Funciona en el Código

### **Lógica:**
```typescript
// 1. Se detecta un cambio de estado
if (rotativo cambia de OFF a ON) {
    // 2. Se guarda el nuevo estado y timestamp
    lastRotativoState = { state: 1, timestamp: ahora };
}

// 3. Para cada punto GPS, se verifica:
const tiempoTranscurrido = ahora - lastRotativoState.timestamp;

if (tiempoTranscurrido < HOLD_TIME) {
    // ✅ Aún dentro del hold time → mantener estado anterior
    return lastRotativoState.state;
} else {
    // ✅ Pasó el hold time → aceptar nuevo estado
    return estadoActual;
}
```

### **Ejemplo con Datos Reales:**
```
09:28:06 → Rotativo cambia a ON
           lastRotativoState = { state: 1, timestamp: 09:28:06 }
           HOLD_TIME = 15 minutos = 900 segundos

09:28:07 → GPS punto (1 segundo después)
           tiempoTranscurrido = 1 segundo
           1 < 900 → ✅ Mantener ON (aunque medición diga OFF)

09:28:30 → GPS punto (24 segundos después)
           tiempoTranscurrido = 24 segundos
           24 < 900 → ✅ Mantener ON

09:43:06 → GPS punto (15 minutos después)
           tiempoTranscurrido = 900 segundos
           900 = 900 → ✅ Aceptar nuevo estado (si cambió)
```

---

## 🚨 Problema que Causaba la Falta de Clave 2

### **Antes (Hold Time de 30 segundos):**
```
09:28:06 → Rotativo ON
09:28:36 → Hold time expira (30 segundos)
09:28:37 → Si hay una medición OFF, se acepta
09:28:38 → Rotativo se considera OFF
09:28:39 → Vehículo en movimiento pero rotativo OFF → Clave 5 (REGRESO) ❌
```

**Resultado:** Clave 2 nunca se detectaba porque el hold time era demasiado corto.

### **Después (Hold Time de 15 minutos):**
```
09:28:06 → Rotativo ON
09:28:36 → Hold time aún activo (30 segundos < 15 minutos)
09:28:37 → Se mantiene ON (aunque haya medición OFF)
09:28:38 → Se mantiene ON
...
09:43:06 → Hold time expira (15 minutos)
09:43:07 → Ahora sí se acepta nuevo estado

Durante esos 15 minutos:
- Rotativo ON + Movimiento → Clave 2 (EMERGENCIA) ✅
- Rotativo ON + Parado → Clave 3 (INCENDIO) ✅
```

**Resultado:** Clave 2 se detecta correctamente durante los 15 minutos.

---

## 📋 Resumen

| Concepto | Valor | Significado |
|---------|-------|-------------|
| **Hold Time ON** | 15 minutos | Si el rotativo se enciende, se mantiene encendido durante 15 minutos |
| **Hold Time OFF** | 12 horas | Si el rotativo se apaga, se mantiene apagado durante 12 horas |
| **Propósito** | Evitar ruido | Filtrar cambios muy rápidos que son errores de medición |
| **Resultado** | Estados estables | Claves operativas más consistentes y realistas |

---

## ✅ Beneficios

1. **Estados estables:** Evita cambios constantes de clave
2. **Datos consistentes:** Filtra ruido de mediciones
3. **Claves realistas:** Refleja el comportamiento real del vehículo
4. **Menos segmentos cortos:** Evita segmentos de 1-2 segundos

---

**Archivos Relacionados:**
- `backend/src/routes/debug.ts` (líneas 421-450)
- `backend/src/services/OperationalKeyCalculator.ts` (líneas 482-489)

