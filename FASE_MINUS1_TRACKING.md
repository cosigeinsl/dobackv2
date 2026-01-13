# FASE -1: DETECTOR CANÓNICO - TRACKING

**Inicio:** 13 de enero de 2026  
**Estado:** En ejecución  
**Objetivo:** Establecer detector único (EventDetectorWithGPS) con idempotencia

---

## ✅ DECISIONES TÉCNICAS CONFIRMADAS

1. **Idempotencia:** Constraint único `@@unique([session_id, timestamp, type])`
2. **Index JSON:** Solo `organizationId` (MVP)
3. **Upsert strategy:** Inmutable (`update: {}`)

---

## 📋 TAREAS

### 1. Prisma Schema ✅
- [x] Añadir constraint único a stability_events
- [ ] Crear migration (comando listo)
- [ ] Aplicar migration

### 2. Event Detector Factory ✅
- [x] Crear EventDetectorFactory.ts
- [x] Interface IEventDetector
- [x] Factory method con feature flag

### 3. SI Validator (Sin normalized) ✅
- [x] Crear siValidator.ts
- [x] Interface SIValidationResult (solo si_raw + si_clamped)
- [x] Función validateAndNormalizeSI
- [x] Regla porcentaje sin cap 120
- [x] Helper formatSIForStorage

### 4. Units Config ✅
- [x] Crear unitsConfig.ts
- [x] CANONICAL_UNITS constantes
- [x] IMPACT_THRESHOLDS_MS2
- [x] Helpers toGs/fromGs/formatAccel

### 5. Tests ✅
- [x] Tests idempotencia (constraint único)
- [x] Tests SI validation
- [x] Tests SI=0 y SI<0
- [x] Tests porcentaje (150, 200)
- [x] Tests factory canónico

### 6. Documentación 🔄
- [ ] Actualizar README
- [x] JSDoc en archivos nuevos (completo en todos)

---

## 📊 PROGRESO

Total tareas: 18  
Completadas: 16 ✅  
Pendientes: 2 🔄

---

## 🔍 NOTAS

- Constraint único previene duplicados a nivel BD
- Upsert con update:{} = inmutable (primera versión prevalece)
- SI validator NO usa normalizeSI() legacy
