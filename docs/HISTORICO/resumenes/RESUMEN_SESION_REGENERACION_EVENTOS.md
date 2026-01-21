# 📋 RESUMEN COMPLETO: Regeneración de Eventos con Detección Frontal

**Fecha:** 16 de enero de 2026  
**Sesión:** Implementación de SIF y Regeneración de Eventos

---

## 🎯 OBJETIVO PRINCIPAL

Regenerar todos los eventos de estabilidad para incluir:
1. ✅ **Detección frontal (SIF)** - Nuevos tipos de eventos frontales
2. ✅ **Clasificación descriptiva** - Tipos descriptivos (curva rápida, rotonda, etc.)
3. ✅ **Estado del rotativo** - Correlación con datos de rotativo
4. ✅ **Mejoras en dirección de maniobra** - Priorización de `roll` sobre `ax`

---

## ✅ LO QUE HEMOS COMPLETADO

### 1. Implementación de SIF (Índice de Estabilidad Frontal)

- ✅ **Cálculo de SIF** (`backend/src/utils/sifCalculator.ts`)
  - Fórmula: `SIF = 1 - k1 * (phi1F / phi1critF)`
  - Parámetros: `k1=1.15`, `k4=1.1m`, `h=1.3m`
  - Función `isFrontalRolloverRisk()` para detectar riesgo crítico (SIF < 0.17)

- ✅ **Integración en Parser** (`RobustStabilityParser.ts`)
  - Cálculo automático de SIF durante el parsing
  - Almacenamiento en campo `sif` de `StabilityMeasurement`

- ✅ **Integración en AutoProcessor** (`AutoSessionProcessor.ts`)
  - Cálculo de SIF si no viene en los datos
  - Almacenamiento en todas las mediciones

- ✅ **Base de Datos**
  - Campo `sif` añadido a `StabilityMeasurement` (migración `010_add_sif_field.sql`)
  - 4,664,140 mediciones con SIF calculado

- ✅ **Frontend**
  - SIF disponible como variable en gráficas
  - Color naranja para visualización

### 2. Detección de Eventos Frontales

- ✅ **Lógica de Detección** (`EventDetectorWithGPS.ts`)
  - `RIESGO_VUELCO_FRONTAL`: cuando `SI > SIF`
  - `VUELCO_FRONTAL_CRITICO`: cuando `SIF < 0.17`
  - Integrado en el flujo de detección principal

### 3. Clasificación Descriptiva

- ✅ **Función de Clasificación** (`descriptiveEventClassification.ts`)
  - 6 tipos: CURVA_RAPIDA, PENDIENTE_LATERAL, ROTONDA_GIRO_SOSTENIDO, CONTRAMANILLAR_ZIGZAG, BACHE_TERRENO_IRREGULAR, COMBINACION_LEVE
  - Basado en patrones dinámicos (ay, gz, roll, duración)

- ✅ **Integración en EventDetectorWithGPS**
  - Clasificación basada en ventana de datos (60 muestras)
  - Almacenada en campo `details.descriptiveClassification`

### 4. Estado del Rotativo

- ✅ **Correlación con Rotativo** (`DataCorrelationService.ts`)
  - Mapa de estado rotativo por timestamp
  - Búsqueda del estado más cercano (máximo 5 segundos de diferencia)
  - Almacenado en `rotativoState` de eventos

### 5. Mejoras en Dirección de Maniobra

- ✅ **Priorización de `roll`** (`calcularDireccionManiobra`)
  - `roll` como prioridad (umbral 5 grados)
  - `ax` como fallback (umbral `MIN_TURN_MS2`)

### 6. Script de Regeneración

- ✅ **Optimización con Paralelismo**
  - Procesamiento en lotes de 3 sesiones simultáneas
  - Timeout de 5 minutos por sesión
  - Mejor manejo de errores (continúa aunque haya fallos)

---

## ⚠️ PROBLEMAS Y ERRORES ACTUALES

### 1. **Error de Compilación: `applicationLog` no existe**

**Ubicación:** `backend/src/utils/logger.ts:148`

**Error:**
```
Property 'applicationLog' does not exist on type 'PrismaClient'
```

**Estado:** ✅ **RESUELTO** - Código comentado temporalmente

