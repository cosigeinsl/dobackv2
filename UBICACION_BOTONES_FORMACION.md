# 📍 UBICACIÓN DE LOS BOTONES DE FORMACIÓN

**Fecha:** 2026-01-13 16:10  
**Cambios aplicados:** Botones movidos a ubicación prominente y visible

---

## ✅ **DÓNDE ESTÁN LOS BOTONES AHORA**

Los 3 botones de formación están en una **BARRA FIJA** en la parte superior de la página:

```
┌──────────────────────────────────────────────────────────────────┐
│  [Filtros: Vehículo, Fecha, Parque]                            │  ← Barra de filtros
└──────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────┐
│  🟣 COMPARAR SESIONES   🔵 GUARDAR CASO   🟠 EVALUAR SESIÓN    │  ← NUEVA BARRA (AQUÍ ESTÁN)
└──────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────┐
│                                                                  │
│  [Contenido: Timeline, Mapa, Eventos...]                        │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

---

## 🎨 **CARACTERÍSTICAS DE LOS BOTONES**

### **Estilo Visual:**
- **Fondo oscuro** (#1e293b) con borde azul brillante
- **Botones grandes** con colores brillantes:
  - 🟣 **Morado (#9333ea)** - Comparar Sesiones
  - 🔵 **Azul (#2563eb)** - Guardar como Caso de Estudio
  - 🟠 **Naranja (#ea580c)** - Evaluar Sesión
- **Iconos SVG** en cada botón
- **Efectos hover** (se oscurecen al pasar el mouse)

### **Posicionamiento:**
- **Fixed** (siempre visible al hacer scroll)
- **Top: 144px** (justo debajo de los filtros)
- **Z-index: 998** (por encima del contenido)
- **Centrados horizontalmente**

---

## 🔐 **QUIÉN LOS VE**

```typescript
(user?.role === 'ADMIN' || user?.role === 'MANAGER')
```

**Solo usuarios con rol:**
- ✅ **ADMIN**
- ✅ **MANAGER**

---

## ⚙️ **ESTADOS DE LOS BOTONES**

Los botones se **habilitan/deshabilitan** automáticamente según:

```typescript
disabled={!selectedVehicleId || !selectedDay || !routeData}
```

### **Habilitados cuando:**
- ✅ Hay un vehículo seleccionado
- ✅ Hay una fecha seleccionada
- ✅ Hay datos de ruta cargados (mapa visible)

### **Deshabilitados cuando:**
- ❌ No hay vehículo seleccionado
- ❌ No hay fecha seleccionada
- ❌ No hay datos GPS cargados

**Nota:** Los botones deshabilitados se muestran en gris (#94a3b8)

---

## 📁 **ARCHIVO MODIFICADO**

```
frontend/src/components/sessions/SessionsAndRoutesView.tsx
```

**Líneas:** 2219-2319 (nueva barra de botones)

---

## 🔧 **CÓDIGO INSERTADO**

```tsx
{/* ✅ BOTONES DE FORMACIÓN - SIEMPRE VISIBLES PARA ADMIN/MANAGER */}
{(user?.role === 'ADMIN' || user?.role === 'MANAGER') && (
    <Box sx={{
        position: 'fixed',
        top: '144px',
        left: 0,
        right: 0,
        zIndex: 998,
        backgroundColor: '#1e293b',
        borderBottom: '3px solid #3b82f6',
        p: 2,
        display: 'flex',
        gap: 2,
        justifyContent: 'center',
        flexWrap: 'wrap',
        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
    }}>
        {/* 3 Botones MUI grandes */}
    </Box>
)}
```

---

## 🚀 **PARA VER LOS BOTONES**

### **1. Recargar el navegador:**

**Opción A:** Hard refresh
```
Ctrl + Shift + R
```

**Opción B:** Limpiar caché completo
```
Ctrl + Shift + Delete
→ Marcar "Imágenes y archivos en caché"
→ Borrar datos
→ Recargar página
```

### **2. Verificar que estás logueado:**
- Email: `ahermoso@rugexport.de`
- Rol: Debe ser **ADMIN** o **MANAGER**

### **3. Ve a la página correcta:**
```
http://localhost:5174/formacion/visor
```

### **4. Selecciona un vehículo y fecha:**
- Los botones aparecerán automáticamente
- Estarán habilitados cuando haya datos GPS

---

## 🔍 **SI AÚN NO LOS VES**

### **Verificar en DevTools (F12 → Console):**

```javascript
// Ver si la barra de botones está en el DOM
console.log('Barra de botones:', document.querySelector('[style*="position: fixed"][style*="top: 144px"]'));

// Ver cuántos botones hay
console.log('Total botones MUI:', document.querySelectorAll('button.MuiButton-root').length);

// Ver tu rol
const user = JSON.parse(localStorage.getItem('user') || '{}');
console.log('Tu rol:', user?.role);
console.log('Eres ADMIN o MANAGER?:', user?.role === 'ADMIN' || user?.role === 'MANAGER');
```

### **Verificar en DevTools (F12 → Elements):**

Busca en el inspector:
```html
<div class="MuiBox-root" style="position: fixed; top: 144px; ...">
  <button class="MuiButton-root ...">Comparar Sesiones</button>
  <button class="MuiButton-root ...">Guardar como Caso de Estudio</button>
  <button class="MuiButton-root ...">Evaluar Sesión</button>
</div>
```

---

## 📊 **CAMBIOS REALIZADOS**

1. ✅ Movidos de **debajo del mapa** a **arriba de todo**
2. ✅ Cambiados de `<button>` HTML a `<Button>` MUI (Material-UI)
3. ✅ Posicionamiento **fixed** para que siempre sean visibles
4. ✅ Colores **más brillantes y contrastantes**
5. ✅ Tamaño **grande** (size="large")
6. ✅ Condición **simplificada** (solo rol ADMIN/MANAGER)
7. ✅ Eliminado bloque duplicado de botones viejos

---

## 🎯 **RESULTADO ESPERADO**

Cuando entres a `/formacion/visor` y selecciones un vehículo y fecha, deberías ver:

```
┌────────────────────────────────────────────────────────────┐
│  Filtros (blanco)                                          │
├────────────────────────────────────────────────────────────┤
│  ▓▓ BARRA OSCURA CON 3 BOTONES GRANDES Y BRILLANTES ▓▓   │  ← AQUÍ
├────────────────────────────────────────────────────────────┤
│  Contenido (timeline, mapa...)                             │
└────────────────────────────────────────────────────────────┘
```

La barra **NO SE MUEVE** al hacer scroll (es fija).

---

## 📞 **SI SIGUE SIN FUNCIONAR**

Envíame:

1. **Captura de pantalla** de la página completa
2. **Resultado de este script** (en consola F12):
   ```javascript
   console.log({
       url: window.location.href,
       rol: JSON.parse(localStorage.getItem('user') || '{}')?.role,
       barraVisible: !!document.querySelector('[style*="position: fixed"][style*="top: 144px"]'),
       totalBotonesMUI: document.querySelectorAll('button.MuiButton-root').length,
       textosBotones: Array.from(document.querySelectorAll('button.MuiButton-root')).map(b => b.textContent?.substring(0, 30))
   });
   ```

---

**Los botones ESTÁN en el código y deberían ser IMPOSIBLES de no ver.** 🚀

**Si no los ves, es un problema de caché del navegador o rol incorrecto.**
