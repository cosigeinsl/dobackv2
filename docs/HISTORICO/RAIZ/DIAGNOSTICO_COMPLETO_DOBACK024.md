# 🔍 Diagnóstico Completo: DOBACK024 - 20/11/2025

## 📁 Fase 1: Archivos Raw Localizados

### Ubicación
```
backend/data/datosDoback/CMadrid/doback024/
├── ROTATIVO/ROTATIVO_DOBACK024_20251120.txt
├── GPS/GPS_DOBACK024_20251120.txt
└── estabilidad/ESTABILIDAD_DOBACK024_20251120.txt
```

### Contenido de Archivos

#### ROTATIVO_DOBACK024_20251120.txt
- ✅ **Total de líneas**: 16,235 mediciones
- ✅ **Rotativo ON (estado 1 o 2)**: 7,429 mediciones (45.8%)
- ✅ **Rotativo OFF (estado 0)**: 8,806 mediciones (54.2%)
- ✅ **Formato correcto**: `DD/MM/YYYY HH:MM:SS;Estado;`
- ✅ **Primera medición**: 20/11/2025 09:19:47
- ✅ **Rotativo encendido desde**: 09:30:00 (confirmado)

**Ejemplo de datos**:
```
20/11/2025 09:30:00;1;  ← Rotativo ON
20/11/2025 09:30:01;1;
20/11/2025 09:30:02;1;
...
```

#### GPS_DOBACK024_20251120.txt
- ⚠️ **Primeras líneas**: Campos vacíos (sin coordenadas)
- ✅ **Datos válidos desde**: 09:20:39 con coordenadas (40.534°N, -3.617°W)
- ✅ **Formato**: `Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad`

**Ejemplo de datos válidos**:
```
20/11/2025 09:20:39;20/11/2025;08:20:39;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;
```

## 🔄 Fase 2: Flujo de Procesamiento

### Proceso Automático (`/api/upload/process-all-cmadrid`)

1. **Escaneo de archivos**:
   - Lee `backend/data/datosDoback/CMadrid/`
   - Agrupa archivos por vehículo y fecha
   - Formato esperado: `TIPO_VEHICULOID_YYYYMMDD.txt`

2. **Procesamiento con `UnifiedFileProcessorV2`**:
   - Parsea cada archivo (ESTABILIDAD, GPS, ROTATIVO)
   - Correlaciona mediciones por timestamp
   - Crea sesiones en la base de datos
   - Guarda mediciones (GPS, Estabilidad, Rotativo)

3. **Post-procesamiento con `UploadPostProcessor`**:
   - ✅ Genera eventos de estabilidad
   - ✅ **Genera segmentos operacionales** ← CLAVE
   - ✅ Detecta eventos de geocercas
   - ✅ Calcula distancia total

### Generación de Segmentos Operacionales

**Función clave**: `generateOperationalSegments(sessionId)` en `OperationalKeyCalculator.ts`

**Lógica de determinación de claves**:

```typescript
// Clave 0: TALLER - Parado en taller sin rotativo
if (enTaller && !moving && rotativoState !== 1) → Clave 0

// Clave 1: PARQUE - Dentro del parque
if (enParque) → Clave 1

// Clave 2: EMERGENCIA - Movimiento con rotativo ON
if (rotativoState > 0 && moving) → Clave 2

// Clave 3: INCENDIO - Parado con rotativo ON
if (rotativoState > 0 && !moving) → Clave 3

// Clave 5: REGRESO - Fuera de parque sin rotativo
if (!enParque && rotativoState === 0) → Clave 5
```

**Umbrales importantes**:
- Velocidad mínima para "movimiento": 5 km/h
- Distancia mínima para "movimiento": 50 metros
- Tiempo de retención de estado rotativo ON: 5 minutos
- Tiempo de retención de estado rotativo OFF: 12 horas

## 🎯 Fase 3: Cálculo de KPIs

### Backend (`backend/src/routes/kpis.ts`)