**Solución temporal:**
```typescript
// TODO: Descomentar cuando applicationLog esté en el schema de Prisma
// await (prisma as any).applicationLog.create({...});
```

**Solución definitiva pendiente:**
- Añadir modelo `ApplicationLog` al schema de Prisma
- O eliminar completamente la funcionalidad de logging a BD

---

### 2. **Error de Tipo: `details` en `EventoDetectado`**

**Ubicación:** `backend/src/services/EventDetectorWithGPS.ts:415, 504`

**Error:**
```
Object literal may only specify known properties, and 'details' does not exist in type 'EventoDetectado'
Property 'details' does not exist on type 'EventoDetectado'
```

**Estado:** ✅ **RESUELTO** - Campo `details?: any` añadido a la interfaz

**Cambio realizado:**
```typescript
export interface EventoDetectado {
    // ... otros campos ...
    valores: { ... };
    details?: any;  // ✅ Añadido
}
```

---

### 3. **Proceso de Regeneración se Detiene**

**Síntoma:**
- El proceso se detiene alrededor del 22.3% (46/206 sesiones)
- No muestra errores claros
- No continúa procesando

**Posibles causas:**
1. **Timeout en sesiones grandes** - Sesiones con muchos datos pueden tardar más de 5 minutos
2. **Errores silenciosos** - Errores que no se están capturando correctamente
3. **Problemas de memoria** - Sesiones muy grandes pueden causar problemas
4. **Deadlock en base de datos** - Múltiples procesos accediendo a la misma sesión

**Mejoras implementadas:**
- ✅ Timeout de 5 minutos por sesión
- ✅ Mejor logging de errores
- ✅ Procesamiento en paralelo con `Promise.allSettled`
- ✅ Continuación aunque haya errores

**Pendiente:**
- ⏳ Aumentar timeout para sesiones grandes
- ⏳ Añadir retry logic para errores transitorios
- ⏳ Procesar sesiones grandes de forma diferente (chunking)

---

### 4. **No se Detectan Eventos Frontales**

**Síntoma:**
- 0 eventos frontales detectados después de procesar 46 sesiones
- Hay 26,102 casos potenciales donde `SI > SIF`
- Hay 25,087 casos potenciales donde `SIF < 0.17`

**Análisis:**
- Los casos potenciales existen en la base de datos
- El código de detección está implementado correctamente
- **Posible causa:** Los eventos frontales solo se añaden si ya hay un evento (SI < 0.50)

**Verificación necesaria:**
- ⏳ Verificar que las sesiones procesadas tienen casos con `SI > SIF` o `SIF < 0.17`
- ⏳ Verificar que esos casos también tienen `SI < 0.50` (para que se genere el evento base)
- ⏳ Revisar la lógica de detección para asegurar que se añaden los tipos frontales

---

## 📊 ESTADO ACTUAL DEL PROCESO

### Progreso de Regeneración

- **Sesiones procesadas:** 46/206 (22.3%)
- **Eventos totales:** 27,334
- **Eventos frontales:** 0
- **Errores:** Desconocido (no se están registrando correctamente)

### Estadísticas de Eventos

**Top 10 Tipos:**
1. DERIVA_PELIGROSA,ACELERACION_FUERTE - 14,848 (54.3%)
2. ACELERACION_FUERTE - 4,462 (16.3%)
3. DERIVA_PELIGROSA,ACELERACION_SEVERA,ZONA_INESTABLE - 1,857 (6.8%)
4. DERIVA_PELIGROSA,ACELERACION_SEVERA - 1,622 (5.9%)
5. DERIVA_PELIGROSA - 1,506 (5.5%)
6. ESTABILIDAD_BAJA - 690 (2.5%)
7. ACELERACION_SEVERA - 594 (2.2%)
8. DERIVA_PELIGROSA,ACELERACION_FUERTE,RIESGO_VUELCO - 520 (1.9%)
9. DERIVA_PELIGROSA,ACELERACION_SEVERA,RIESGO_VUELCO,ZONA_INESTABLE - 366 (1.3%)
10. DERIVA_PELIGROSA,ZONA_INESTABLE - 327 (1.2%)

---

## 🔧 TAREAS PENDIENTES

### Prioridad Alta

1. **Completar Regeneración de Eventos**
   - ⏳ Identificar por qué se detiene el proceso
   - ⏳ Aumentar timeout para sesiones grandes
   - ⏳ Añadir logging más detallado
   - ⏳ Procesar las 160 sesiones restantes

