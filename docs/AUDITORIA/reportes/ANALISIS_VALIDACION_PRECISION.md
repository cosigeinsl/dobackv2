# 🔍 ANÁLISIS: Validación de Precisión de KPIs

**Fecha**: 2025-11-18  
**Vehículo**: DOBACK028  
**Periodo**: 2025-10-01 a 2025-10-31

---

## 📊 RESULTADOS PRINCIPALES

### ✅ Archivos Encontrados
- **GPS**: 30 archivos
- **Estabilidad**: 29 archivos
- **Rotativo**: 30 archivos

### ⚠️ PROBLEMA CRÍTICO DETECTADO: Eventos

#### Desde Archivos Originales
- **Total**: 410 eventos
- **Graves**: 395 eventos (SI < 0.20)
- **Moderadas**: 0 eventos
- **Leves**: 15 eventos (0.20 ≤ SI < 0.50)

#### Desde Base de Datos
- **Total**: 34 eventos
- **Graves**: 0 eventos
- **Moderadas**: 0 eventos
- **Leves**: 34 eventos

#### Diferencia
- **Total**: 376 eventos de diferencia (410 - 34)
- **Graves**: 395 eventos graves detectados en archivos pero **0 en BD**

---

## 🔍 ANÁLISIS DEL PROBLEMA

### 1. Eventos No Detectados

**Problema**: El sistema está detectando **solo 34 eventos de 410 posibles** (8.3% de cobertura).

**Causas posibles**:
1. **Filtros demasiado restrictivos** en la detección de eventos
2. **Pérdida de datos** durante el procesamiento
3. **Eventos no guardados** en BD por validaciones estrictas
4. **Problemas de correlación GPS** (eventos sin GPS válido no se guardan)

### 2. Clasificación de Severidad Incorrecta

**Problema**: Los archivos muestran **395 eventos graves**, pero la BD muestra **0 graves**.

**Causas posibles**:
1. **Normalización incorrecta de SI** en la detección
2. **Umbrales de severidad diferentes** entre archivos y BD
3. **Eventos graves filtrados** por alguna validación

### 3. Distancia No Calculada

**Problema**: La distancia desde archivos GPS es **0.00 km**.

**Causa**: Los archivos GPS tienen **cabeceras inválidas** (30 archivos con error "Cabecera GPS inválida").

**Impacto**: No podemos validar la precisión de la distancia porque los archivos GPS no se pueden parsear correctamente.

---

## 🚨 ACCIONES REQUERIDAS

### 1. Investigar Por Qué No Se Detectan Eventos

**Pregunta clave**: ¿Por qué solo se detectan 34 eventos de 410 posibles?

**Validaciones a revisar**:
- ¿Se están filtrando eventos por falta de GPS?
- ¿Hay validaciones de SI que están descartando eventos?
- ¿El proceso de detección está funcionando correctamente?

### 2. Corregir Clasificación de Severidad

**Pregunta clave**: ¿Por qué 395 eventos graves en archivos se convierten en 0 graves en BD?

**Validaciones a revisar**:
- ¿La normalización de SI es correcta?
- ¿Los umbrales de severidad (0.20, 0.35, 0.50) se aplican correctamente?
- ¿Hay algún filtro que descarte eventos graves?

### 3. Corregir Parseo de Archivos GPS

**Pregunta clave**: ¿Por qué los archivos GPS tienen cabeceras inválidas?

**Validaciones a revisar**:
- ¿El formato de los archivos GPS es diferente al esperado?
- ¿Hay algún problema con el parser de GPS?
- ¿Los archivos están corruptos o en formato diferente?

---

## 📋 PRÓXIMOS PASOS

1. **Revisar el código de detección de eventos**:
   - `backend/src/services/eventDetector.ts`
   - Verificar filtros y validaciones

2. **Revisar el código de guardado de eventos**:
   - Verificar que todos los eventos detectados se guarden
   - Verificar validaciones que puedan descartar eventos

3. **Revisar el parseo de archivos GPS**:
   - Verificar formato de cabeceras
   - Corregir parser si es necesario

4. **Re-ejecutar validación** después de correcciones

---

## ✅ CONCLUSIÓN

**El sistema NO está detectando correctamente los eventos de estabilidad.**

- **Cobertura**: Solo 8.3% de eventos detectados (34 de 410)
- **Severidad**: 0 eventos graves en BD vs 395 en archivos
- **Distancia**: No se puede validar (archivos GPS no parseables)

**Esto confirma la preocupación del usuario**: Los KPIs pueden no estar reflejando la realidad.

---

**Estado**: Problemas críticos detectados. Requiere investigación y corrección inmediata.

