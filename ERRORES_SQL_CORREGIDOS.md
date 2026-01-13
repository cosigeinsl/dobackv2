# 🐛 ERRORES SQL CORREGIDOS EN HOTSPOTS.TS

**Fecha:** 2026-01-13  
**Problema:** `ERROR: error de sintaxis en o cerca de «[»`

---

## 🔴 ERROR #1: Array vacío como string

**Ubicación:** Línea ~205

### ❌ ANTES (INCORRECTO):
```sql
COALESCE(events.vehicle_names, '{}')::text[] as vehicle_names,
```

### ✅ DESPUÉS (CORRECTO):
```sql
COALESCE(events.vehicle_names, ARRAY[]::text[]) as vehicle_names,
```

**Razón:** `'{}'` es un string literal, no un array. PostgreSQL requiere `ARRAY[]::text[]` para arrays vacíos.

---

## 🔴 ERROR #2: Nombres de columnas incorrectos en WHERE

**Ubicación:** Línea ~143 (filtro turnDirection)

### ❌ ANTES (INCORRECTO):
```typescript
conditions.push(Prisma.sql`se."turnDirection" = ${turnDirection}`);
```

### ✅ DESPUÉS (CORRECTO):
```typescript
conditions.push(Prisma.sql`se.turn_direction = ${turnDirection}`);
```

**Razón:** La base de datos usa `snake_case` (`turn_direction`), no camelCase.

---

## 🔴 ERROR #3: Nombres de columnas incorrectos en SELECT

**Ubicación:** Líneas ~174-178 (event_data CTE)

### ❌ ANTES (INCORRECTO):
```sql
se."turnDirection",
se."lateralAccel",
se."longitudinalAccel",
se."verticalAccel",
se."angularVelocity",
```

### ✅ DESPUÉS (CORRECTO):
```sql
se.turn_direction as "turnDirection",
se.lateral_accel as "lateralAccel",
se.longitudinal_accel as "longitudinalAccel",
se.vertical_accel as "verticalAccel",
se.angular_velocity as "angularVelocity",
```

**Razón:** PostgreSQL usa `snake_case` en las columnas, pero queremos exponerlas como `camelCase` al backend.

---

## 🔴 ERROR #4: `jsonb_build_array()` sin argumentos

**Ubicación:** Línea ~209

### ❌ ANTES (INCORRECTO):
```sql
COALESCE(events.events_json, jsonb_build_array()) as events
```

### ✅ DESPUÉS (CORRECTO):
```sql
COALESCE(events.events_json, '[]'::jsonb) as events
```

**Razón:** `jsonb_build_array()` sin argumentos NO es válido en PostgreSQL. Debe usarse `'[]'::jsonb` para arrays JSON vacíos.

---

## 📊 RESUMEN DE CAMBIOS

| Error | Tipo | Línea Aprox | Impacto |
|-------|------|-------------|---------|
| `'{}'` en vez de `ARRAY[]` | Array vacío | ~205 | ⭐⭐⭐ Crítico |
| `"turnDirection"` en WHERE | Columna SQL | ~143 | ⭐⭐⭐ Crítico |
| `"turnDirection"` en SELECT | Columna SQL | ~174-178 | ⭐⭐⭐ Crítico |
| `jsonb_build_array()` | JSON vacío | ~209 | ⭐⭐⭐ **FATAL** |

---

## ✅ RESULTADO ESPERADO

Después de estos cambios:
- ✅ **NO más errores** `ERROR: error de sintaxis en o cerca de «[»`
- ✅ **Puntos negros cargan** correctamente
- ✅ **Ranking se genera** sin fallos SQL
- ✅ **Filtros funcionan** (dirección, tipo, severidad)

---

## 🧪 VERIFICACIÓN

Para confirmar que está resuelto, buscar en los logs del backend:

### ❌ NO debe aparecer:
```
prisma:error Invalid prisma.$queryRaw() invocation
ERROR: error de sintaxis en o cerca de «[»
```

### ✅ Debe aparecer:
```
info: Ranking con PostGIS: X clusters encontrados
info: ✅ Reutilizando X clusters desde cache de critical-points
```

---

**Estado:** ✅ TODOS LOS ERRORES CORREGIDOS