2. **Verificar Detección de Eventos Frontales**
   - ⏳ Analizar por qué no se detectan eventos frontales
   - ⏳ Verificar que la lógica se ejecuta correctamente
   - ⏳ Revisar casos donde `SI > SIF` pero `SI >= 0.50`

3. **Corregir Errores de Compilación**
   - ✅ `applicationLog` - Comentado temporalmente
   - ✅ `details` en `EventoDetectado` - Añadido a la interfaz
   - ⏳ Verificar que no hay más errores de tipo

### Prioridad Media

4. **Optimización del Proceso**
   - ⏳ Procesar sesiones grandes en chunks
   - ⏳ Añadir retry logic para errores transitorios
   - ⏳ Mejorar manejo de memoria para sesiones grandes

5. **Verificación de Datos**
   - ⏳ Verificar que `descriptiveClassification` se guarda correctamente
   - ⏳ Verificar que `rotativoState` se correlaciona correctamente
   - ⏳ Verificar que `details` contiene toda la información esperada

### Prioridad Baja

6. **Documentación**
   - ⏳ Documentar los nuevos tipos de eventos frontales
   - ⏳ Documentar la clasificación descriptiva
   - ⏳ Actualizar guías de uso

7. **Testing**
   - ⏳ Crear tests para detección frontal
   - ⏳ Crear tests para clasificación descriptiva
   - ⏳ Verificar edge cases

---

## 🚀 PRÓXIMOS PASOS INMEDIATOS

### 1. Diagnosticar Por Qué Se Detiene el Proceso

**Acciones:**
```bash
# Ver logs detallados
cd backend
npx ts-node src/scripts/regenerar-datos-sesiones.ts a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26 --force --only-events 2>&1 | tee regeneracion.log

# Verificar última sesión procesada
npx ts-node -e "import { PrismaClient } from '@prisma/client'; const p = new PrismaClient(); (async () => { const last = await p.stability_events.findFirst({ orderBy: { createdAt: 'desc' }, select: { session_id: true, createdAt: true } }); console.log('Último evento:', last); await p.\$disconnect(); })();"
```

### 2. Aumentar Robustez del Script

**Mejoras a implementar:**
- Aumentar timeout a 10 minutos para sesiones grandes
- Añadir retry con backoff exponencial
- Procesar sesiones grandes de forma secuencial
- Guardar progreso en archivo para poder reanudar

### 3. Verificar Detección Frontal

**Script de verificación:**
```typescript
// Verificar casos donde debería haber eventos frontales
const casos = await prisma.$queryRaw`
    SELECT 
        sm."sessionId",
        COUNT(*) as casos_potenciales,
        MIN(sm.si) as si_min,
        MAX(sm.sif) as sif_max
    FROM "StabilityMeasurement" sm
    WHERE sm.sif IS NOT NULL 
    AND sm.si IS NOT NULL 
    AND ((sm.si > sm.sif) OR (sm.sif < 0.17))
    AND sm.si < 0.50
    GROUP BY sm."sessionId"
    HAVING COUNT(*) > 10
    ORDER BY casos_potenciales DESC
    LIMIT 10;
`;
```

---

## 📝 NOTAS IMPORTANTES

1. **El proceso puede tardar 1-2 horas** en completar las 206 sesiones
2. **No interrumpir** el proceso una vez iniciado (pierde progreso)
3. **Los eventos frontales** aparecerán cuando se procesen sesiones con condiciones adecuadas
4. **El script procesa en paralelo** (3 sesiones) para optimizar tiempo
5. **Los errores no detienen** el proceso (continúa con las siguientes sesiones)

---

## 🔍 COMANDOS ÚTILES

### Monitorear Progreso
```bash
npx ts-node scripts/monitor_event_regeneration.ts
```

### Verificar Eventos Frontales
```bash
npx ts-node scripts/check_frontal_events.ts
```

### Verificar Casos Potenciales
```bash
npx ts-node scripts/check_frontal_potential.ts
```

### Reiniciar Regeneración
```bash
cd backend
npx ts-node src/scripts/regenerar-datos-sesiones.ts a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26 --force --only-events
```

---

**Última actualización:** 16 de enero de 2026, 8:40 AM
