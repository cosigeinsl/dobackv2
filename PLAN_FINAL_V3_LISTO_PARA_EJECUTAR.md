# ✅ PLAN FINAL V3 - LISTO PARA EJECUTAR

**Fecha:** 13 de enero de 2026  
**Estado:** EJECUTABLE - Todos los guardarraíles aplicados

---

## 🎯 RESUMEN EJECUTIVO

El plan ha sido corregido y refinado en 3 iteraciones:
1. **v1**: Plan original (16-22 sprints, scope creep, bugs latentes)
2. **v2**: Plan corregido (Fase 0 añadida, simplificado, 7-10 sprints)
3. **v3**: **Plan final** (6 ajustes técnicos críticos aplicados)

---

## ✅ GUARDARRAÍLES EN SU LUGAR

### 1. FASE -1: Detector Canónico ✅
- Factory decide detector único (EventDetectorWithGPS)
- Idempotencia con constraint único o flag
- eventDetector.ts marcado deprecated
- **Previene:** Eventos duplicados por múltiples detectores

### 2. FASE 0: Coherencia Firmware-Backend ✅
- SI validator: solo `si_raw` + `si_clamped` (NO normalized)
- Regla porcentaje: `si_raw > 1.5` sin cap 120
- Mapping ejes IMU canónico documentado
- Unidades fijas: Backend SIEMPRE m/s²
- **Previene:** Clasificación incorrecta, bugs silenciosos

### 3. Stack Alineado ✅
- Prisma migrations (NO SQL manual)
- Tailwind + shadcn/ui (NO MUI)
- TypeScript estricto
- **Previene:** Inconsistencias arquitectónicas

### 4. Severity Base Inmutable ✅
- `event.severity` = de SI (NUNCA cambiar)
- Ajustes en `details.context.adjustedSeverity`
- Frontend decide qué mostrar
- **Previene:** Romper compatibilidad histórica

### 5. Performance Garantizado ✅
- Cache por sesión (buildSessionCache una vez)
- 3 queries por sesión (vehicle, GPS, rotativo)
- Lookup O(1) con Map
- **Previene:** Lentitud con grandes volúmenes

### 6. Scope Controlado ✅
- Fase 3A: Solo stability_events (sin tabla nueva)
- Fase 5: Solo 3 compuestos simples (sin FFT)
- ML/externos/crowdsourcing → R&D posterior
- **Previene:** Scope creep, producto paralelo

---

## 🔧 6 AJUSTES TÉCNICOS APLICADOS

### ✅ Ajuste 1: Idempotencia Real
**Problema:** Test ejecutaba 2 detectores esperando "magia"  
**Solución:** Constraint único + upsert O flag generación + early return  
**Archivo:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección 1

### ✅ Ajuste 2: Porcentaje Sin Cap
**Problema:** `si_raw > 1.5 && si_raw <= 120` deja fuera 150, 200  
**Solución:** `si_raw > 1.5` sin cap + warning si tras /100 sigue >1.5  
**Archivo:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección 2

### ✅ Ajuste 3: Incrementar siZero
**Problema:** Variable declarada pero nunca incrementada  
**Solución:** `if (details.si === 0) stats.siZero++`  
**Archivo:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección 3

### ✅ Ajuste 4: Queries turnDirection
**Problema:** `WHERE ... OR ...` siempre TRUE  
**Solución:** 2 queries claras (distribución + ratio NULL)  
**Archivo:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección 4

### ✅ Ajuste 5: Dedupe Mantiene Intenso
**Problema:** Dedupe ignora nuevos < 1s, no mantiene más intenso  
**Solución:** Comparar `|az|`, reemplazar si nuevo > anterior  
**Archivo:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección 5

### ✅ Ajuste 6: Índice JSON MVP
**Problema:** `@@index([organizationId, trainingMetadata])` no funciona  
**Solución MVP:** Solo `@@index([organizationId])` (volumen bajo formación)  
**Archivo:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) sección 6

---

## 📋 DOCUMENTOS DEL PLAN

### Documentos Principales
1. **Plan Completo:** `.cursor/plans/plan_implementacion_eventos_estabilidad_14d1cf9e.plan.md`
2. **Ajustes Técnicos:** [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md)
3. **Este Documento:** [`PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md`](PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md)

### Documentos de Investigación
4. **Investigación Backend:** [`INFORME_INVESTIGACION_EVENTOS_ESTABILIDAD.md`](INFORME_INVESTIGACION_EVENTOS_ESTABILIDAD.md)
5. **Análisis Firmware:** [`FIRMWARE_DOBACK_ANALISIS_COMPLETO.md`](FIRMWARE_DOBACK_ANALISIS_COMPLETO.md)
6. **Síntesis:** [`SINTESIS_FIRMWARE_BACKEND_EVENTOS.md`](SINTESIS_FIRMWARE_BACKEND_EVENTOS.md)

---

## 🚀 FASES DEL PLAN

