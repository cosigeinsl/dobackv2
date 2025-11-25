# 🎯 CORRECCIÓN APLICADA: DOBACK024 - 20/11/2025

## ✅ Cambios Realizados

### 1. Archivo: `backend/src/services/OperationalKeyCalculator.ts`

#### Cambio 1: Función `determineOperationalKeyFromContext` (líneas 176-199)

**ANTES**:
```typescript
function determineOperationalKeyFromContext(params: {
    enParque: boolean;
    enTaller: boolean;
    movement: MovementState;
    rotativoState: number | null;
}): OperationalKey | null {
    if (params.enTaller && params.movement === 'stationary' && params.rotativoState !== 1) {
        return 0;
    }

    if (params.enParque) {
        return 1;  // ❌ PROBLEMA: Prioridad incorrecta
    }

    if (params.rotativoState === null) {
        return null;  // ❌ PROBLEMA: Debería ser clave 5
    }

    if (params.rotativoState > 0) {
        return params.movement === 'moving' ? 2 : 3;
    }

    return 5;
}
```

**DESPUÉS**:
```typescript
function determineOperationalKeyFromContext(params: {
    enParque: boolean;
    enTaller: boolean;
    movement: MovementState;
    rotativoState: number | null;
}): OperationalKey | null {
    // ✅ CORRECCIÓN 1: Verificar rotativo ON ANTES de parque
    // Si el rotativo está encendido, es emergencia o incendio (clave 2 o 3)
    // PRIORIDAD: Rotativo ON > Otras ubicaciones
    if (params.rotativoState === 1 || params.rotativoState === 2) {
        return params.movement === 'moving' ? 2 : 3;
    }

    // Taller tiene prioridad si está parado sin rotativo
    if (params.enTaller && params.movement === 'stationary' && params.rotativoState !== 1) {
        return 0;
    }

    // Parque si está dentro y rotativo OFF o null
    if (params.enParque) {
        return 1;
    }

    // ✅ CORRECCIÓN 2: Si rotativo es null, asumir clave 5
    // (fuera de parque sin información de rotativo)
    // Esto ocurre cuando no hay medición de rotativo reciente
    if (params.rotativoState === null) {
        return 5;  // Regreso o fuera de parque sin rotativo
    }

    // Si rotativo está OFF (state = 0), es clave 5
    if (params.rotativoState === 0) {
        return 5;
    }

    // Fallback (no debería llegar aquí)
    return null;
}
```

#### Cambio 2: Timeout de retención de estado rotativo (líneas 99-100)

**ANTES**:
```typescript
const ROTATIVO_STATE_HOLD_MS_ON = 5 * 60 * 1000;  // 5 minutos
```

**DESPUÉS**:
```typescript
const ROTATIVO_STATE_HOLD_MS_ON = 15 * 60 * 1000; // ✅ CORRECCIÓN: 15 min (antes: 5 min)
```

## 📋 Pasos para Validar la Corrección

### Paso 1: Regenerar Segmentos

Ejecutar el script para regenerar segmentos de las sesiones del 20/11:

```bash
cd backend
npx ts-node scripts/regenerar-segmentos-doback024.js
```

**Sesiones a regenerar**:
1. `90b56ebb-c9a4-44c1-aae8-20f05c810e63` (09:18-09:44)
2. `8e04ceb5-4d2d-40fc-bd5f-9edb2dc9534a` (10:41-11:45)
3. `731227d0-1554-4360-9ff0-19b791836dc3` (16:00-19:05) ← Más importante

### Paso 2: Verificar en Base de Datos

```bash
node backend/scripts/verificar-doback024.js
```

**Resultado esperado**:
- ✅ Clave 2 (EMERGENCIA): ~53 minutos
- ✅ Clave 3 (INCENDIO): ~59 minutos
- ✅ Clave 5 (REGRESO): ~106 minutos
- ✅ **% Rotativo Total: ~51.4%**

### Paso 3: Limpiar Caché

```bash
# En el backend, invalidar caché de KPIs
curl -X DELETE http://localhost:9998/api/kpis/cache
```

### Paso 4: Verificar en Frontend

