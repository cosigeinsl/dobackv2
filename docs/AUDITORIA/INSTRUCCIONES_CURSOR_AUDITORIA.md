# 📋 INSTRUCCIONES PARA CURSOR - AUDITORÍA COMPLETA

**Fecha:** 2025-01-XX  
**Versión:** 2.1  
**Estado:** ⚠️ OBLIGATORIO Y NO NEGOCIABLE

---

## 🚨 MENSAJE PARA CURSOR

Cursor, te adjunto el documento:

**"PLAN DE AUDITORÍA COMPLETA - VERSIÓN 2.1 (Calidad ISO 9001/UNE 178104)"**

Este plan es **obligatorio y no negociable**.

### **REGLAS ABSOLUTAS:**

1. ✅ Toda la auditoría debe ejecutarse **exactamente** según estas fases (1 a 13)
2. ✅ **No se puede asumir nada** como correcto sin validarlo con datos crudos
3. ✅ **No se pueden usar** Excel, informes previos ni valores del frontend como referencia
4. ✅ Cualquier cálculo, KPI o flujo que no pase estas validaciones se considera **incorrecto hasta que se demuestre lo contrario**

### **OBJETIVO:**

Dejar la aplicación validada al **100%**, desde el parsing hasta la visualización y los informes, con todas las correcciones documentadas (antes/después, impacto y sesiones afectadas).

### **ENTREGABLES REQUERIDOS:**

A medida que avances, quiero que me entregues:

1. ✅ **Resultados fase por fase** (con conteos y errores/warnings)
2. ✅ **Scripts creados** (con formato JSON de salida según especificación)
3. ✅ **Correcciones propuestas** con el formato de antes/después

### **PROCESO DE REVISIÓN:**

Yo revisaré cada bloque y te iré dando:
- ✅ **OK** → Continuar con la siguiente fase
- ⚠️ **Ajustes** → Corregir y volver a validar

### **CRITERIO DE COMPLETITUD:**

**Hasta que todas las casillas del checklist final estén en ✅, consideramos la auditoría incompleta.**

---

## 📋 CHECKLIST DE ENTREGABLES POR FASE

### **FASE 1 - Parsing:**
- [ ] Script de validación de timestamps (duplicados, orden, gaps)
- [ ] Script de validación de SI (NaN, null, undefined)
- [ ] Script de validación de rebotes GPS (> 160 km/h)
- [ ] Reporte JSON con errores y warnings
- [ ] Correcciones propuestas (si las hay)

### **FASE 2 - Segmentos:**
- [ ] Script de validación de tiempo muerto
- [ ] Script de validación de coherencia lógica
- [ ] Script de validación de tiempos negativos
- [ ] Reporte JSON con errores y warnings
- [ ] Correcciones propuestas (si las hay)

### **FASE 3 - Eventos:**
- [ ] Script de validación de SI válido
- [ ] Script de validación de densidad mínima
- [ ] Reporte JSON con errores y warnings
- [ ] Correcciones propuestas (si las hay)

### **FASE 4 - Distancia:**
- [ ] Función única de cálculo de distancia
- [ ] Script de homogeneización de cálculos
- [ ] Comparación entre diferentes servicios
- [ ] Reporte JSON con discrepancias
- [ ] Correcciones propuestas (si las hay)

### **FASE 5 - Velocidad:**
- [ ] Script de validación con intervalo temporal
- [ ] Clasificación de confiabilidad (alta/media/inválida)
- [ ] Reporte JSON con errores y warnings
- [ ] Correcciones propuestas (si las hay)

### **FASE 6 - Tiempos:**
- [ ] Script de validación de tiempos negativos
- [ ] Reporte JSON con errores
- [ ] Correcciones propuestas (si las hay)

### **FASE 7 - Rotativo:**
- [ ] Script de separación conducción vs parado
- [ ] Detección de "Rotativo ON parado"
- [ ] Reporte JSON con métricas separadas
- [ ] Correcciones propuestas (si las hay)

### **FASE 8 - Eventos de Estabilidad:**
- [ ] Script de validación de densidad mínima
- [ ] Reporte JSON con sesiones inválidas
- [ ] Correcciones propuestas (si las hay)

### **FASE 9 - Puntos Negros:**
- [ ] Script de verificación de tolerancia espacial (15m o H3 nivel 12)
- [ ] Reporte JSON con configuración actual
- [ ] Correcciones propuestas (si las hay)

