# 🔄 Instrucciones: Reinicio del Backend

**Fecha:** 16 de Enero 2026  
**Estado:** ⚠️ **REINICIO REQUERIDO**

---

## ⚠️ **PROBLEMA ACTUAL**

Los endpoints `/api/speed/violations` y `/api/speed/critical-zones` están devolviendo **error 500** porque el backend está ejecutando código antiguo que tiene errores.

---

## ✅ **CORRECCIONES APLICADAS**

1. ✅ Agregado `select` explícito en `speedViolation.findMany()` (2 ocurrencias)
2. ✅ Mejorada construcción del objeto `timestamp` (eliminado `Object.assign`)
3. ✅ Corregidas referencias `operational_state_segments` → `operationalStateSegment`
4. ✅ Agregado `FIRE_TRUCK` al enum `VehicleType`
5. ✅ Agregado modelo `ScheduledReport` completo

---

## 🔄 **PASOS PARA REINICIAR**

### **Opción 1: Usar `iniciar.ps1` (Recomendado)**

```powershell
cd "C:\Users\Cosigein SL\Desktop\DobackSoft"
.\iniciar.ps1
```

Este script:
- ✅ Detiene procesos existentes en puertos 9998 y 5174
- ✅ Regenera Prisma Client
- ✅ Inicia backend y frontend
- ✅ Verifica que ambos servicios funcionen

### **Opción 2: Reinicio Manual**

#### **Paso 1: Detener Backend Actual**
1. Abrir la ventana de PowerShell donde corre el backend
2. Presionar `Ctrl+C` para detener el proceso
3. Esperar a que se detenga completamente

#### **Paso 2: Regenerar Prisma Client**
```powershell
cd "C:\Users\Cosigein SL\Desktop\DobackSoft"
npx prisma generate
```

#### **Paso 3: Reiniciar Backend**
```powershell
cd backend
npm run dev
```

---

## ✅ **VERIFICACIÓN POST-REINICIO**

Después de reiniciar, verificar en el navegador:

1. **Abrir consola del navegador** (F12)
2. **Ir a la página de velocidad** (`/dashboard/velocidad`)
3. **Verificar que NO aparezcan errores 500** en:
   - `GET /api/speed/violations`
   - `GET /api/speed/critical-zones`

### **Checklist de Verificación:**

- [ ] Backend iniciado sin errores en la consola
- [ ] No hay errores de `FIRE_TRUCK` en logs
- [ ] No hay errores de `speed_violations` en logs
- [ ] No hay errores de `operational_state_segments` en logs
- [ ] No hay errores de columna `existe` en logs
- [ ] Endpoint `/violations` responde con código 200
- [ ] Endpoint `/critical-zones` responde con código 200
- [ ] Los datos se muestran correctamente en el frontend

---

## 🐛 **SI PERSISTEN LOS ERRORES**

Si después de reiniciar siguen apareciendo errores 500:

1. **Verificar logs del backend** en la ventana de PowerShell
2. **Buscar el mensaje de error específico**
3. **Compartir el error completo** para diagnóstico

### **Comandos de Diagnóstico:**

```powershell
# Verificar que Prisma Client está actualizado
cd "C:\Users\Cosigein SL\Desktop\DobackSoft"
npx prisma generate --schema=prisma/schema.prisma

# Verificar estructura de tabla en BD (opcional)
# Ejecutar: scripts/verificar-speed-violations.sql en pgAdmin
```

---

## 📝 **NOTAS**

- El backend **debe reiniciarse completamente** para cargar el código actualizado
- Los cambios en Prisma schema requieren regenerar Prisma Client
- El frontend puede seguir funcionando mientras se reinicia el backend
- Los errores 500 desaparecerán una vez que el backend use el código corregido

---

**Última actualización:** 16 de Enero 2026  
**Estado:** ⚠️ Pendiente reinicio del backend
