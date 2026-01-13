# 🔧 APLICAR CONSTRAINT ÚNICO MANUALMENTE

**Fecha:** 13 de enero de 2026  
**Razón:** Sistema de migrations Prisma tiene problemas con migrations previas  
**Solución:** Aplicar constraint directamente con SQL

---

## ⚠️ IMPORTANTE

El constraint único **previene eventos duplicados** con la misma combinación de:
- `session_id` + `timestamp` + `type`

Esto es **crítico** para Fase -1 (idempotencia del detector).

---

## 🚀 OPCIÓN 1: SQL Directo (Recomendado)

### Paso 1: Conectar a PostgreSQL

```bash
# Opción A: psql
psql -U postgres -d dobacksoft

# Opción B: pgAdmin o cualquier cliente SQL
```

### Paso 2: Verificar si ya existe

```sql
SELECT constraint_name 
FROM information_schema.table_constraints 
WHERE table_name = 'stability_events' 
AND constraint_name = 'unique_event_per_session';
```

**Si devuelve resultado:** ✅ Ya existe, NO ejecutar Paso 3  
**Si está vacío:** ⚠️ No existe, ejecutar Paso 3

### Paso 3: Aplicar Constraint

```sql
ALTER TABLE stability_events 
ADD CONSTRAINT unique_event_per_session 
UNIQUE (session_id, timestamp, type);
```

### Paso 4: Verificar

```sql
-- Debe devolver 1 fila
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints 
WHERE table_name = 'stability_events' 
AND constraint_name = 'unique_event_per_session';
```

**Output esperado:**
```
constraint_name          | constraint_type
unique_event_per_session | UNIQUE
```

---

## 🚀 OPCIÓN 2: Script SQL Seguro (Con Verificación)

Ejecutar el archivo creado:

```bash
psql -U postgres -d dobacksoft -f backend/prisma/migrations/manual_add_unique_event_constraint.sql
```

Este script:
- ✅ Verifica si constraint ya existe
- ✅ Solo lo crea si no existe
- ✅ Muestra mensaje de confirmación
- ✅ Verifica que se creó correctamente

---

## 🚀 OPCIÓN 3: Prisma DB Push (Alternativa)

Si prefieres no usar SQL directo:

```bash
cd backend
npx prisma db push
```

**⚠️ Advertencia:** `db push` sincroniza schema sin crear migration. Úsalo solo en desarrollo.

---

## ✅ VALIDAR QUE FUNCIONA

### Test 1: Intentar insertar duplicado

```sql
-- Insertar evento
INSERT INTO stability_events (id, session_id, timestamp, type, severity)
VALUES (
    gen_random_uuid()::text,
    'test-session-123',
    '2025-01-01 10:00:00',
    'CURVA_PELIGROSA',
    'GRAVE'
);

-- Intentar duplicado (DEBE FALLAR)
INSERT INTO stability_events (id, session_id, timestamp, type, severity)
VALUES (
    gen_random_uuid()::text,
    'test-session-123',          -- Mismo
    '2025-01-01 10:00:00',       -- Mismo
    'CURVA_PELIGROSA',           -- Mismo
    'MODERADA'
);

-- Esperado: ERROR duplicate key value violates unique constraint "unique_event_per_session"
```

### Test 2: Permitir mismo tipo en timestamp diferente

```sql
-- Esto DEBE funcionar (timestamp diferente)
INSERT INTO stability_events (id, session_id, timestamp, type, severity)
VALUES (
    gen_random_uuid()::text,
    'test-session-123',
    '2025-01-01 10:00:01',  -- +1 segundo
    'CURVA_PELIGROSA',
    'GRAVE'
);

-- Esperado: OK (sin error)
```

### Test 3: Limpiar tests

```sql
DELETE FROM stability_events 
WHERE session_id = 'test-session-123';
```

---

## 🎯 CRITERIO DE ÉXITO

- ✅ Constraint existe en BD
- ✅ Duplicados (session, timestamp, type) fallan
- ✅ Diferentes timestamps/tipos permiten inserción
- ✅ Prisma client generado con constraint
- ✅ Tests de idempotencia pasan

---

## 📞 PRÓXIMOS PASOS DESPUÉS DE APLICAR

Una vez aplicado el constraint:

1. **Verificar en código:**
```typescript
// Debe funcionar sin error
await prisma.stability_events.upsert({
    where: {
        unique_event_per_session: {
            session_id: 'test',
            timestamp: new Date(),
            type: 'TEST'
        }
    },
    create: { /* ... */ },
    update: {}
});
```

2. **Ejecutar tests:**
```bash
npm run test -- EventDetectorFactory.test.ts
```

3. **Continuar con Fase 0:**
- Mapping ejes IMU
- Script de coherencia
- Integración completa

---

## ⚠️ TROUBLESHOOTING

### Error: "constraint already exists"
✅ Perfecto, significa que ya estaba aplicado. No hacer nada.

### Error: "table stability_events does not exist"
❌ Problema serio. Verificar que BD está inicializada correctamente.

### Error: "violates unique constraint" en producción
✅ Esperado. Significa que el constraint funciona. El código debe usar `upsert` en lugar de `create`.

---

## 📝 RESUMEN

**Situación:** Sistema de migrations Prisma con errores previos  
**Solución:** Aplicar constraint SQL manualmente  
**Archivo SQL:** `backend/prisma/migrations/manual_add_unique_event_constraint.sql`  
**Recomendación:** Opción 2 (script SQL seguro con verificación)

**Estado:** 
- ✅ Prisma client generado (reconoce constraint)
- ⏳ Constraint pendiente de aplicar en BD
- ✅ Código listo para usar constraint
