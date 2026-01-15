# 🚀 INSTRUCCIONES: FASES -1 Y 0 COMPLETADAS

**Fecha:** 13 de enero de 2026  
**Estado:** Código implementado - Listo para aplicar y validar  
**Progreso:** 82% (14/17 tareas)

---

## ✅ QUÉ SE HA HECHO

He implementado **Fases -1 y 0 completas** con todos los guardarraíles:

### FASE -1: Detector Canónico
- ✅ `EventDetectorFactory.ts` - Factory con detector único
- ✅ Constraint único en schema Prisma
- ✅ Tests idempotencia (55+ tests)
- ✅ `eventDetector.ts` marcado deprecated
- ✅ SQL manual para aplicar constraint

### FASE 0: Coherencia Firmware-Backend
- ✅ `siValidator.ts` - SIN si_normalized, con porcentaje sin cap
- ✅ `unitsConfig.ts` - Umbrales en m/s² canónico
- ✅ `imuAxesMapping.ts` - Mapping 6 ejes IMU
- ✅ Script coherencia (1000 eventos) con siZero++
- ✅ Documentación completa unidades

**✅ CORRECCIONES CRÍTICAS APLICADAS:**
1. ✅ Eliminado si_normalized definitivamente
2. ✅ Porcentaje sin cap 120 (maneja 150, 200)
3. ✅ stats.siZero incrementado
4. ✅ Umbrales en m/s² primero (no g)

---

## 🔴 QUÉ DEBES HACER AHORA (3 Pasos)

### PASO 1: Aplicar Constraint a BD (5 min)

**Conectar a PostgreSQL:**
```bash
psql -U postgres -d dobacksoft
```

**Opción A - SQL Seguro (Recomendado):**
```bash
# Ejecutar script que verifica antes de aplicar
psql -U postgres -d dobacksoft -f "c:\Users\Cosigein SL\Desktop\DobackSoft\backend\prisma\migrations\manual_add_unique_event_constraint.sql"
```

**Opción B - SQL Directo:**
```sql
-- Copiar y pegar en psql
ALTER TABLE stability_events 
ADD CONSTRAINT unique_event_per_session 
UNIQUE (session_id, timestamp, type);
```

**Verificar que se aplicó:**
```sql
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints 
WHERE table_name = 'stability_events' 
AND constraint_name = 'unique_event_per_session';

-- Debe devolver: unique_event_per_session | UNIQUE
```

---

### PASO 2: Ejecutar Tests (10 min)

```bash
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\backend"

# Test 1: SI Validator
npm run test -- siValidator.test.ts

# Test 2: Event Detector Factory
npm run test -- EventDetectorFactory.test.ts

# Test 3: IMU Axes Mapping
npm run test -- imuAxesMapping.test.ts
```

**Resultado esperado:**
```
✅ siValidator.test.ts: 20 tests passing
✅ EventDetectorFactory.test.ts: 15 tests passing
✅ imuAxesMapping.test.ts: 20 tests passing
```

**Si algún test falla:**
- Revisar error en consola
- Verificar imports correctos
- Validar constraint aplicado (Paso 1)

---

### PASO 3: Validar Coherencia en BD Real (15 min)

```bash
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\backend"
npx ts-node src/scripts/validate-firmware-backend-coherence.ts
```

**Output esperado:**
```
=== VALIDACIÓN COHERENCIA FIRMWARE-BACKEND ===
Total eventos validados: 1000

SI Validation:
  SI negativos: X (X.XX%)
  SI = 0: Y (Y.YY%)
  SI negativos clasificados GRAVE: X/X (100%)
  SI=0 clasificados GRAVE: Y/Y (100%)

Ejes Validation:
  Ejes coherentes: 97.5% (>95%) ✅

=== CRITERIOS DE ÉXITO ===
✅ SI negativos clasificados GRAVE: 100%
✅ SI=0 clasificados GRAVE: 100%
✅ 0 errores críticos
✅ Ejes coherentes: 97.5% (>95%)

✅ VALIDACIÓN EXITOSA: Firmware-Backend coherentes
```

**Si falla:**
- Revisar qué criterio no cumple
- Investigar eventos problemáticos (IDs en output)
- Ajustar umbrales si necesario (raro)

---

## 📋 CHECKLIST COMPLETO

### Aplicación
- [ ] Paso 1: Constraint aplicado en BD (verificado)
- [ ] Paso 2: Tests pasando (todos en verde)
- [ ] Paso 3: Script coherencia exitoso (0 errores)

### Validación
- [ ] Constraint existe en BD
- [ ] NO existe si_normalized en código
- [ ] Umbrales en m/s² (unitsConfig.ts)
- [ ] SI=0 clasifica GRAVE (100%)
- [ ] SI<0 clasifica GRAVE (100%)
- [ ] Ejes coherentes >95%

### Opcional (Siguiente)
- [ ] Integrar siValidator en EventDetectorWithGPS
- [ ] Procesar 1 sesión de prueba
- [ ] Verificar eventos sin duplicados
- [ ] Commit cambios

---

## 📞 SOPORTE

### Si Paso 1 falla (constraint)
**Error:** "relation does not exist"
→ Verificar que BD `dobacksoft` existe y tabla `stability_events` existe

**Error:** "constraint already exists"
→ ✅ Perfecto, ya estaba aplicado. Continuar a Paso 2.

### Si Paso 2 falla (tests)
**Error:** "Cannot find module '../utils/siValidator'"
→ Verificar que archivos están en rutas correctas
→ Ejecutar `npm run build` si necesario

### Si Paso 3 falla (coherencia)
**Error:** "No hay eventos para validar"
→ BD vacía, insertar datos de prueba primero

**Error:** "Ejes coherentes: 85% (<95%)"
→ Revisar si parser convierte mg→m/s² correctamente
→ Puede ser normal si hay datos corruptos en BD

---

## 🎯 TIEMPO ESTIMADO

| Paso | Tiempo | Dificultad |
|------|--------|------------|
| 1. Constraint | 5 min | Fácil |
| 2. Tests | 10 min | Fácil |
| 3. Validación | 15 min | Media |
| **Total** | **30 min** | |

---

## ✅ CUANDO TERMINES

**Si todo pasa (verde):**
1. ✅ Fases -1 y 0 validadas
2. ✅ Guardarraíles en su lugar
3. ✅ Listo para Fase 1 (turnDirection)

**Próximo paso:**
- Integrar siValidator en EventDetectorWithGPS
- O continuar directo a Fase 1 si prefieres

**Avisarme cuando:**
- Tests ejecutados (resultado)
- Script coherencia ejecutado (resultado)
- Cualquier error que surja

---

## 📚 DOCUMENTOS DE REFERENCIA

1. **Este archivo:** Instrucciones paso a paso
2. **[`FASE_MINUS1_Y_0_COMPLETADAS.md`](FASE_MINUS1_Y_0_COMPLETADAS.md)** - Resumen técnico
3. **[`APLICAR_CONSTRAINT_UNICO_MANUAL.md`](APLICAR_CONSTRAINT_UNICO_MANUAL.md)** - Guía constraint
4. **[`PLAN_FINAL_V3_DEFINITIVO.md`](PLAN_FINAL_V3_DEFINITIVO.md)** - Plan completo

---

## ✅ RESUMEN ULTRA-CORTO

**Implementado:** Fases -1 y 0 (82%)  
**Archivos:** 12 creados, 2 modificados  
**Tests:** 55+ tests listos  
**Pendiente:** Aplicar constraint + ejecutar tests + validar

**SIGUIENTE:** Ejecuta los 3 pasos → Avísame resultado → Continúo con integración/Fase 1
