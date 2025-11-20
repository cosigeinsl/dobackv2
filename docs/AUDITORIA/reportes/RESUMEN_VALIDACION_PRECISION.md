# 🔍 RESUMEN: Validación de Precisión de KPIs

**Fecha**: 2025-11-18  
**Objetivo**: Validar que los valores calculados por el sistema coinciden con los valores **REALES** desde los archivos originales

---

## 🎯 PREGUNTA FUNDAMENTAL

> **Si tuvieran un resumen real de km recorridos de ese mes, ¿sería igual a lo que calcula nuestro sistema?**

**Respuesta**: Esta es la validación que necesitamos hacer.

---

## 📋 SCRIPT DE VALIDACIÓN CREADO

**Archivo**: `backend/src/scripts/auditoria/validar-precision-kpis-desde-archivos.ts`

### Funcionalidad

1. **Busca archivos originales** en `backend/data/CMadrid/{vehiculo}/`
   - GPS: `GPS/GPS_DOBACK028_YYYYMMDD.txt`
   - Estabilidad: `estabilidad/ESTABILIDAD_DOBACK028_YYYYMMDD.txt`
   - Rotativo: `ROTATIVO/ROTATIVO_DOBACK028_YYYYMMDD.txt`

2. **Parsea archivos directamente** usando:
   - `parseGPSFile()` → Calcula distancia con Haversine
   - `parseStabilityFile()` → Detecta eventos (SI < 0.50)
   - `parseRotativoFile()` → Cuenta muestras ON

3. **Obtiene valores de BD**:
   - Distancia: `matchedDistance` de sesiones
   - Eventos: `stability_events`
   - Rotativo: `rotativo_measurements`

4. **Obtiene valores del sistema** (endpoints):
   - Llamada a `/api/kpis/summary`

5. **Compara y genera reporte**:
   - Diferencias entre archivos y BD
   - Diferencias entre archivos y sistema
   - Problemas detectados

---

## 🔍 VALIDACIONES ESPECÍFICAS

### 1. DISTANCIA TOTAL

**Comparación**:
- **Archivos GPS originales** → Distancia calculada con Haversine
- **Base de datos** → `matchedDistance` en sesiones
- **Sistema (endpoints)** → `/api/kpis/summary` → `km_total`

**Criterio de éxito**: Diferencia < 5%

**Si no coincide**:
- ❌ Filtros demasiado restrictivos (perdiendo datos válidos)
- ❌ Procesamiento incorrecto de archivos
- ❌ Pérdida de datos en la carga

---

### 2. EVENTOS DE ESTABILIDAD

**Comparación**:
- **Archivos de estabilidad originales** → Eventos detectados (SI < 0.50)
- **Base de datos** → `stability_events`
- **Sistema (endpoints)** → `/api/kpis/summary` → `stability.total_incidents`

**Criterio de éxito**:
- ✅ Todos los eventos reales se detectan (no hay falsos negativos)
- ✅ Falsos positivos < 5%

**Si no coincide**:
- ❌ Eventos no detectados (falsos negativos)
- ❌ Eventos falsos generados (falsos positivos)
- ❌ Clasificación incorrecta por severidad

---

### 3. ROTATIVO

**Comparación**:
- **Archivos rotativo originales** → Muestras ON contadas
- **Base de datos** → `rotativo_measurements` con state = '1' o '2'
- **Sistema (endpoints)** → `/api/kpis/summary` → `rotativo_on_percentage`

**Criterio de éxito**: Diferencia < 10%

**Si no coincide**:
- ❌ Muestras perdidas en el procesamiento
- ❌ Muestras contadas incorrectamente
- ❌ Filtrado incorrecto (contando muestras en parque/taller)

---

## 🛠️ USO DEL SCRIPT

```bash
# Ejecutar validación
npx tsx backend/src/scripts/auditoria/validar-precision-kpis-desde-archivos.ts DOBACK028 2025-10-01 2025-10-31
```

**Requisitos**:
- Archivos originales en `backend/data/CMadrid/doback028/`
- Backend corriendo (para llamar a endpoints)
- Token de autenticación en `.env` (opcional): `AUDIT_TOKEN=...`

---

## 📊 REPORTE ESPERADO

El script generará:

1. **Valores desde archivos originales**:
   - Distancia: X.XX km
   - Eventos: X (Y graves, Z moderadas, W leves)
   - Rotativo ON: X horas (Y%)

2. **Valores desde base de datos**:
   - Distancia: X.XX km
   - Eventos: X
   - Rotativo ON: X horas

3. **Valores desde sistema (endpoints)**:
   - Distancia: X.XX km
   - Eventos: X
   - Rotativo: X%

4. **Diferencias**:
   - Distancia: ±X.XX km (±X.XX%)
   - Eventos: ±X eventos
   - Rotativo: ±X horas (±X.XX%)

5. **Problemas detectados**:
   - Lista de issues encontrados

---

## ✅ CRITERIOS DE ÉXITO

### Distancia
- ✅ Diferencia < 5% entre archivos y BD
- ✅ Diferencia < 5% entre archivos y sistema
- ✅ No hay segmentos de ruta perdidos significativos

### Eventos
- ✅ Todos los eventos reales se detectan
- ✅ Falsos positivos < 5%
- ✅ Clasificación por severidad correcta

### Rotativo
- ✅ Diferencia < 10% entre archivos y BD
- ✅ Diferencia < 10% entre archivos y sistema
- ✅ Solo se cuentan muestras durante tiempo fuera de parque

---

## 🚨 ACCIONES SI NO COINCIDEN

1. **Identificar la causa**:
   - ¿Filtros demasiado restrictivos?
   - ¿Procesamiento incorrecto de archivos?
   - ¿Pérdida de datos en la carga?

2. **Corregir el problema**:
   - Ajustar filtros si son demasiado restrictivos
   - Corregir procesamiento si hay errores
   - Re-procesar archivos si hay pérdida de datos

3. **Re-validar**:
   - Ejecutar validación nuevamente
   - Verificar que ahora coincide con la realidad

---

## 📝 NOTAS IMPORTANTES

### Archivos Originales

Los archivos originales deben estar en:
```
backend/data/CMadrid/{vehiculo}/
├── GPS/
│   └── GPS_DOBACK028_YYYYMMDD.txt
├── estabilidad/
│   └── ESTABILIDAD_DOBACK028_YYYYMMDD.txt
└── ROTATIVO/
    └── ROTATIVO_DOBACK028_YYYYMMDD.txt
```

Si los archivos no están en esta ubicación, el script no los encontrará.

### Autenticación

Para comparar con endpoints del sistema, el script necesita:
- Backend corriendo en `http://localhost:9998`
- Token de autenticación (opcional) en `.env`: `AUDIT_TOKEN=...`

Si no hay token, el script solo comparará archivos vs BD.

---

**Estado**: Script creado y listo para ejecutar. Pendiente de ejecución con archivos reales.

