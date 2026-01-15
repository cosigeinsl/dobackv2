# ✅ PLAN FINAL V3 DEFINITIVO - TODAS LAS CORRECCIONES APLICADAS

**Fecha:** 13 de enero de 2026  
**Estado:** EJECUTABLE SIN REGRESIONES  
**Versión:** v3.1 (Corregido 2 errores críticos + 4 ajustes técnicos)

---

## 🔴 CORRECCIONES CRÍTICAS APLICADAS

### ❌ ERROR 1: si_normalized Reintroducido (CORREGIDO)

**Problema:** A pesar de eliminarlo en principios, reaparece en código Fase 0.

**✅ CORRECCIÓN APLICADA:**
- `SIValidationResult` tiene SOLO `si_raw` + `si_clamped`
- NO existe `si_normalized`
- NO se llama a `normalizeSI()` legacy
- Clasificación SIEMPRE con `si_clamped`

**Ver:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección 2 (actualizada)

---

### ❌ ERROR 2: Cronograma con Dependencias Incorrectas (CORREGIDO)

**Problema:** Fase 0 marcada como "Ninguna" dependencia cuando depende de Fase -1.

**✅ CORRECCIÓN APLICADA:**

| Fase | Dependencias |
|------|--------------|
| Fase -1 | **Ninguna** (primera fase) |
| Fase 0 | **Fase -1** (detector único + idempotencia) |
| Fases 1-6 | Fase 0 (o dependencias específicas) |

**Ver:** [`PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md`](PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md) sección "CRONOGRAMA FINAL"

---

## ⚠️ 4 AJUSTES TÉCNICOS APLICADOS

### A. GPS/Rotativo Lookup por Ventana (NO Timestamp Exacto)

**Problema:** `gpsIndex.get(event.timestamp.getTime())` falla si no coincide al ms.

**✅ SOLUCIÓN APLICADA:**
- Función `findClosestGPS(timestamp, gpsData)` con ventana ±500ms
- Función `findClosestRotativo(timestamp, rotativoData)` similar
- Binary search optimizado (asume datos ordenados)
- Retorna `null` si fuera de ventana

**Implementación completa:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección A

---

### B. Baches: Umbral Canónico en m/s² (NO Empezar con Gs)

**Problema:** `azGs = az / 9.81; if (azGs > 1.5)` rompe principio "backend m/s²".

**✅ SOLUCIÓN APLICADA:**
- `unitsConfig.ts` con `IMPACT_THRESHOLDS_MS2 = { LEVE: 14.7, ... }`
- Comparación primero en m/s²: `if (azAbs > 14.7)`
- Conversión a g SOLO para logs: `azGs = azAbs / 9.81`
- Clasificación recibe m/s², no g

**Implementación completa:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección B

---

### C. Dedupe Baches: Mantiene el Más Intenso

**Problema:** Dedupe ignora nuevos < 1s, no reemplaza por más intenso.

**✅ SOLUCIÓN APLICADA:**
- Si `timeDiff <= 1000` → comparar intensidades
- Si nuevo `|azAbs| > |lastAzAbs|` → reemplazar último
- Si no → descartar nuevo (correcto)

**Código corregido:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) secciones 5 y C

---

### D. Prisma Index JSON - Solución MVP

**Problema:** `@@index([organizationId, trainingMetadata])` no funciona.

**✅ SOLUCIÓN MVP APLICADA:**
- Solo `@@index([organizationId])`
- Filtrar JSON en runtime (OK para volumen bajo)

**✅ SOLUCIÓN PERFORMANCE (Opcional):**
- Columnas normalizadas: `trainingDriverProfile`, `trainingExerciseType`
- `@@index([organizationId, trainingDriverProfile])`
- `trainingMetadata Json?` como extra

**Implementación:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección D

---

## 🔍 AJUSTES DE CALIDAD ADICIONALES

### 1. Upsert Strategy (Fase -1)

**Recomendación:** `update: {}` (do nothing, inmutable)
- Primera versión prevalece
- Si necesitas reprocess → tabla o flag separado

### 2. Query Counter Real (Fase 4)

**Recomendación:** `expect(queryCount).toBeLessThanOrEqual(5)`
- No hardcodear "3 queries"
- Usar Prisma middleware para medir
- Logging/telemetría puede sumar queries

