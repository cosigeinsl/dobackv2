# ✅ PLAN CORREGIDO: Resumen de Cambios Aplicados

**Fecha:** 13 de enero de 2026  
**Basado en:** Observaciones de Tato sobre el plan original

---

## 📊 CAMBIOS PRINCIPALES

### ❌ Plan Original (Problemas)
- 9 fases sin Fase 0 de coherencia
- Fase 3 crea tabla nueva `road_impacts` (scope creep)
- SQL migrations manual (`database/migrations/*.sql`)
- Usa MUI en frontend (proyecto es Tailwind+shadcn)
- ContextualEngine sin cache (queries por evento)
- 10 detectores compuestos con FFT
- ML/externos/crowdsourcing como fases regulares
- 16-22 sprints estimados

### ✅ Plan Corregido (Solucionado)
- **FASE 0 OBLIGATORIA**: Coherencia firmware-backend
- Fase 3A simple: Solo `stability_events`, sin tabla nueva
- **Solo Prisma migrations** (no SQL manual)
- **Solo Tailwind+shadcn/ui** (no MUI)
- ContextualEngine con **cache por sesión**
- Solo **3 detectores simples** (sin FFT)
- ML/externos/crowdsourcing movido a **R&D posterior**
- **7-10 sprints MVP** (después R&D si aplica)

---

## 🔴 FASE 0: COHERENCIA FIRMWARE-BACKEND (NUEVA - CRÍTICA)

### Por Qué es Obligatoria

Del firmware (`sur18` línea 1580):
```cpp
SI = 1 - k1 * (phi1 / phi1crit) - k2 * (gyavg / wcrit)²
```

**Casos problemáticos NO manejados:**
1. **SI < 0**: Giro extremadamente rápido (wcrit excedido)
2. **SI = 0**: Inclinación exactamente en ángulo crítico
3. **SI > 1.2**: Mal convertido desde porcentaje

**Backend actual** ([`backend/src/utils/severity.ts`](backend/src/utils/severity.ts)):
- Función `normalizeSI` intenta normalizar
- ⚠️ **No queda claro cómo maneja SI=0 o SI<0**
- Puede caer a fallback incorrecto

### Qué Incluye Fase 0

**0.1. Validador de SI Robusto** (`backend/src/utils/siValidator.ts`)
```typescript
interface SIValidationResult {
    si_raw: number;        // Original firmware
    si_clamped: number;    // Limitado [0, 1]
    si_normalized: number; // Para clasificación
    is_valid: boolean;
    warning?: string;
}

// Maneja SI negativo, cero, >1, porcentajes, etc.
```

**0.2. Mapping Canónico de Ejes** (`backend/src/utils/imuAxesMapping.ts`)
```typescript
// Documentar confirmado del firmware:
// - ax > 0 = derecha (línea 1730)
// - ay < 0 = frenada
// - roll = atan(ax/az)
// Validar coherencia en todos los detectores
```

**0.3. Documentar Unidades** (`docs/EVENTOS/UNIDADES_Y_CONVERSIONES.md`)
```
Firmware: mg → Parser: /100 → BD: m/s² → Detectores: ?
```
**Evitar:** `if (az > 1.5)` pensando Gs cuando es m/s² (debería ser >14.7)

**0.4. Script de Validación** (`validate-firmware-backend-coherence.ts`)
- Procesar 1000 eventos aleatorios
- Validar SI ranges, ejes coherentes, unidades correctas
- **Criterio:** 0 errores críticos, >95% coherencia

**⚠️ SIN FASE 0, TODO LO DEMÁS PUEDE ESTAR SOBRE BUG SILENCIOSO**

#### Corto Plazo (1-2 sprints) - DESPUÉS DE FASE 0

**1. Completar uso de `turnDirection` en frontend** ⭐⭐⭐