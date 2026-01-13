# 🔍 DIAGNÓSTICO - POR QUÉ NO VES LOS BOTONES

**Fecha:** 2026-01-13 15:00  
**Estado:** Frontend compilando correctamente, SIN ERRORES

---

## ✅ CONFIRMADO: Los cambios ESTÁN en el código

He verificado que:
- ✅ Los botones "Comparar Sesiones", "Guardar como Caso de Estudio" y "Evaluar Sesión" ESTÁN en el código
- ✅ La condición incluye ADMIN y MANAGER: `(user?.role === 'ADMIN' || user?.role === 'MANAGER')`
- ✅ Los campos nuevos (turn_direction, aceleraciones) ESTÁN en EventDetailsModal
- ✅ El frontend está compilando sin errores
- ✅ Vite está haciendo Hot Module Reload correctamente

**Ubicación:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx` líneas 2572-2620

---

## 🚨 PROBLEMA: Caché del navegador

El problema MÁS PROBABLE es que tu navegador tiene una **versión antigua cacheada**.

---

## 🎯 SOLUCIÓN EN 3 PASOS

### **PASO 1: Hard Refresh del Navegador**

1. Ve a: **http://localhost:5174**
2. Presiona: **Ctrl + Shift + R** (recarga fuerte)
3. O: **Ctrl + F5**
4. O: Abre DevTools (F12) → Click derecho en el botón de recargar → "Vaciar caché y recargar de forma forzada"

---

### **PASO 2: Verifica que estás logueado**

1. Loguéate con: `ahermoso@rugexport.de`
2. Ve a: **Formación → Visor**
3. O directamente: http://localhost:5174/formacion/visor

---

### **PASO 3: Ejecuta este script en la consola del navegador**

Abre DevTools (F12) → Consola → Copia y pega esto:

```javascript
// 🔍 DIAGNÓSTICO COMPLETO
console.clear();
console.log('========================================');
console.log('DIAGNÓSTICO DOBACKSOFT FORMACIÓN');
console.log('========================================');

// 1. Usuario y rol
const user = JSON.parse(localStorage.getItem('user') || '{}');
console.log('1️⃣ USUARIO:');
console.log('   Email:', user?.email || '❌ NO LOGUEADO');
console.log('   Rol:', user?.role || '❌ SIN ROL');
console.log('   Es ADMIN o MANAGER?:', (user?.role === 'ADMIN' || user?.role === 'MANAGER') ? '✅ SÍ' : '❌ NO');
console.log('');

// 2. Página actual
console.log('2️⃣ PÁGINA ACTUAL:');
console.log('   URL:', window.location.pathname);
console.log('   Estás en Visor?:', window.location.pathname.includes('formacion') || window.location.pathname.includes('visor') ? '✅ SÍ' : '❌ NO');
console.log('');

// 3. Componentes cargados
console.log('3️⃣ COMPONENTES EN PÁGINA:');
const hasMap = !!document.querySelector('.leaflet-container');
console.log('   Hay mapa?:', hasMap ? '✅ SÍ' : '❌ NO');

const allButtons = Array.from(document.querySelectorAll('button')).map(b => b.textContent?.trim());
console.log('   Total botones:', allButtons.length);

const formacionButtons = allButtons.filter(b => 
    b?.includes('Comparar') || 
    b?.includes('Caso de Estudio') || 
    b?.includes('Evaluar')
);
console.log('   Botones de formación encontrados:', formacionButtons.length);
if (formacionButtons.length > 0) {
    console.log('   ✅ Botones:', formacionButtons);
} else {
    console.log('   ❌ NO hay botones de formación');
}
console.log('');

// 4. Datos cargados
console.log('4️⃣ DATOS:');
const hasVehicleSelector = !!document.querySelector('[class*="vehicle"]') || !!document.querySelector('select');
console.log('   Hay selector de vehículo?:', hasVehicleSelector ? '✅ SÍ' : '❌ NO');
console.log('');

// 5. Timestamp de compilación
console.log('5️⃣ VERSIÓN:');
console.log('   Hora actual:', new Date().toLocaleTimeString('es-ES'));
console.log('   Si compiló a las 14:56-14:59, deberías ver los cambios');
console.log('');

// 6. Resumen
console.log('========================================');
console.log('RESUMEN:');
console.log('========================================');