```typescript
// Consulta de segmentos operacionales
const segmentos = await prisma.operational_state_segments.findMany({
    where: { sessionId: { in: sessionIds } }
});

// Suma de duraciones por clave
const durations = [0, 0, 0, 0, 0, 0];
segmentos.forEach(seg => {
    durations[seg.clave] += seg.durationSeconds;
});

// Cálculo de % rotativo
const tiempoConRotativo = durations[2] + durations[3]; // Claves 2 y 3
const tiempoFueraParque = durations[2] + durations[3] + durations[5]; // 2, 3 y 5
const rotativoPercentage = tiempoFueraParque > 0 
    ? (tiempoConRotativo / tiempoFueraParque) * 100 
    : 0;
```

### Frontend (`frontend/src/hooks/useKPIs.ts`)

- Consume el endpoint `/api/kpis/summary`
- Filtra por `organizationId` y rango de fechas
- Cachea resultados en el estado de React

## ❓ Fase 4: Diagnóstico del Problema

### Síntomas Reportados

1. **Subida masiva manual** (Upload): 
   - ✅ 51.4% rotativo activo
   - ✅ Clave 2: 53 minutos
   - ✅ Clave 3: 59 minutos
   - ✅ Clave 5: 1h 46min

2. **Ingesta automática** (CMadrid):
   - ❌ 0% rotativo activo
   - ❌ Todas las claves a 0

### Hipótesis de Causa Raíz

#### Hipótesis 1: Archivos No Procesados
**Probabilidad**: ⭐⭐⭐⭐⭐ (ALTA)

- Los archivos existen en `backend/data/datosDoback/CMadrid/doback024/`
- ¿Se ha ejecutado `/api/upload/process-all-cmadrid` desde el 20/11?
- **Verificación**: Consultar BD para ver si existen sesiones del 20/11

#### Hipótesis 2: Sesiones Creadas pero Sin Segmentos
**Probabilidad**: ⭐⭐⭐⭐ (MEDIA-ALTA)

- `UnifiedFileProcessorV2` creó las sesiones
- `UploadPostProcessor.process()` NO fue llamado o falló
- **Verificación**: Revisar tabla `operational_state_segments`

#### Hipótesis 3: Segmentos Creados pero Mal Calculados
**Probabilidad**: ⭐⭐ (BAJA)

- Los segmentos existen pero tienen duración 0
- Problema en `OperationalKeyCalculator`
- **Verificación**: Verificar `durationSeconds` en segmentos

#### Hipótesis 4: Filtro de Fechas Incorrecto
**Probabilidad**: ⭐⭐⭐ (MEDIA)

- Las sesiones tienen fecha incorrecta en BD
- El frontend filtra por fecha y no encuentra nada
- **Verificación**: Comparar `startTime` en BD vs fecha real

#### Hipótesis 5: OrganizationId Incorrecto
**Probabilidad**: ⭐⭐ (BAJA)

- Las sesiones se guardaron con organizationId diferente
- El frontend filtra por organizationId y no encuentra datos
- **Verificación**: Revisar `organizationId` en sesiones

## 🔧 Plan de Acción

### Paso 1: Verificar Existencia de Sesiones

```sql
SELECT id, "startTime", "endTime", "vehicleId", "organizationId", status
FROM "Session"
WHERE "vehicleId" = (SELECT id FROM "Vehicle" WHERE identifier = 'DOBACK024')
  AND "startTime" >= '2025-11-20 00:00:00'
  AND "startTime" < '2025-11-21 00:00:00';
```

**SI NO HAY SESIONES**:
- ➡️ Los archivos NO han sido procesados
- ➡️ Ejecutar `/api/upload/process-all-cmadrid`
- ➡️ FIN

**SI HAY SESIONES**:
- ➡️ Anotar los `id` de las sesiones
- ➡️ Continuar al Paso 2

### Paso 2: Verificar Mediciones de Rotativo

```sql
SELECT state, COUNT(*) as cantidad
FROM "RotativoMeasurement"
WHERE "sessionId" IN ('<session-id-1>', '<session-id-2>')
GROUP BY state;
```

