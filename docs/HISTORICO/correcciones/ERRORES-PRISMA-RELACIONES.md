# 🔧 Errores de Relaciones Prisma - Capitalización

**Fecha:** 2026-01-13  
**Problema:** Errores de capitalización en nombres de relaciones de Prisma

---

## 🔴 Errores Encontrados

### **Error 1: `session` vs `Session`**

```typescript
// ❌ INCORRECTO - Causa el error
const segments = await prisma.operational_state_segments.findMany({
  where: {
    session: {  // ❌ Minúscula - NO EXISTE
      startTime: {
        gte: new Date("2025-10-11T00:00:00.000Z"),
        lt: new Date("2025-10-12T00:00:00.000Z")
      }
    }
  }
});

// ✅ CORRECTO
const segments = await prisma.operational_state_segments.findMany({
  where: {
    Session: {  // ✅ Mayúscula - CORRECTO
      startTime: {
        gte: new Date("2025-10-11T00:00:00.000Z"),
        lt: new Date("2025-10-12T00:00:00.000Z")
      }
    }
  }
});
```

**Mensaje de error:**
```
Unknown argument `session`. Did you mean `Session`?
```

---

### **Error 2: `vehicle` vs `Vehicle`**

```typescript
// ❌ INCORRECTO - Causa el error
const sessions = await prisma.session.findMany({
  include: {
    vehicle: true  // ❌ Minúscula - NO EXISTE
  }
});

// ✅ CORRECTO
const sessions = await prisma.session.findMany({
  include: {
    Vehicle: true  // ✅ Mayúscula - CORRECTO
  }
});
```

**Mensaje de error:**
```
Unknown field `vehicle` for include statement on model `Session`.
Available options are listed in green.
```

---

## 📋 Regla General de Prisma

En Prisma, los nombres de **relaciones** deben coincidir **exactamente** con el nombre del modelo:

- Modelo: `Session` → Relación: `Session` (mayúscula)
- Modelo: `Vehicle` → Relación: `Vehicle` (mayúscula)
- Modelo: `VehicleKPI` → Relación: `Vehicle` (si existe la relación)

---

## 🛠️ Soluciones

### **Solución 1: Usar nombres correctos**

Siempre usar el nombre del modelo con la primera letra en mayúscula:

```typescript
// ✅ CORRECTO
prisma.operational_state_segments.findMany({
  where: {
    Session: { ... }  // ✅ Mayúscula
  }
});

prisma.session.findMany({
  include: {
    Vehicle: true  // ✅ Mayúscula
  }
});
```

### **Solución 2: Verificar schema.prisma**

Revisar el schema para confirmar los nombres de relaciones:

```prisma
model operational_state_segments {
  sessionId String
  Session   Session @relation(...)  // ← Nombre de la relación
}

model Session {
  vehicleId String
  Vehicle   Vehicle @relation(...)  // ← Nombre de la relación
}
```

### **Solución 3: Usar TypeScript**

TypeScript ayuda a detectar estos errores en tiempo de compilación:

```typescript
// TypeScript mostrará error si usas minúscula
const segments = await prisma.operational_state_segments.findMany({
  where: {
    session: { ... }  // ❌ Error de tipo
  }
});
```

---

## 🔍 Origen de los Errores

Estos errores vienen de código ejecutado dinámicamente (`[eval].ts`), probablemente desde:

1. **Prisma Studio** - Consola interactiva
2. **Scripts REPL** - Código ejecutado manualmente
3. **Scripts de prueba** - Código legacy no actualizado

---

## ✅ Checklist de Corrección

- [ ] Buscar código que use `session` (minúscula) → cambiar a `Session`
- [ ] Buscar código que use `vehicle` (minúscula) → cambiar a `Vehicle`
- [ ] Verificar todas las relaciones en el código
- [ ] Usar TypeScript estricto para prevenir errores
- [ ] Actualizar documentación si es necesario

---

## 📝 Notas

- Prisma es **case-sensitive** para nombres de relaciones
- Los nombres deben coincidir exactamente con el schema
- TypeScript ayuda a prevenir estos errores
- Los errores vienen principalmente de código ejecutado dinámicamente

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