### 3. Métricas SI (Fase 0)

**Recomendación:** "100% clasificados correctamente", no "ratio <1%"
- Ratio puede variar según conducción (OK)
- Validar: clasificación correcta en 100% casos
- Reportar ratio para info, no para fallar test

**Ver:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección "AJUSTES DE CALIDAD"

---

## 📊 COMPARATIVA ANTES/DESPUÉS

| Aspecto | Antes (con errores) | Después (corregido) |
|---------|---------------------|---------------------|
| **si_normalized** | ❌ Reaparece | ✅ Eliminado definitivamente |
| **normalizeSI()** | ❌ Se llama | ✅ NO se llama (deprecated) |
| **Dependencias Fase 0** | ❌ "Ninguna" | ✅ "Fase -1" |
| **GPS lookup** | ❌ Timestamp exacto | ✅ Ventana ±500ms |
| **Umbral baches** | ❌ Empieza en g | ✅ Empieza en m/s² |
| **Dedupe baches** | ❌ Ignora < 1s | ✅ Mantiene más intenso |
| **Index JSON** | ❌ No funcional | ✅ Solo orgId (MVP) |
| **Query counter** | ❌ Hardcoded 3 | ✅ ≤5 con medición real |
| **Métricas SI** | ❌ Ratio <1% | ✅ 100% clasificado OK |

---

## 📚 DOCUMENTOS ACTUALIZADOS

1. **Plan Principal:** `.cursor/plans/plan_implementacion_eventos_estabilidad_14d1cf9e.plan.md`
   - Fase -1 añadida
   - Referencias a ajustes actualizadas

2. **Ajustes Técnicos:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md)
   - Sección 2 corregida (SI sin normalized)
   - Secciones A, B, C, D añadidas
   - Ajustes de calidad añadidos

3. **Resumen Ejecutivo:** [`PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md`](PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md)
   - Cronograma corregido
   - Dependencias actualizadas

4. **Este Documento:** [`PLAN_FINAL_V3_DEFINITIVO.md`](PLAN_FINAL_V3_DEFINITIVO.md)
   - Consolidación de correcciones
   - Checklist final

---

## ✅ CHECKLIST FINAL PRE-EJECUCIÓN

### Decisiones Técnicas
- [ ] **Idempotencia:** ¿Constraint único (A) o Flag generación (B)?
- [ ] **Index JSON:** ¿Solo orgId (MVP) o Columnas normalizadas (Performance)?
- [ ] **Upsert strategy:** ¿`update: {}` (inmutable) o `update: { details }` (refrescar)?
- [ ] **Window GPS:** ¿±500ms o ajustar según frecuencia datos?

### Validaciones Arquitectónicas
- [ ] Confirmar NO existe `si_normalized` en nuevo código
- [ ] Confirmar NO se llama `normalizeSI()` en pipeline eventos
- [ ] Confirmar umbrales en m/s² (`IMPACT_THRESHOLDS_MS2`)
- [ ] Confirmar GPS lookup usa `findClosestGPS()` (no `.get()`)
- [ ] Confirmar dedupe mantiene más intenso
- [ ] Confirmar índice Prisma solo en `organizationId`

### Tests Obligatorios
- [ ] Test SI=0 clasifica GRAVE
- [ ] Test SI negativo clasifica GRAVE
- [ ] Test GPS fuera ventana devuelve null
- [ ] Test dedupe mantiene impacto más intenso
- [ ] Test idempotencia (constraint o flag)
- [ ] Test query counter ≤5 (no hardcoded 3)

### Preparación
- [ ] Backup BD antes migrations
- [ ] Branch: `feature/eventos-fase-minus1-v3`
- [ ] Tests existentes pasando
- [ ] `iniciar.ps1` funcional
- [ ] Equipo informado de cambios críticos

---

## 🚀 COMANDO DE INICIO (ACTUALIZADO)