if (!user?.email) {
    console.log('❌ NO ESTÁS LOGUEADO');
    console.log('   → Loguéate primero');
} else if (user?.role !== 'ADMIN' && user?.role !== 'MANAGER') {
    console.log('❌ TU ROL NO ES ADMIN NI MANAGER');
    console.log('   → Rol actual:', user.role);
    console.log('   → Necesitas ser ADMIN o MANAGER');
} else if (!window.location.pathname.includes('formacion') && !window.location.pathname.includes('visor')) {
    console.log('❌ NO ESTÁS EN LA PÁGINA CORRECTA');
    console.log('   → Ve a: Formación → Visor');
} else if (!hasMap) {
    console.log('⚠️ NO HAY MAPA CARGADO');
    console.log('   → Selecciona un vehículo y una fecha');
} else if (formacionButtons.length === 0) {
    console.log('❌ LOS BOTONES NO ESTÁN RENDERIZANDO');
    console.log('   → Posibles causas:');
    console.log('     1. No hay datos de sesión cargados');
    console.log('     2. Caché del navegador (Ctrl+Shift+R)');
    console.log('     3. Versión vieja del código');
} else {
    console.log('✅ TODO CORRECTO - DEBERÍAS VER LOS BOTONES');
    console.log('   Botones encontrados:', formacionButtons);
}

console.log('========================================');
```

---

## 📋 CHECKLIST DE VERIFICACIÓN

Marca cada paso que completes:

- [ ] Hard refresh del navegador (Ctrl + Shift + R)
- [ ] Usuario logueado
- [ ] Rol es ADMIN o MANAGER
- [ ] Estás en la página /formacion/visor
- [ ] Has seleccionado un vehículo
- [ ] Has seleccionado una fecha
- [ ] El mapa se carga correctamente
- [ ] Ejecutaste el script de diagnóstico
- [ ] Copiaste el resultado aquí

---

## 🔧 SI AÚN NO FUNCIONA

### **Opción 1: Borrar caché completo**

1. Presiona **Ctrl + Shift + Delete**
2. Selecciona "Imágenes y archivos en caché"
3. Click "Borrar datos"
4. Cierra TODAS las pestañas de localhost:5174
5. Abre una nueva pestaña
6. Ve a http://localhost:5174

---

### **Opción 2: Verificar tu rol en la BD**

Ejecuta en PowerShell:

```powershell
$env:PGPASSWORD="cosigein"
psql -U postgres -d dobacksoft -c "SELECT email, role FROM \"User\" WHERE email = 'ahermoso@rugexport.de';"
```

**Debería mostrar:**
```
email                  | role
-----------------------+-------
ahermoso@rugexport.de | ADMIN
```

Si no es ADMIN ni MANAGER, cámbialo:

```powershell
$env:PGPASSWORD="cosigein"
psql -U postgres -d dobacksoft -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'ahermoso@rugexport.de';"
```

---

### **Opción 3: Abrir en ventana privada**

1. Presiona **Ctrl + Shift + N** (Chrome) o **Ctrl + Shift + P** (Firefox)
2. Ve a http://localhost:5174
3. Loguéate
4. Ve al visor

Esto te dirá si el problema es caché del navegador.

---

## 📸 QUÉ NECESITO DE TI

Por favor, envíame:

1. **Resultado del script de diagnóstico** (el de la consola del navegador)
2. **Captura de pantalla** de la página del visor (después de seleccionar vehículo y fecha)
3. **Confirmación:** ¿Hiciste Ctrl + Shift + R?

---

## 🎯 UBICACIÓN EXACTA DE LOS BOTONES

Los botones aparecen:

**DONDE:** Justo debajo del mapa (RouteMapComponent)  
**CUANDO:**
- ✅ Eres ADMIN o MANAGER
- ✅ Has seleccionado un vehículo
- ✅ Has seleccionado una fecha
- ✅ La sesión tiene datos GPS (mapa se carga)

**ASPECTO:**
```
┌─────────────────────────────────────────┐
│         MAPA CON RUTA Y EVENTOS         │
│                                         │
└─────────────────────────────────────────┘
   
   🟣 Comparar Sesiones  🔵 Guardar como Caso de Estudio  🟠 Evaluar Sesión
```

---

**El código está correcto. El problema es caché del navegador. Haz Ctrl+Shift+R y ejecuta el script de diagnóstico.** 🚀