**SI NO HAY MEDICIONES**:
- ➡️ Error en el parsing de ROTATIVO
- ➡️ Revisar `RobustRotativoParser.ts`
- ➡️ Reprocesar archivos

**SI HAY MEDICIONES CON state=1 o state=2**:
- ➡️ Los datos de rotativo SÍ están en BD
- ➡️ Continuar al Paso 3

### Paso 3: Verificar Segmentos Operacionales

```sql
SELECT clave, COUNT(*) as num, SUM("durationSeconds") as seg
FROM "operational_state_segments"
WHERE "sessionId" IN ('<session-id-1>', '<session-id-2>')
GROUP BY clave;
```

**SI NO HAY SEGMENTOS**:
- ➡️ `generateOperationalSegments()` NO se ejecutó
- ➡️ Ejecutar manualmente:
  ```typescript
  import { generateOperationalSegments } from './OperationalKeyCalculator';
  await generateOperationalSegments('<session-id>');
  ```
- ➡️ Verificar logs de `UploadPostProcessor`

**SI HAY SEGMENTOS CON clave=2 y clave=3 pero durationSeconds=0**:
- ➡️ Problema en la lógica de cálculo de duración
- ➡️ Revisar `OperationalKeyCalculator.ts`

**SI HAY SEGMENTOS CON durationSeconds > 0**:
- ➡️ Los datos SÍ están correctos en BD
- ➡️ Continuar al Paso 4

### Paso 4: Verificar Endpoint de KPIs

```bash
curl -X GET "http://localhost:9998/api/kpis/summary?from=2025-11-20&to=2025-11-21" \
  -H "Authorization: Bearer <token>"
```

**Verificar respuesta**:
- ¿Devuelve `activity.rotativo_on_percentage` > 0?
- ¿Las claves tienen `duration_seconds` > 0?

**SI EL ENDPOINT DEVUELVE 0%**:
- ➡️ Problema en la consulta SQL del endpoint
- ➡️ Revisar filtros en `backend/src/routes/kpis.ts`

**SI EL ENDPOINT DEVUELVE 51.4%**:
- ➡️ El backend SÍ funciona correctamente
- ➡️ Problema en el frontend
- ➡️ Revisar `useKPIs.ts` y `kpiService.ts`

### Paso 5: Verificar Frontend

**Abrir consola del navegador y buscar**:
- Log de `useKPIs`: ¿activity tiene datos?
- Log de `kpiService`: ¿Se recibe respuesta del backend?
- Network tab: ¿El request tiene filtros correctos?

## 📊 Scripts de Verificación

### Script SQL Completo
Ver: `backend/scripts/query-doback024-simple.sql`

### Script TypeScript de Auditoría
Ver: `backend/src/scripts/auditoria-doback024-20nov.ts`

## 🎓 Lecciones Aprendidas

1. **Ingesta automática vs manual**: 
   - Ambas usan `UnifiedFileProcessorV2`
   - Ambas deben llamar a `UploadPostProcessor`
   - Verificar que el post-procesamiento se ejecute en ambos flujos

2. **Flujo completo**:
   ```
   Archivos raw 
   → UnifiedFileProcessorV2 (parseo + guardado)
   → UploadPostProcessor (segmentos + eventos)
   → KPIs (cálculo)
   → Frontend (visualización)
   ```

3. **Puntos de fallo común**:
   - Post-procesamiento no ejecutado
   - Errores silenciosos en parsing
   - Filtros incorrectos en queries
   - OrganizationId inconsistente

## 🚀 Próximos Pasos

1. ✅ Ejecutar scripts de verificación
2. ⏳ Identificar punto exacto de fallo
3. ⏳ Aplicar corrección
4. ⏳ Reprocesar archivos si es necesario
5. ⏳ Validar que KPIs muestren 51.4%

---

**Fecha**: 2025-11-23
**Vehículo**: DOBACK024 (0696MXZ / 11.11)
**Día analizado**: 20/11/2025
**Esperado**: 51.4% rotativo activo
**Actual**: 0% rotativo activo (ingesta automática)

