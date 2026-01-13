# 🐛 BUGS CORREGIDOS - Puntos Negros (Hotspots)

**Fecha:** 2026-01-13  
**Problema:** "Puntos negros no carga nada" + Error SQL `error de sintaxis en o cerca de «[»`

---

## 🔍 DIAGNÓSTICO

**Error en backend:**
```
prisma:error
Invalid `prisma.$queryRaw()` invocation:
Raw query failed. Code: `42601`. Message: `ERROR: error de sintaxis en o cerca de «[»`
```

**Síntoma en frontend:**
- Mapa vacío (sin clusters)
- Ranking vacío (0 elementos)
- Debug logs muestran: `clustersDataClusters: undefined`

---

## 🐛 BUGS ENCONTRADOS Y CORREGIDOS

### Bug #1: Array vacío con sintaxis incorrecta
**Archivo:** `backend/src/routes/hotspots.ts` línea 205

**Problema:**
```sql
-- ❌ ANTES (sintaxis incorrecta para PostgreSQL)
COALESCE(events.vehicle_names, '{}')::text[]
```

**Solución:**
```sql
-- ✅ AHORA (sintaxis correcta)
COALESCE(events.vehicle_names, ARRAY[]::text[])
```

**Causa:** PostgreSQL no puede hacer cast directo de string literal `'{}'` a `text[]`.

---

### Bug #2: Nombres de columnas en camelCase en lugar de snake_case
**Archivo:** `backend/src/routes/hotspots.ts` líneas 143, 174-178

**Problema:**
```typescript
// ❌ ANTES (columnas no existen en BD con estos nombres)
conditions.push(Prisma.sql`se."turnDirection" = ${turnDirection}`);

SELECT 
    se."turnDirection",
    se."lateralAccel",
    se."longitudinalAccel",
    se."verticalAccel",
    se."angularVelocity"
FROM stability_events se
```

**Solución:**
```typescript
// ✅ AHORA (nombres correctos de BD + alias)
conditions.push(Prisma.sql`se.turn_direction = ${turnDirection}`);

SELECT 
    se.turn_direction as "turnDirection",
    se.lateral_accel as "lateralAccel",
    se.longitudinal_accel as "longitudinalAccel",
    se.vertical_accel as "verticalAccel",
    se.angular_velocity as "angularVelocity"
FROM stability_events se
```

**Causa:** 
- Las columnas en PostgreSQL son `turn_direction`, `lateral_accel`, etc. (snake_case)
- El código intentaba acceder a `turnDirection`, `lateralAccel`, etc. (camelCase)
- Prisma requiere alias explícitos para mapear snake_case → camelCase

---

## ✅ CORRECCIONES APLICADAS

### 1. Reemplazado `'{}'` por `ARRAY[]::text[]`
**Línea 205:**
```diff
- COALESCE(events.vehicle_names, '{}')::text[]
+ COALESCE(events.vehicle_names, ARRAY[]::text[])
```

### 2. Corregidos filtros de búsqueda
**Línea 143:**
```diff
- conditions.push(Prisma.sql`se."turnDirection" = ${turnDirection}`);
+ conditions.push(Prisma.sql`se.turn_direction = ${turnDirection}`);
```

### 3. Corregidos nombres de columnas en SELECT
**Líneas 174-178:**
```diff
- se."turnDirection",
- se."lateralAccel",
- se."longitudinalAccel",
- se."verticalAccel",
- se."angularVelocity",
+ se.turn_direction as "turnDirection",
+ se.lateral_accel as "lateralAccel",
+ se.longitudinal_accel as "longitudinalAccel",
+ se.vertical_accel as "verticalAccel",
+ se.angular_velocity as "angularVelocity",
```

---

## 🎯 RESULTADO ESPERADO

Después de reiniciar el sistema:

✅ **Puntos Negros debe mostrar:**
1. Mapa con clusters de eventos (círculos de colores)
2. Ranking de puntos negros en panel lateral
3. Filtros funcionando:
   - Por dirección (Derecha/Izquierda/Frontal)
   - Por tipo de evento (CURVA/FRENADA/ACELERACION)
   - Por severidad (Grave/Moderada/Leve)

✅ **Backend NO debe mostrar:**
- ❌ Errores de sintaxis SQL
- ❌ `ERROR: error de sintaxis en o cerca de «[»`
- ❌ `Invalid prisma.$queryRaw() invocation`

---

## 🧪 CÓMO VERIFICAR QUE ESTÁ ARREGLADO

### 1. Verificar backend sin errores:
```powershell
# Ver últimas líneas del log
Get-Content logs\backend_*.log -Tail 20
```

**Debe mostrar:**
```
info: ✅ Clustering PostGIS completado: X clusters
info: GET /critical-points?... {"status":200}
```

**NO debe mostrar:**
```
prisma:error Invalid `prisma.$queryRaw()` invocation
```

### 2. Verificar frontend carga datos:
**Abrir consola del navegador (F12):**
```
[INFO] 🔍 HOTSPOTS DEBUG - Final data extraction: 
  clustersArrayLength: 5  ← Debe ser > 0
  rankingArrayLength: 5   ← Debe ser > 0
```

**NO debe mostrar:**
```
clustersArrayLength: 0  ← ❌ MALO
```

### 3. Verificar mapa muestra clusters:
- Abrir **Estabilidad → Puntos Negros**
- Debe aparecer círculos de colores en el mapa
- Panel lateral debe mostrar ranking de zonas

---

## 📝 LECCIONES APRENDIDAS

1. **Prisma + PostgreSQL:** Los nombres de columnas snake_case requieren alias explícitos para mapear a camelCase
2. **Arrays vacíos:** Usar `ARRAY[]::tipo[]` en lugar de `'{}'::tipo[]`
3. **Debugging:** Logs de Prisma (`prisma:error`) son críticos para encontrar errores SQL
4. **Campo en BD ≠ Campo en TypeScript:** Siempre verificar nombres reales de columnas

---

## 🚀 ESTADO ACTUAL

- ✅ **Bug #1 CORREGIDO** - Arrays con sintaxis correcta
- ✅ **Bug #2 CORREGIDO** - Nombres de columnas correctos
- ✅ **Sistema reiniciado** - Esperando verificación de usuario

**Próximo paso:** Usuario debe probar Puntos Negros y confirmar que funciona.

---

**Fin del documento**
