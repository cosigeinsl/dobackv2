# 🔍 Análisis de Errores Encontrados

**Fecha:** 2026-01-13  
**Fuente:** `backend/logs/rejections.log` y `backend/logs/exceptions.log`

---

## 📊 Resumen Ejecutivo

**Total de errores encontrados:** 55,930
- `exceptions.log`: 55,905 errores
- `rejections.log`: 25 errores

---

## 🔴 ERROR CRÍTICO IDENTIFICADO

### **Error: Unknown field 'drivingSeconds' for select statement on model 'VehicleKPI'**

**Ubicación del error:**
- Archivo: `[eval].ts:1:72` (código ejecutado dinámicamente)
- Modelo: `VehicleKPI`
- Campo problemático: `drivingSeconds`

**Mensaje completo:**
```
Invalid `prisma.vehicleKPI.findMany()` invocation:

{
  where: {
    date: new Date("2025-10-21T00:00:00.000Z")
  },
  select: {
    id: true,
    drivingSeconds: true,  // ❌ ESTE CAMPO NO EXISTE
    distanceKm: true,
    averageSpeed: true,
    vehicleId: true,
    ...
  }
}

Unknown field `drivingSeconds` for select statement on model `VehicleKPI`.
```

---

## 📋 Análisis del Modelo VehicleKPI

### **Campos Disponibles (según schema.prisma):**

```prisma
model VehicleKPI {
  id               String   @id
  vehicleId        String
  date             DateTime
  clave2Minutes    Int
  clave5Minutes    Int
  outOfParkMinutes Int
  eventsHigh       Int
  eventsModerate   Int
  timeInWorkshop   Int
  createdAt        DateTime
  updatedAt        DateTime
  Vehicle          Vehicle  @relation(...)
}
```

### **Campos que NO existen:**
- ❌ `drivingSeconds` (causa del error)
- ❌ `distanceKm`
- ❌ `averageSpeed`

---

## 🔍 Posibles Orígenes del Error

### **1. Código Ejecutado Dinámicamente**
El error viene de `[eval].ts:1:72`, lo que sugiere:
- Prisma Studio (consola interactiva)
- Script ejecutado manualmente
- Código generado dinámicamente

### **2. Código Legacy o Deprecated**
Puede ser código antiguo que:
- Usa campos que fueron eliminados del schema
- No se actualizó después de cambios en el modelo

### **3. Confusión con Otro Modelo**
El código puede estar confundiendo:
- `VehicleKPI` (modelo simple)
- `AdvancedVehicleKPI` (modelo más completo)

---

## 🛠️ Soluciones Propuestas

### **Solución 1: Verificar Prisma Studio**
Si estás usando Prisma Studio, verifica que no estés intentando seleccionar campos que no existen.

### **Solución 2: Buscar Código Legacy**
Buscar y corregir código que intente usar `drivingSeconds` de `VehicleKPI`:

```typescript
// ❌ INCORRECTO
const kpis = await prisma.vehicleKPI.findMany({
  select: {
    drivingSeconds: true  // Este campo no existe
  }
});

// ✅ CORRECTO - Usar campos disponibles
const kpis = await prisma.vehicleKPI.findMany({
  select: {
    id: true,
    vehicleId: true,
    date: true,
    clave2Minutes: true,
    clave5Minutes: true,
    outOfParkMinutes: true
  }
});
```

### **Solución 3: Usar AdvancedVehicleKPI**
Si necesitas `drivingSeconds`, usar el modelo correcto:

```typescript
// ✅ Usar AdvancedVehicleKPI que tiene más campos
const kpis = await prisma.advancedVehicleKPI.findMany({
  select: {
    tiempoEnMovimiento: true,  // Equivalente a drivingSeconds
    distanciaRecorrida: true
  }
});
```

---

## 📊 Otros Errores en Logs

### **exceptions.log:**
- 55,905 errores totales
- Mayoría son errores de Prisma (campos no encontrados, constraints, etc.)
- Algunos pueden ser errores de validación

### **rejections.log:**
- 25 errores de promesas rechazadas
- Principalmente relacionados con Prisma Client

---

## ✅ Recomendaciones

### **Inmediatas:**
1. **Buscar código que use `drivingSeconds` con `VehicleKPI`**
2. **Verificar Prisma Studio** si está en uso
3. **Regenerar Prisma Client** si hay discrepancias

### **A Mediano Plazo:**
1. **Migrar a `AdvancedVehicleKPI`** si se necesitan más campos
2. **Deprecar `VehicleKPI`** si ya no se usa
3. **Añadir validación** para prevenir estos errores

---

## 🔧 Comandos para Investigar Más

### **Buscar uso de drivingSeconds:**
```powershell
Get-Content backend\logs\rejections.log | Select-String "drivingSeconds" -Context 5
```

### **Ver errores más recientes:**
```powershell
Get-Content backend\logs\rejections.log -Tail 50
```

### **Buscar en código:**
```powershell
# Buscar en código fuente
Select-String -Path "backend\src\**\*.ts" -Pattern "drivingSeconds.*vehicleKPI" -Recursive
```

---

## 📝 Notas

- El error puede estar en código ejecutado dinámicamente (Prisma Studio, scripts interactivos)
- No se encontró el código exacto en los archivos del proyecto
- El modelo `VehicleKPI` es más simple que `AdvancedVehicleKPI`
- Considerar usar `AdvancedVehicleKPI` para casos más complejos

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
