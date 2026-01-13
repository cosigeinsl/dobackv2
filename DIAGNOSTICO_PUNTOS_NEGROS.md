# 🔍 DIAGNÓSTICO: Puntos Negros no muestra eventos en el mapa

## ✅ PROGRESO ACTUAL

- [x] Error TDZ resuelto (`Cannot access 'events' before initialization`)
- [x] Backend compila sin errores
- [x] Frontend carga sin errores
- [ ] **PROBLEMA ACTUAL:** No se muestran eventos en el mapa

---

## 🧪 PRUEBAS A REALIZAR

### **1. Verificar que el backend devuelve datos**

```powershell
# Ejecutar en una PowerShell desde la raíz del proyecto:
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
npx ts-node scripts/test-hotspots-data.ts
```

**Resultado esperado:**
```
📍 1. Probando /critical-points...
   ✅ Status: 200
   📊 Clusters: 15
   
📊 2. Probando /ranking...
   ✅ Status: 200
   📊 Ranking items: 15
```

**Si muestra "📦 Clusters totales: 0"**, entonces el problema está en el backend (no hay datos).

**Si muestra clusters > 0**, entonces el problema está en el frontend (no los muestra).

---

### **2. Verificar datos en la base de datos**

```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
npx ts-node scripts/check-events-geog.ts
```

**Debe mostrar:**
```
Total eventos: 575
Con geog poblado: 575
Fechas: 2025-10-04 a 2025-12-09
```

---

### **3. Verificar el frontend (navegador)**

1. Abre las **DevTools del navegador** (F12)
2. Ve a la pestaña **Network**
3. Recarga la página de Puntos Negros
4. Busca las peticiones:
   - `/api/hotspots/critical-points`
   - `/api/hotspots/ranking`

**Verifica:**
- ✅ Status: 200 (OK)
- ✅ Response tiene `data.clusters.length > 0`
- ✅ Response tiene `data.ranking.length > 0`

**Si las peticiones fallan (status 500):**
- Revisa la **Console** del navegador para ver el error
- Revisa los **logs del backend** para ver el error del servidor

---

## 🔧 POSIBLES CAUSAS Y SOLUCIONES

### **Causa 1: Backend no devuelve datos**

**Síntoma:** El script `test-hotspots-data.ts` muestra "📦 Clusters totales: 0"

**Posibles razones:**
1. ❌ No hay eventos en `stability_events` para las fechas seleccionadas
2. ❌ Los eventos no tienen `geog` poblado
3. ❌ El `minFrequency=2` es muy alto (muy pocos eventos cerca)

**Soluciones:**
```powershell
# 1. Verificar eventos en BD:
npx ts-node scripts/check-events-geog.ts

# 2. Verificar SI values:
npx ts-node scripts/check-si-values.ts

# 3. Poblar geog si falta:
npx ts-node scripts/populate-geog.ts

# 4. Generar más eventos si faltan:
# (Desde Postman o navegador, autenticado como ADMIN)
POST http://localhost:9998/api/generate-events
Body: { "force": true }
```

---

### **Causa 2: Frontend no muestra los datos**

**Síntoma:** El script muestra "✅ HAY DATOS" pero el mapa está vacío

**Posibles razones:**
1. ❌ El componente de mapa no renderiza correctamente
2. ❌ Los datos tienen una estructura incorrecta
3. ❌ Hay un error JavaScript en el frontend (revisar Console)

**Soluciones:**
1. **Revisar Console del navegador (F12)**
   - Buscar errores en rojo
   - Buscar warnings relacionados con el mapa o clusters

2. **Verificar datos en DevTools > Network**
   - Click en la petición `/api/hotspots/ranking`
   - Ver la **Response** completa
   - Verificar que tenga esta estructura:
     ```json
     {
       "success": true,
       "data": {
         "ranking": [
           {
             "id": "...",
             "lat": 40.xxxx,
             "lng": -3.xxxx,
             "events": [ ... ],
             "frequency": 5
           }
         ]
       }
     }
     ```

3. **Limpiar caché del navegador**
   - Ctrl + Shift + Delete
   - Seleccionar "Cached images and files"
   - Recargar la página (Ctrl + F5)

---

### **Causa 3: Fechas incorrectas**

**Síntoma:** Los datos están en BD pero con fechas diferentes a las seleccionadas

**Solución:**
- **Fechas con datos reales:** `04/10/2025` a `09/12/2025`
- Asegúrate de seleccionar estas fechas en el filtro del frontend

---

## 📋 CHECKLIST DE VERIFICACIÓN

Marca cada item al completarlo:

- [ ] Backend está corriendo en puerto 9998
- [ ] Frontend está corriendo en puerto 5174
- [ ] Script `test-hotspots-data.ts` ejecutado
- [ ] Script muestra "✅ HAY DATOS" o "❌ PROBLEMA: No hay datos"
- [ ] DevTools > Network muestra status 200 para `/critical-points`
- [ ] DevTools > Network muestra status 200 para `/ranking`
- [ ] DevTools > Console no muestra errores
- [ ] Fechas seleccionadas: 04/10/2025 - 09/12/2025
- [ ] Usuario autenticado (ADMIN o MANAGER)

---

## 🚀 SIGUIENTE PASO

**Por favor, ejecuta el script de prueba y pégame el resultado:**

```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
npx ts-node scripts/test-hotspots-data.ts
```

Con esa información sabré si el problema está en el backend o en el frontend. 🎯
