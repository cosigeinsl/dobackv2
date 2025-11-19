# ✅ CORRECCIÓN: CÁLCULO DE ROTATIVO SECONDS

**Fecha:** 2025-11-17  
**Problema:** Muestra 14.2% en lugar de ~40%

---

## 🔴 PROBLEMA IDENTIFICADO

**Línea 649 en `backend/src/routes/kpis.ts`:**
```typescript
rotativoSeconds = durations[2];
```

**Problema:**
- Solo cuenta `durations[2]` (Clave 2: EMERGENCIA)
- **NO cuenta `durations[3]` (Clave 3: INCENDIO)**
- Ambas claves tienen el rotativo encendido

**Resultado:**
- Si `durations[2]` = 14.2% del tiempo fuera de parque
- Pero `durations[2] + durations[3]` = ~40% del tiempo fuera de parque
- El porcentaje se calcula incorrectamente como 14.2% en lugar de ~40%

---

## ✅ CORRECCIÓN APLICADA

**Archivo:** `backend/src/routes/kpis.ts` (línea 649)

**Antes:**
```typescript
rotativoSeconds = durations[2];
```

**Después:**
```typescript
// ✅ CORRECCIÓN CRÍTICA: Rotativo encendido en claves 2 (EMERGENCIA) y 3 (INCENDIO)
// Clave 2: Salida en emergencia con rotativo ON
// Clave 3: En intervención con rotativo ON
rotativoSeconds = durations[2] + durations[3];
```

---

## 📊 DEFINICIÓN DE CLAVES

Según `OperationalKeyCalculator.ts` y documentación:

| Clave | Nombre | Rotativo | Descripción |
|-------|--------|----------|-------------|
| **Clave 0** | TALLER | OFF | Parado en taller |
| **Clave 1** | PARQUE | OFF | Operativo en parque |
| **Clave 2** | EMERGENCIA | **ON** | Salida en emergencia |
| **Clave 3** | INCENDIO | **ON** | En intervención |
| **Clave 5** | REGRESO | OFF | Regreso al parque |

**Conclusión:**
- ✅ Clave 2: Rotativo ON
- ✅ Clave 3: Rotativo ON
- ❌ Clave 5: Rotativo OFF

**Por lo tanto:**
- `rotativoSeconds` = `durations[2] + durations[3]`
- `tiempoFueraParque` = `durations[2] + durations[3] + durations[5]`
- `rotativoPercentage` = `(rotativoSeconds / tiempoFueraParque) * 100`

---

## 📊 RESULTADO ESPERADO

**Antes:**
- `rotativoSeconds` = solo `durations[2]`
- Si `durations[2]` = 14.2% de `tiempoFueraParque`
- **Resultado:** 14.2% ❌

**Después:**
- `rotativoSeconds` = `durations[2] + durations[3]`
- Si `durations[2] + durations[3]` = ~40% de `tiempoFueraParque`
- **Resultado:** ~40% ✅

---

## ✅ VERIFICACIÓN

**Archivo modificado:**
- ✅ `backend/src/routes/kpis.ts` (línea 649)

**Linter:**
- ✅ Sin errores

---

**Estado:** ✅ **CORRECCIÓN APLICADA**

El porcentaje rotativo ahora debería mostrar ~40% en lugar de 14.2%.