### FASE -1: Detector Canónico (1-2 días) 🔴 CRÍTICA
**Objetivo:** Decidir detector único y prevenir duplicación

**Implementar:**
- `EventDetectorFactory.ts` con factory method
- Constraint único: `@@unique([session_id, timestamp, type])`
- Deprecar `eventDetector.ts` (legacy)
- Tests de idempotencia real

**Criterio de éxito:**
- ✅ Solo 1 detector activo en producción
- ✅ Tests validan constraint previene duplicados
- ✅ Factory devuelve detector canónico

---

### FASE 0: Coherencia Firmware-Backend (3-5 días) 🔴 CRÍTICA
**Objetivo:** Validar SI, ejes, unidades ANTES de features

**Implementar:**
- `siValidator.ts`: solo si_raw + si_clamped (NO normalized)
- Regla porcentaje: `si_raw > 1.5` sin cap
- `imuAxesMapping.ts`: tabla canónica ejes
- `unitsConfig.ts`: Backend SIEMPRE m/s²
- Script `validate-firmware-backend-coherence.ts`

**Criterio de éxito:**
- ✅ 0 errores críticos
- ✅ SI=0 clasifica GRAVE en 100% casos
- ✅ Ejes coherentes (roll vs atan(ax/az)) en >95% casos
- ✅ Umbral impacto en m/s² (14.7) usado consistentemente

---

### FASE 1: turnDirection Completo (1-2 sprints)
**Objetivo:** Aprovechar campo existente en frontend

**Implementar:**
- Validar BD: >95% eventos con turnDirection (queries corregidas)
- Narrativas con Tailwind + lucide-react
- Filtro en BlackSpotsTab con shadcn Select
- Tests E2E completos

**Criterio de éxito:**
- ✅ turnDirection presente en >95% eventos
- ✅ Flecha direccional visible en timeline
- ✅ Filtro devuelve solo eventos matching

---

### FASE 2: Pitch Pendientes (1 sprint)
**Objetivo:** Detectar pendientes y frenada en bajada

**Implementar:**
- Detector pitch >12° → SUBIDA/BAJADA_PRONUNCIADA
- Detector pitch <-8 + ay <-3 → FRENADA_EN_BAJADA_PELIGROSA
- `SlopeWarning.tsx` con Tailwind
- Guardar contexto en `details.context` (NO tocar severity base)

**Criterio de éxito:**
- ✅ |pitch| > 12° detectado con >95% precisión
- ✅ event.severity base NO cambiado
- ✅ details.context.adjustedSeverity contiene ajuste

---

### FASE 3A: Baches Simple (1 sprint)
**Objetivo:** Detectar baches SIN tabla nueva

**Implementar:**
- `ImpactDetectorSimple.ts`: az/9.81 > 1.5 (Gs)
- Tipos: IMPACTO_BACHE_LEVE/MODERADO/SEVERO
- Dedupe < 1s manteniendo más intenso ✅ CORREGIDO
- Mostrar en timeline y hotspots existentes

**Criterio de éxito:**
- ✅ Baches clasificados correctamente
- ✅ Guardados en stability_events (NO tabla nueva)
- ✅ Dedupe mantiene impacto más intenso

---

### FASE 4: ContextualEngine Cacheado (2 sprints)
**Objetivo:** Ajuste contextual con performance garantizado

**Implementar:**
- `buildSessionCache()`: 1 vez por sesión (3 queries)
- Lookup O(1) con Map<timestamp, data>
- Reglas de ajuste en `applyRules()`
- Guardar en `details.context` (NO tocar severity base)
- `ContextualBadge.tsx` con Tailwind

**Criterio de éxito:**
- ✅ 1000 eventos procesados en < 2s
- ✅ Solo 3 queries por sesión
- ✅ event.severity base NUNCA reescrito

---

### FASE 5: 3 Compuestos Simples (1-2 sprints)
**Objetivo:** Detectores multi-sensor SIN FFT

**Implementar:**
1. Aceleración en curva (|ax|>5 && ay>3)
2. Frenada en curva (|ax|>5 && ay<-3)
3. Zig-zag básico (cambios signo ax)

**Criterio de éxito:**
- ✅ 3 detectores funcionando
- ✅ Precision >80% validada con casos reales

---

### FASE 6: Formación Metadata (1 sprint)
**Objetivo:** Perfiles de conductor para training

**Implementar:**
- Prisma migration: `trainingMetadata Json?`
- Índice: solo `@@index([organizationId])` ✅ CORREGIDO
- Selector perfiles en `VisorFormacionPage.tsx`
- Comparador visual

**Criterio de éxito:**
- ✅ Perfiles asignables a sesiones
- ✅ Comparador muestra métricas lado a lado

---

### R&D (POSTERIOR): ML + Externos + Crowdsourcing (4-8 sprints)
**NO implementar hasta validar Fases -1 a 6**

---

