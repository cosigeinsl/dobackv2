# 🔍 ANÁLISIS EXHAUSTIVO DEL FLUJO COMPLETO - 2025-12-07

**Fecha de análisis:** 2026-01-22  
**Vehículo analizado:** DOBACK028 (41.11 BRP Rozas)  
**Fecha de datos:** 2025-12-07

## 📊 RESUMEN EJECUTIVO

Se realizó un análisis exhaustivo del flujo completo desde la subida de archivos hasta la visualización en el dashboard, identificando varias discrepancias críticas entre lo reportado en el log de subida y lo que realmente se guardó en la base de datos.

### Discrepancias Principales

1. **Sesiones:** Solo 2 sesiones en BD vs 3 reportadas en log (1 omitida como duplicado)
2. **Eventos:** 20,966 eventos en BD vs 29,889 reportados en log
3. **Clasificación:** La consulta del dashboard no filtraba eventos con SI > 0.50
4. **Graves:** 0 eventos graves en BD vs 35 reportados en log

## 🔍 ANÁLISIS DETALLADO

### 1. Sesiones

**Log de subida reportó:**
- 3 sesiones creadas
- 1 sesión omitida (duplicado)

**Base de datos contiene:**
- 2 sesiones:
  1. `07f877be-d190-4e11-b7ab-4cfa5933d331` - 2025-12-07T08:08:25.000Z
  2. `ca470084-524d-4421-ad5f-dac675e9ce51` - 2025-12-07T10:56:14.000Z

**Conclusión:** La tercera sesión fue omitida correctamente como duplicado según el log.

### 2. Eventos de Estabilidad

#### Por Severity Guardada en BD

| Severity | Cantidad |
|----------|----------|
| GRAVE | 0 |
| MODERADA | 78 |
| LEVE | 20,888 |
| **Total** | **20,966** |

#### Por Clasificación SI (Dashboard)

| Clasificación | Cantidad |
|---------------|----------|
| grave | 0 |
| moderada | 78 |
| leve | 272 |
| fuera_rango (SI > 0.50) | 20,616 |
| sin_si | 0 |
| **Total** | **20,966** |

### 3. Comparación con Log de Subida

| Métrica | Log de Subida | Base de Datos | Dashboard |
|---------|---------------|---------------|-----------|
| **Total eventos** | 29,889 | 20,966 | 329 |
| **Graves** | 35 | 0 | 0 |
| **Moderadas** | 163 | 78 | 64 |
| **Leves** | 29,691 | 20,888 | 265 |

### 4. Análisis de Discrepancias

#### 4.1 Eventos Faltantes

**Diferencia:** 29,889 - 20,966 = **8,923 eventos faltantes**

**Posibles causas:**
1. La tercera sesión omitida contenía eventos que no se guardaron
2. Eventos descartados durante el procesamiento
3. Eventos con SI > 0.50 que no deberían guardarse como eventos

#### 4.2 Eventos Graves

**Problema crítico:** El log reportó 35 eventos graves, pero en BD hay 0.

**Análisis:**
- Todos los eventos guardados tienen `severity = 'LEVE'` o `severity = 'MODERADA'`
- No hay eventos con `severity = 'GRAVE'` en BD
- Los eventos graves reportados en el log probablemente fueron reclasificados o no se guardaron

#### 4.3 Eventos con SI > 0.50

**Problema identificado:** 20,616 eventos tienen SI > 0.50 (fuera de rango)

**Análisis:**
- Estos eventos NO deberían contarse como incidencias según la lógica del sistema
- `KPIStabilityService.computeStability()` SÍ filtra estos eventos (línea 197-199)
- `UnifiedMetricsService.getStabilityMetrics()` NO los filtraba (CORREGIDO)

**Corrección aplicada:**
- Se agregó filtro `WHERE classified_severity IS NOT NULL` en `UnifiedMetricsService.getStabilityMetrics()`
- Ahora filtra correctamente eventos con SI > 0.50

#### 4.4 Discrepancia Dashboard vs BD

**Dashboard muestra:**
- Graves: 0
- Moderadas: 64
- Leves: 265
- Total: 329

**BD contiene (después de filtrar SI > 0.50):**
- Graves: 0
- Moderadas: 78
- Leves: 272
- Total: 350

**Diferencia:** 14 moderadas y 7 leves menos en el dashboard

**Posibles causas:**
1. Filtros adicionales en el frontend
2. Cache desactualizado
3. Diferencia en la lógica de clasificación

## 🔧 CORRECCIONES APLICADAS

### 1. Filtro de Eventos con SI > 0.50

**Archivo:** `backend/src/services/UnifiedMetricsService.ts`

**Cambio:**
- Se agregó filtro `WHERE classified_severity IS NOT NULL` para excluir eventos con SI > 0.50
- Se corrigió la lógica de clasificación para retornar `NULL` cuando SI > 0.50

**Antes:**
```sql
ELSE 'leve'  -- Eventos con SI > 0.50 se clasificaban como 'leve'
```

**Después:**
```sql
ELSE NULL  -- SI > 0.50: fuera de rango, no contar
```

Y en el SELECT:
```sql
WHERE classified_severity IS NOT NULL  -- Filtrar eventos con SI > 0.50
```

## 📋 RECOMENDACIONES

### 1. Investigar Eventos Graves Faltantes

**Acción:** Verificar por qué los 35 eventos graves reportados en el log no se guardaron en BD.

**Posibles causas a investigar:**
- ¿Fueron descartados durante el guardado?
- ¿Fueron reclasificados como moderadas/leves?
- ¿Hubo un error en el proceso de guardado?

### 2. Verificar Lógica de Guardado

**Acción:** Revisar el código de guardado de eventos para asegurar que:
- Todos los eventos detectados se guarden correctamente
- La severity se guarde correctamente según el SI
- No se descarten eventos graves sin justificación

### 3. Sincronizar Lógica de Clasificación

**Acción:** Asegurar que:
- `KPIStabilityService.computeStability()` y `UnifiedMetricsService.getStabilityMetrics()` usen la misma lógica
- Ambos filtren eventos con SI > 0.50
- Ambos usen los mismos umbrales de severidad

### 4. Revisar Sesión Omitida

**Acción:** Verificar si la sesión omitida como duplicado contenía eventos importantes que deberían haberse guardado.

### 5. Validar Cache

**Acción:** Verificar si el cache del dashboard está desactualizado y necesita invalidarse.

## 📊 MÉTRICAS FINALES

### Eventos Válidos (SI <= 0.50)

| Severidad | Cantidad |
|-----------|----------|
| Graves | 0 |
| Moderadas | 78 |
| Leves | 272 |
| **Total** | **350** |

### Eventos Filtrados (SI > 0.50)

- **Cantidad:** 20,616 eventos
- **Rango SI:** 0.51 - 1.00
- **SI promedio:** 0.81
- **Acción:** Correctamente filtrados (no se cuentan como incidencias)

## ✅ CONCLUSIÓN

El análisis reveló que:

1. **La mayoría de eventos tienen SI > 0.50** (20,616 de 20,966), lo cual es correcto filtrarlos
2. **Solo 350 eventos son válidos** (SI <= 0.50) para contar como incidencias
3. **No hay eventos graves en BD**, a pesar de que el log reportó 35
4. **La consulta del dashboard ahora filtra correctamente** eventos con SI > 0.50

**Próximos pasos:**
- Investigar por qué no se guardaron los eventos graves
- Verificar la lógica de guardado de eventos
- Validar que el dashboard muestre los valores correctos después de la corrección