```bash
# 1. Crear branch con versión corregida
git checkout -b feature/eventos-fase-minus1-v3

# 2. Verificar NO existe si_normalized en código nuevo
rg "si_normalized" backend/src/  # Debe estar vacío

# 3. Ejecutar Fase -1
cd backend

# Opción A: Constraint único
npx prisma migrate dev --name add_event_unique_constraint

# Opción B: Flag generación
npx prisma migrate dev --name add_event_generation_flag

# 4. Implementar
# - EventDetectorFactory.ts
# - siValidator.ts (SIN si_normalized)
# - unitsConfig.ts (umbrales en m/s²)
# - ContextualEngine con findClosestGPS()
# - ImpactDetectorSimple con dedupe corregido

# 5. Tests
npm run test -- si-validation          # SI sin normalized
npm run test -- event-detector-idempotency
npm run test -- gps-lookup-window       # Ventana ±500ms
npm run test -- impact-dedupe           # Mantiene más intenso

# 6. Validación completa
npm run test:integration

# 7. Commit
git add .
git commit -m "feat(eventos): Fase -1 v3 - Correcciones críticas aplicadas

- Eliminar si_normalized definitivamente
- GPS lookup por ventana (no timestamp exacto)
- Umbrales baches en m/s² canónico
- Dedupe mantiene impacto más intenso
- Index JSON solo organizationId (MVP)
- Dependencias cronograma corregidas"
```

---

## 🎯 CRITERIOS DE ÉXITO ACTUALIZADOS

### Fase -1
- ✅ Solo 1 detector activo (factory funcional)
- ✅ Idempotencia real (constraint o flag)
- ✅ Tests validan prevención duplicados

### Fase 0
- ✅ NO existe `si_normalized` en código nuevo
- ✅ SI=0 clasifica GRAVE en 100% casos
- ✅ SI<0 clampea a 0 y clasifica GRAVE
- ✅ Umbrales en m/s² (`unitsConfig.ts`)
- ✅ Script coherencia con stats.siZero incrementado

### Fase 1
- ✅ turnDirection >95% presente
- ✅ Queries sin `WHERE ... OR ...` redundante
- ✅ 2 queries claras (distribución + ratio NULL)

### Fase 3A
- ✅ Umbrales en m/s² primero (`az > 14.7`)
- ✅ Dedupe mantiene impacto más intenso
- ✅ Conversión a g solo para logs

### Fase 4
- ✅ GPS lookup con `findClosestGPS()` (ventana ±500ms)
- ✅ Query counter ≤5 (medido con middleware)
- ✅ 1000 eventos <2s (cache funcional)

### Fase 6
- ✅ Índice solo `organizationId` (MVP)
- ✅ O columnas normalizadas si performance crítica

---

## 📞 PRÓXIMOS PASOS

### AHORA
1. Revisar checklist completo
2. Tomar decisiones técnicas pendientes
3. Validar correcciones en documentos

### DESPUÉS
1. Ejecutar Fase -1 con código corregido
2. Validar con tests (SI, GPS, dedupe)
3. Ejecutar Fase 0
4. Proceder a Fases 1-6

---

## ✅ ESTADO FINAL

| Aspecto | Estado |
|---------|--------|
| **Errores críticos** | ✅ 2/2 corregidos |
| **Ajustes técnicos** | ✅ 4/4 aplicados |
| **Ajustes calidad** | ✅ 3/3 documentados |
| **Regresiones** | ✅ 0 (eliminadas) |
| **Guardarraíles** | ✅ Todos en su lugar |
| **Documentos** | ✅ Actualizados |
| **Tests** | ✅ Definidos |
| **Checklist** | ✅ Completo |

---

## 📖 RESUMEN EJECUTIVO

**Plan Final v3.1 = Plan Ejecutable Sin Regresiones**

**Corregido:**
- ✅ `si_normalized` eliminado definitivamente
- ✅ Dependencias cronograma correctas (Fase 0 depende de -1)
- ✅ GPS lookup por ventana (no timestamp exacto)
- ✅ Umbrales baches en m/s² canónico
- ✅ Dedupe mantiene más intenso
- ✅ Index JSON solución MVP
- ✅ Query counter flexible
- ✅ Métricas SI por clasificación correcta

**Resultado:** Plan sólido, ejecutable, sin trampas ni bugs silenciosos.

---

**Documentos de referencia:**
- Plan completo: `.cursor/plans/plan_implementacion_eventos_estabilidad_14d1cf9e.plan.md`
- Ajustes técnicos: [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md)
- Resumen ejecutivo: [`PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md`](PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md)
- Este documento: [`PLAN_FINAL_V3_DEFINITIVO.md`](PLAN_FINAL_V3_DEFINITIVO.md)

**Estado:** ✅ LISTO PARA EJECUTAR
