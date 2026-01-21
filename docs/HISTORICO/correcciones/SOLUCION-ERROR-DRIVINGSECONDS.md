# 🔧 Solución: Error "Unknown field 'drivingSeconds' for select statement on model 'VehicleKPI'"

**Fecha:** 2026-01-13  
**Error:** `Unknown field 'drivingSeconds' for select statement on model 'VehicleKPI'`

---

## 🔴 Problema

El código está intentando seleccionar campos que **NO existen** en el modelo `VehicleKPI`:

```typescript
// ❌ INCORRECTO - Causa el error
const kpis = await prisma.vehicleKPI.findMany({
  where: {
    date: new Date("2025-10-21T00:00:00.000Z")
  },
  select: {
    id: true,
    drivingSeconds: true,  // ❌ Este campo NO EXISTE
    distanceKm: true,      // ❌ Este campo NO EXISTE
    averageSpeed: true,    // ❌ Este campo NO EXISTE
    vehicleId: true
  }
});
```

---

## ✅ Campos Disponibles en VehicleKPI

Según el schema de Prisma, `VehicleKPI` tiene estos campos:

```typescript
model VehicleKPI {
  id               String   @id
  vehicleId        String
  date             DateTime
  clave2Minutes    Int       // Tiempo con rotativo ON fuera de parque
  clave5Minutes    Int       // Tiempo con rotativo OFF fuera de parque
  outOfParkMinutes Int       // Tiempo total fuera de parque
  eventsHigh       Int       // Eventos críticos
  eventsModerate   Int       // Eventos moderados
  timeInWorkshop   Int       // Tiempo en taller
  createdAt        DateTime
  updatedAt        DateTime
  Vehicle          Vehicle   // Relación
}
```

---

## 🛠️ Soluciones

### **Solución 1: Usar Campos Correctos**

```typescript
// ✅ CORRECTO
const kpis = await prisma.vehicleKPI.findMany({
  where: {
    date: new Date("2025-10-21T00:00:00.000Z")
  },
  select: {
    id: true,
    vehicleId: true,
    date: true,
    clave2Minutes: true,
    clave5Minutes: true,
    outOfParkMinutes: true,
    eventsHigh: true,
    eventsModerate: true,
    timeInWorkshop: true
  }
});

// Calcular drivingSeconds desde los campos disponibles
const drivingSeconds = (kpis[0].clave2Minutes + kpis[0].clave5Minutes) * 60;
```

### **Solución 2: Usar AdvancedVehicleKPI**

Si necesitas más campos (como `distanceKm`, `averageSpeed`), usa `AdvancedVehicleKPI`:

```typescript
// ✅ CORRECTO - Usar AdvancedVehicleKPI
const kpis = await prisma.advancedVehicleKPI.findMany({
  where: {
    date: new Date("2025-10-21T00:00:00.000Z")
  },
  select: {
    vehicleId: true,
    date: true,
    tiempoEnMovimiento: true,  // Equivalente a drivingSeconds
    distanciaRecorrida: true,  // Equivalente a distanceKm
    clave2Minutes: true,
    clave5Minutes: true
  }
});

// Calcular velocidad promedio
const drivingHours = kpis[0].tiempoEnMovimiento / 3600;
const averageSpeed = kpis[0].distanciaRecorrida / drivingHours;
```

### **Solución 3: Usar el Validador**

Se creó un validador en `backend/src/utils/vehicleKPIValidator.ts`:

```typescript
import { validateVehicleKPISelect, createValidVehicleKPISelect } from '../utils/vehicleKPIValidator';

// Validar antes de ejecutar
const validation = validateVehicleKPISelect({
  drivingSeconds: true,  // ❌ Esto causará error
  vehicleId: true
});

if (!validation.valid) {
  console.error('Errores:', validation.errors);
  console.log('Sugerencias:', validation.suggestions);
}

// Crear select válido automáticamente
const validSelect = createValidVehicleKPISelect([
  'id',
  'vehicleId',
  'clave2Minutes',
  'clave5Minutes'
]);
```

---

## 🔍 Origen del Error

El error viene de código ejecutado dinámicamente (`[eval].ts:1:72`), lo que sugiere:

1. **Prisma Studio** - Consola interactiva donde se ejecuta código manualmente
2. **Scripts de prueba** - Código ejecutado en REPL o consola
3. **Código legacy** - Código antiguo que no se actualizó después de cambios en el schema

---

## 📋 Checklist de Corrección

- [ ] Buscar código que use `drivingSeconds` con `VehicleKPI`
- [ ] Reemplazar por campos correctos (`clave2Minutes`, `clave5Minutes`)
- [ ] O migrar a `AdvancedVehicleKPI` si se necesitan más campos
- [ ] Validar consultas antes de ejecutarlas
- [ ] Actualizar documentación si es necesario

---

## 🚨 Prevención

Para evitar este error en el futuro:

1. **Usar TypeScript estricto** - Prisma genera tipos que previenen estos errores
2. **Validar consultas** - Usar el validador antes de ejecutar
3. **Documentar campos** - Mantener documentación actualizada del schema
4. **Tests** - Añadir tests que validen las consultas

---

## 📝 Notas

- `VehicleKPI` es un modelo **simple** con campos básicos
- `AdvancedVehicleKPI` es un modelo **completo** con más campos calculados
- Si necesitas campos avanzados, usa `AdvancedVehicleKPI` en lugar de `VehicleKPI`

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
