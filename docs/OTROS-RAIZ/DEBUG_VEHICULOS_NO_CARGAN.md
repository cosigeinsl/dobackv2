# 🔍 DEBUG: Vehículos y Parques No Se Muestran

**Problema:** Los selectores de parques y vehículos no se muestran en el visor de formación

---

## ✅ LO QUE SABEMOS QUE FUNCIONA

Según los logs:
- ✅ Backend corriendo en puerto 9998
- ✅ Frontend corriendo en puerto 5174
- ✅ Usuario autenticado correctamente
- ✅ Endpoint `/api/dashboard/vehicles` responde
- ✅ **8 vehículos obtenidos desde backend**
- ✅ Endpoint `/api/dashboard/stats` funciona

---

## 🔍 VERIFICACIONES A REALIZAR

### **1. Verificar en qué página estás**

Asegúrate de estar en la URL correcta:

**URLs disponibles:**
- http://localhost:5174/formacion/visor ← Visor de formación con GlobalFiltersBar
- http://localhost:5174/dashboard ← Dashboard principal
- http://localhost:5174/estabilidad ← Módulo de estabilidad

**¿En cuál estás?**

---

### **2. Abrir DevTools del navegador**

1. Presiona **F12** para abrir DevTools
2. Ve a la pestaña **Console**
3. Busca estos logs:

```
✅ N vehículos cargados desde /api/dashboard/vehicles
🔍 GlobalFiltersBar - Estado actual: {...}
```

**Copia lo que veas en esos logs** y veremos qué datos llegan.

---

### **3. Verificar Network**

1. En DevTools, ve a **Network**
2. Filtra por "vehicles"
3. Busca la petición a `/api/dashboard/vehicles`
4. Click en ella
5. Ve a la pestaña **Response**

**¿Qué datos ves?** Deberías ver un array con 8 vehículos.

---

### **4. Verificar elementos HTML**

1. En DevTools, ve a **Elements** (o **Inspeccionar**)
2. Busca el elemento con `class="global-filters-bar"`
3. Dentro debería haber:
   - Un `Autocomplete` con label "Parque"
   - Un `Autocomplete` con label "Vehículos"
   - Uno o dos `DatePicker` con labels "Inicio" / "Fin"

**¿Ves esos elementos en el HTML?**

---

## 🎯 POSIBLES CAUSAS

### **Causa 1: Estás en la página incorrecta**

**Solución:** Ir explícitamente a:
```
http://localhost:5174/formacion/visor
```

---

### **Causa 2: Los datos no llegan a GlobalFiltersBar**

**Diagnóstico:**
- Abre consola del navegador (F12)
- Busca log: `🔍 GlobalFiltersBar - Estado actual`
- Si `vehiclesCount: 0` → El problema está en FiltersContext
- Si `vehiclesCount: 8` → El problema está en el renderizado

**Solución:**
- Si vehiclesCount es 0: El FiltersContext no está cargando datos
- Si vehiclesCount es 8: Hay un problema de CSS o renderizado

---

### **Causa 3: Problema de CSS (elementos ocultos)**

**Diagnóstico:**
1. Inspeccionar elemento del selector
2. Ver si tiene `display: none` o `visibility: hidden`
3. Ver si tiene `height: 0` o `width: 0`

**Solución:**
- Revisar estilos en `frontend/src/styles/global-filters-override.css`

---

### **Causa 4: FiltersContext no se inicializa**

**Diagnóstico:**
- Buscar en consola: `Usuario no autenticado, no se cargarán datos de filtros`
- Si aparece: El usuario no está siendo reconocido como autenticado

**Solución:**
- Verificar que el token JWT está en localStorage
- Verificar que AuthContext detecta al usuario
- Hacer logout y login de nuevo

---

## 🚀 SOLUCIÓN RÁPIDA (PRUEBA ESTO PRIMERO)

### **Paso 1: Hacer logout y login de nuevo**

1. Click en "Mi Cuenta" o botón de usuario
2. Click "Cerrar Sesión"
3. Login de nuevo con tus credenciales
4. Ir a: http://localhost:5174/formacion/visor

---

### **Paso 2: Limpiar caché del navegador**

1. Presiona **Ctrl + Shift + Delete**
2. Selecciona "Imágenes y archivos en caché"
3. Click "Borrar datos"
4. Recarga la página (**F5**)

---

### **Paso 3: Verificar en otra página**

Si en `/formacion/visor` no se ven los selectores, prueba en:

http://localhost:5174/dashboard

¿Se ven los selectores ahí? Si sí, el problema es específico del visor de formación.

---

## 📊 INFORMACIÓN PARA DEBUGGING

**Copia esto y envíamelo:**

```javascript
// Ejecuta esto en la consola del navegador (F12 → Console)

console.log('=== DEBUG INFO ===');
console.log('URL actual:', window.location.href);
console.log('Usuario:', localStorage.getItem('user'));
console.log('Token:', localStorage.getItem('token') ? 'Presente' : 'No presente');

// Ver si los elementos existen en el DOM
console.log('GlobalFiltersBar existe:', !!document.querySelector('.global-filters-bar'));
console.log('Autocomplete Parque existe:', !!document.querySelector('[label="Parque"]'));
console.log('Autocomplete Vehículos existe:', !!document.querySelector('[label="Vehículos"]'));
```

---

## 🎯 SIGUIENTE PASO

**Por favor:**
1. Abre DevTools (F12)
2. Ve a pestaña Console
3. Copia todos los logs que veas
4. Pégalos aquí para que pueda ver qué está pasando

O dime:
- ¿Qué ves exactamente en la pantalla? (¿ves solo fechas? ¿no ves nada? ¿ves un selector vacío?)
- ¿En qué URL estás?
- ¿Acabas de hacer login o ya estabas logueado?

---

**Con esa información podré identificar el problema exacto.** 🔍