1. Recargar página (Ctrl+F5)
2. Ir al Panel de Control
3. Filtrar por DOBACK024 y fecha 20/11/2025
4. Verificar que muestre **51.4% rotativo activo**

## 🔧 Scripts Creados

### 1. `backend/scripts/verificar-doback024.js`
Verifica datos en la base de datos sin hacer cambios.

**Uso**:
```bash
node backend/scripts/verificar-doback024.js
```

### 2. `backend/scripts/regenerar-segmentos-doback024.js`
Regenera segmentos operacionales con la nueva lógica.

**Uso**:
```bash
npx ts-node backend/scripts/regenerar-segmentos-doback024.js
```

### 3. `backend/scripts/query-doback024-simple.sql`
Consultas SQL para verificar datos manualmente.

**Uso**:
```bash
psql -U postgres -d dobacksoft -f backend/scripts/query-doback024-simple.sql
```

## 📊 Impacto de la Corrección

### Problema Original
- **Causa**: Lógica de prioridad incorrecta en determinación de claves operacionales
- **Síntoma**: 0% rotativo activo en ingesta automática vs 51.4% en subida manual
- **Afectados**: Todos los vehículos procesados automáticamente

### Corrección Aplicada
1. **Prioridad correcta**: Rotativo ON > Ubicación (Parque/Taller)
2. **Manejo de null**: Clave 5 en lugar de null cuando no hay información de rotativo
3. **Timeout extendido**: 15 minutos para retener estado rotativo ON

### Beneficios
- ✅ Detección correcta de emergencias (clave 2)
- ✅ Detección correcta de intervenciones (clave 3)
- ✅ KPIs precisos en Panel de Control
- ✅ Reportes PDF correctos
- ✅ Consistencia entre ingesta automática y subida manual

## 🎓 Lecciones Aprendidas

1. **Prioridad de Condiciones**: En lógica de determinación de estados, el orden de evaluación es crítico
2. **Valores Nulos**: Siempre tener un fallback razonable en lugar de null
3. **Timeouts**: Los timeouts deben considerar la frecuencia real de los datos
4. **Testing**: Validar con datos reales, no solo con casos ideales

## 📝 Archivos de Documentación Generados

1. `DIAGNOSTICO_COMPLETO_DOBACK024.md` - Diagnóstico completo del flujo
2. `CAUSA_RAIZ_IDENTIFICADA.md` - Análisis detallado del problema
3. `CORRECCION_APLICADA.md` (este archivo) - Resumen de la corrección
4. `backend/scripts/auditoria-doback024-20nov.sql` - Consultas SQL de auditoría
5. `backend/src/scripts/auditoria-doback024-20nov.ts` - Script TypeScript de auditoría (no ejecutable actualmente)

## ⚠️ Acciones Pendientes del Usuario

1. **Ejecutar regeneración de segmentos**: `npx ts-node backend/scripts/regenerar-segmentos-doback024.js`
2. **Verificar resultado**: `node backend/scripts/verificar-doback024.js`
3. **Validar en frontend**: Recargar Panel de Control y verificar 51.4%
4. **Decisión sobre sesiones antiguas**: ¿Regenerar segmentos para todas las sesiones anteriores?

## 🚀 Próximos Pasos (Opcional)

### Si quieres regenerar todos los segmentos antiguos:

```sql
-- Consultar cuántas sesiones tienen segmentos sin clave 2/3
SELECT COUNT(*) 
FROM "Session" s
LEFT JOIN "operational_state_segments" oss ON s.id = oss."sessionId" AND oss.clave IN (2, 3)
WHERE s."startTime" >= '2025-09-01' 
  AND oss.id IS NULL;
```

Si hay muchas sesiones, puedes regenerar en batch:

```bash
# Crear script para regenerar todas las sesiones desde septiembre
cd backend
npx ts-node scripts/regenerar-todas-sesiones-desde-sept.ts
```

---

**Fecha**: 2025-11-23
**Corrección**: OperationalKeyCalculator.ts (prioridad de claves)
**Estado**: ✅ Aplicada, pendiente de validación
**Resultado esperado**: 51.4% rotativo activo en Panel de Control