### **FASE 10 - Frontend:**
- [ ] Análisis de código frontend (búsqueda de cálculos)
- [ ] Lista de cálculos encontrados (deben ser 0)
- [ ] Correcciones propuestas (si las hay)

### **FASE 11 - End to End:**
- [ ] Script de comparación sesiones cargadas vs mostradas
- [ ] Reporte JSON con discrepancias
- [ ] Correcciones propuestas (si las hay)

### **FASE 12 - Correcciones:**
- [ ] Documentación de cada corrección (antes/después)
- [ ] Impacto de cada corrección (KPIs y sesiones afectadas)
- [ ] Reporte consolidado de correcciones

### **FASE 13 - Validación Final:**
- [ ] Script de validación de unidades
- [ ] Script de identificación de sesiones vacías
- [ ] Script de detección de eventos imposibles
- [ ] Reporte JSON completo
- [ ] Correcciones propuestas (si las hay)

---

## 🎯 ÁMBITO DE PRUEBA

### **Fase 1 - Validación Representativa (OBLIGATORIO):**
- ✅ Vehículos: DOBACK023, DOBACK027, DOBACK028
- ✅ Período: Mes completo (ej: octubre 2025)
- ✅ Validar todas las fases (1-13) sobre este conjunto
- ✅ Documentar todos los errores y correcciones

### **Fase 2 - Generalización:**
- ✅ Una vez validado el conjunto representativo, generalizar al resto
- ✅ Aplicar las mismas validaciones a todas las sesiones
- ✅ Comparar resultados con la fase 1

**❌ PROHIBIDO:** Probar "un día suelto" o "una sesión" y dar por válido todo el sistema.

---

## 📊 FORMATO DE SALIDA OBLIGATORIO

Todos los scripts deben generar salida en formato JSON con esta estructura:

```json
{
  "summary": {
    "totalChecked": 45,
    "valid": 38,
    "errors": 5,
    "warnings": 2,
    "sessionsChecked": ["session-1", "session-2", ...]
  },
  "errors": [
    {
      "fase": "FASE 1 - Parsing",
      "tipo": "TIMESTAMP_DUPLICADO",
      "descripcion": "Timestamp duplicado en línea 1234",
      "severidad": "ERROR",
      "sessionId": "session-1",
      "timestamp": "2025-10-15T10:30:00Z"
    }
  ],
  "warnings": [
    {
      "fase": "FASE 13 - Validación Final",
      "tipo": "EVENTO_IMPOSIBLE",
      "descripcion": "Evento de estabilidad sin velocidad GPS asociada",
      "sessionId": "session-2",
      "timestamp": "2025-10-15T11:00:00Z"
    }
  ],
  "metadata": {
    "fechaEjecucion": "2025-01-XXT12:00:00Z",
    "version": "2.1",
    "ambito": "vehiculos: DOBACK023,027,028 | periodo: 2025-10"
  }
}
```

---

## 🚨 SEVERIDAD DE ERRORES

### **ERROR → Bloquea KPI / Requiere Corrección:**
- Timestamps duplicados
- Tiempos negativos
- SI inválido (NaN, null, undefined)
- Tiempo muerto sin cubrir
- Segmentos incoherentes
- Unidades incorrectas
- Sesiones completamente vacías

**Acción:** Debe corregirse antes de considerar el KPI válido.

### **WARNING → Se Documenta, No Bloquea, Pero Se Informa:**
- Gaps temporales > 10 minutos
- Velocidad con confiabilidad media (intervalo 10-60s)
- Eventos imposibles (sin velocidad, clave 2 sin rotativo)
- Sesiones parcialmente vacías (sin GPS, sin rotativo, sin SI)
- Rotativo ON parado > 3 horas

**Acción:** Se documenta y se informa, pero no bloquea el KPI.

---

## ✅ CRITERIO DE COMPLETITUD

La auditoría se considera **COMPLETA** cuando:

- [ ] Todas las fases (1-13) validadas
- [ ] Todos los conteos cuadran
- [ ] Todos los scripts generan reportes JSON
- [ ] Todas las correcciones documentadas (antes/después)
- [ ] Todas las casillas del checklist final están en ✅
- [ ] Conjunto representativo validado y generalización completada

**Hasta que todas estas condiciones se cumplan, la auditoría está INCOMPLETA.**

---

**ESTE DOCUMENTO ES OBLIGATORIO Y NO NEGOCIABLE**

**CUALQUIER DESVIACIÓN REQUIERE CORRECCIÓN INMEDIATA**