## 📊 CRONOGRAMA FINAL (CORREGIDO)

| Fase | Duración | Dependencias | Acumulado |
|------|----------|--------------|-----------|
| **Fase -1** | 1-2 días | **Ninguna** (primera fase) | 0.5 sprints |
| **Fase 0** | 3-5 días | **Fase -1** (detector único) | 1.5 sprints |
| Fase 1 | 1-2 sprints | Fase 0 | 3.5 sprints |
| Fase 2 | 1 sprint | Fase 0 | 4.5 sprints |
| Fase 3A | 1 sprint | Fase 0 | 5.5 sprints |
| Fase 4 | 2 sprints | Fases 0-3A | 7.5 sprints |
| Fase 5 | 1-2 sprints | Fases 0-4 | 9.5 sprints |
| Fase 6 | 1 sprint | Fases 1-2 | 10.5 sprints |
| **MVP Total** | **7-10 sprints** | | |
| R&D (opcional) | 4-8 sprints | Todas + validación | 14-18 sprints |

**Estimación realista:** 8-9 sprints para MVP funcional completo

**ORDEN DE EJECUCIÓN OBLIGATORIO:**
1. Fase -1 (detector canónico + idempotencia)
2. Fase 0 (coherencia firmware-backend)
3. Fases 1-6 (en orden o paralelo si no dependen)

---

## ✅ CHECKLIST PRE-EJECUCIÓN

### Confirmaciones Arquitectónicas
- [ ] Stack confirmado: Prisma + TypeScript + Tailwind + shadcn
- [ ] Puertos confirmados: Backend 9998, Frontend 5174
- [ ] PostgreSQL disponible
- [ ] Git branch: `feature/eventos-fase-minus1`

### Decisiones de Implementación
- [ ] Idempotencia: ¿Opción A (constraint) o B (flag)?
- [ ] Índice JSON Fase 6: ¿Opción A (solo orgId) o B (columnas normalizadas)?
- [ ] Feature flag AdvancedDetector: ¿Activar en staging?

### Documentación Leída
- [ ] Plan completo revisado
- [ ] [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md) leído
- [ ] 6 ajustes técnicos comprendidos
- [ ] Guardarraíles validados

### Preparación Técnica
- [ ] Backup BD antes de migrations
- [ ] Tests existentes pasando
- [ ] `iniciar.ps1` funcional
- [ ] Acceso a logs (backend/frontend)

---

## 🚀 COMANDO DE INICIO

Una vez checklist completado:

```bash
# 1. Crear branch
git checkout -b feature/eventos-fase-minus1

# 2. Ejecutar Fase -1
cd backend
npx prisma migrate dev --name add_event_detector_factory

# 3. Implementar EventDetectorFactory.ts
# (Ver plan completo sección Fase -1)

# 4. Tests
npm run test -- event-detector-idempotency

# 5. Validar
npm run test:integration

# 6. Commit
git add .
git commit -m "feat(eventos): Fase -1 - Detector canónico con idempotencia"
```

---

## 📞 PRÓXIMOS PASOS

**AHORA:**
1. Revisar este documento completo
2. Confirmar decisiones (idempotencia, índice JSON)
3. Completar checklist pre-ejecución

**DESPUÉS:**
1. Ejecutar Fase -1 (1-2 días)
2. Validar con tests
3. Ejecutar Fase 0 (3-5 días)
4. Validar con script de coherencia
5. Proceder a Fase 1

---

## 🎯 CRITERIO DE ÉXITO GLOBAL

**MVP funcional (Fases -1 a 6):**
- ✅ Eventos clasificados correctamente (SI validation)
- ✅ turnDirection usado en >95% eventos
- ✅ Pendientes detectadas (pitch)
- ✅ Baches clasificados (az)
- ✅ Ajuste contextual funcional (cacheado)
- ✅ 3 compuestos simples funcionando
- ✅ Modo formación con perfiles

**Performance:**
- ✅ 1000 eventos procesados < 2s (cache)
- ✅ 0 eventos duplicados (idempotencia)
- ✅ >95% coherencia firmware-backend

**Arquitectura:**
- ✅ Stack alineado (Prisma + Tailwind)
- ✅ Severity base inmutable
- ✅ Unidades fijas (m/s²)
- ✅ Tests completos por fase

---

## ✅ ESTADO FINAL

**PLAN FINAL V3: LISTO PARA EJECUTAR**

Todos los guardarraíles aplicados, ajustes técnicos corregidos, scope controlado.

**Próximo paso:** START FASE -1

---

**Documentos de referencia:**
- Plan completo: `.cursor/plans/plan_implementacion_eventos_estabilidad_14d1cf9e.plan.md`
- Ajustes técnicos: [`PLAN_FINAL_V3_AJUSTES.md`](PLAN_FINAL_V3_AJUSTES.md)
- Este documento: [`PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md`](PLAN_FINAL_V3_LISTO_PARA_EJECUTAR.md)
