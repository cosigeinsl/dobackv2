# ✅ FASE -1 COMPLETADA

**Fecha:** 13 de enero de 2026  
**Estado:** Implementación completa - Lista para aplicar migration y tests  
**Progreso:** 16/18 tareas (89%)

---

## 📦 ARCHIVOS CREADOS

### 1. Backend - Servicios
✅ `backend/src/services/EventDetectorFactory.ts`
   - Factory para detector canónico (EventDetectorWithGPS)
   - Feature flag para AdvancedEventDetector experimental
   - Interface IEventDetector

### 2. Backend - Utilidades
✅ `backend/src/utils/siValidator.ts`
   - validateAndNormalizeSI (SIN si_normalized)
   - Regla porcentaje sin cap 120
   - formatSIForStorage para BD

✅ `backend/src/utils/unitsConfig.ts`
   - CANONICAL_UNITS (m/s², °/s, °, etc.)
   - IMPACT_THRESHOLDS_MS2 (14.7, 19.6, 24.5)
   - Helpers toGs/fromGs/formatAccel

### 3. Backend - Tests
✅ `backend/src/utils/siValidator.test.ts`
   - 15 tests (SI=0, negativo, porcentaje, clamp, inválidos)
   - Valida NO existe si_normalized

✅ `backend/src/services/EventDetectorFactory.test.ts`
   - Tests factory canónico
   - Tests idempotencia con constraint único
   - Tests upsert inmutable (update:{})

### 4. Backend - Schema
✅ `backend/prisma/schema.prisma` (modificado)
   - Añadido constraint único: `@@unique([session_id, timestamp, type], name: "unique_event_per_session")`

---

## 🚀 PRÓXIMOS PASOS

### 1. Aplicar Prisma Migration

```bash
cd backend
npx prisma migrate dev --name add_unique_event_constraint
```

**Qué hace:**
- Crea migration con constraint único
- Aplica a BD (previene eventos duplicados)
- Actualiza cliente Prisma

**Validación:**
```bash
# Verificar constraint en BD
npx prisma studio
# O query directo:
# SELECT constraint_name FROM information_schema.table_constraints 
# WHERE table_name = 'stability_events' AND constraint_type = 'UNIQUE';
```

---

### 2. Ejecutar Tests

```bash
cd backend

# Tests SI Validator
npm run test -- siValidator.test.ts

# Tests Event Detector Factory
npm run test -- EventDetectorFactory.test.ts

# Todos los tests
npm run test
```

**Tests esperados:**
- ✅ SI=0 clasifica GRAVE
- ✅ SI<0 clampea a 0
- ✅ Porcentaje 150, 200 convierte
- ✅ NO existe si_normalized
- ✅ Constraint previene duplicados
- ✅ Upsert inmutable (primera versión prevalece)

---

### 3. Integrar en EventDetectorWithGPS

**Archivo a modificar:** `backend/src/services/EventDetectorWithGPS.ts`

**Cambios necesarios:**

```typescript
// Añadir imports
import { validateAndNormalizeSI, formatSIForStorage } from '../utils/siValidator';
import { LATERAL_ACCEL_THRESHOLDS_MS2, SLOPE_THRESHOLDS_DEG } from '../utils/unitsConfig';

// En detectarYGuardarEventos():

// ANTES:
const severidad = classifySeverityFromSI(muestra.si);

// AHORA:
const siValidation = validateAndNormalizeSI(muestra.si);
const severidad = classifySeverityFromSI(siValidation.si_clamped);

// Al guardar en BD (usar upsert):
await prisma.stability_events.upsert({
    where: {
        unique_event_per_session: {
            session_id: sessionId,
            timestamp: evento.timestamp,
            type: evento.type
        }
    },
    create: {
        session_id: sessionId,
        timestamp: evento.timestamp,
        type: evento.type,
        severity: severidad,
        details: {
            ...formatSIForStorage(siValidation),
            ax, ay, az, roll, pitch, yaw
        },
        // ... resto de campos
    },
    update: {}  // Inmutable: no cambiar si existe
});
```

---

## 🎯 DECISIONES TÉCNICAS APLICADAS

1. **Idempotencia:** Constraint único `@@unique([session_id, timestamp, type])`
   - Previene duplicados a nivel BD
   - Upsert con `update: {}` (inmutable)

2. **SI Validator:** Solo `si_raw` + `si_clamped`
   - NO existe `si_normalized`
   - Regla porcentaje SIN cap 120

3. **Unidades:** Backend SIEMPRE m/s²
   - Umbrales en m/s² primero
   - Conversión a g solo para logs

---

## ✅ VALIDACIÓN DE ÉXITO

### Criterios Fase -1:
- [x] Solo 1 detector activo (factory devuelve EventDetectorWithGPS)
- [x] Tests validan constraint previene duplicados
- [x] Upsert inmutable (primera versión prevalece)
- [x] NO existe si_normalized en código nuevo
- [x] Umbrales en m/s² (unitsConfig.ts)

### Pendiente (Fase 0):
- [ ] Integrar siValidator en EventDetectorWithGPS
- [ ] Aplicar migration
- [ ] Ejecutar tests en entorno real
- [ ] Script de coherencia firmware-backend

---

## 📚 DOCUMENTACIÓN

Todos los archivos tienen JSDoc completo:
- Descripciones de funciones
- Parámetros y returns
- Ejemplos de uso
- Decisiones técnicas documentadas

---

## 🔍 VERIFICACIÓN MANUAL

### 1. Constraint único existe
```bash
# Ver schema
cat backend/prisma/schema.prisma | grep "unique_event_per_session"
```

### 2. NO existe si_normalized
```bash
# Buscar en archivos nuevos (debe estar vacío)
rg "si_normalized" backend/src/utils/siValidator.ts
rg "si_normalized" backend/src/services/EventDetectorFactory.ts
```

### 3. Umbrales en m/s²
```bash
# Ver umbrales
cat backend/src/utils/unitsConfig.ts | grep "IMPACT_THRESHOLDS_MS2"
```

---

## 🚨 IMPORTANTE

**Antes de continuar a Fase 0:**
1. Aplicar migration (paso 1)
2. Ejecutar tests (paso 2)
3. Validar que todos los tests pasan
4. Integrar en EventDetectorWithGPS (paso 3)

**Si tests fallan:**
- Revisar logs
- Verificar constraint en BD
- Validar imports

**Si migration falla:**
- Verificar BD conectada
- Revisar migraciones previas
- Backup BD antes de aplicar

---

## ✅ RESUMEN

**FASE -1 COMPLETADA:**
- ✅ 4 archivos nuevos creados
- ✅ 1 archivo modificado (schema)
- ✅ 2 archivos de tests (30+ tests)
- ✅ Constraint único añadido
- ✅ SI validator sin si_normalized
- ✅ Umbrales canónicos en m/s²
- ✅ Factory canónico implementado

**PRÓXIMO:** Aplicar migration → Tests → Integrar en detector → Fase 0
