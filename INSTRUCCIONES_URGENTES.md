# 🚨 INSTRUCCIONES URGENTES - FRONTEND NO ESTABA CORRIENDO

**Fecha:** 2026-01-13 (15:55)  
**Problema identificado:** El frontend NO estaba corriendo

---

## ❌ **POR QUÉ NO VEÍAS LOS CAMBIOS**

El frontend se detuvo o nunca se inició después de los cambios. Por eso todo se veía igual.

**He reiniciado el frontend ahora.**

---

## ✅ **SOLUCIÓN APLICADA**

1. ✅ Detenido procesos Node anteriores
2. ✅ Iniciado frontend en puerto 5174
3. ✅ Frontend compilando correctamente
4. ✅ Vite listo y escuchando

---

## 🎯 **PASOS PARA VER LOS CAMBIOS**

### **1. ABRE/RECARGA EL NAVEGADOR**

Ve a: **http://localhost:5174**

**MUY IMPORTANTE:** Presiona **Ctrl + Shift + R** (recarga fuerte) para limpiar caché

---

### **2. LOGUEATE**

Usa tus credenciales:
- Email: `ahermoso@rugexport.de`
- Contraseña: (tu contraseña)

---

### **3. VE AL VISOR**

Navega a: **http://localhost:5174/formacion/visor**

O desde el menú: **Formación → Visor**

---

### **4. SELECCIONA SESIÓN**

1. **Selecciona un vehículo** (ejemplo: BUP-0)
2. **Selecciona una fecha** que tenga sesiones con datos GPS
3. Espera a que cargue el mapa

---

### **5. VERIFICA LOS 3 BOTONES**

Deberías ver **3 BOTONES** debajo del mapa:

1. 🟣 **"Comparar Sesiones"** (morado)
2. 🔵 **"Guardar como Caso de Estudio"** (azul)
3. 🟠 **"Evaluar Sesión"** (naranja) ← **NUEVO**

---

### **6. VERIFICA CAMPOS NUEVOS EN EVENTOS**

1. Click en cualquier evento del mapa
2. Se abre modal con detalles
3. Deberías ver:
   - 🔄 **Giro:** ⬅️ Izquierda / ➡️ Derecha / ⬆️ Recto
   - ↔️ **Acel. Lateral:** X.XX m/s²
   - ⬆️ **Acel. Longitud.:** X.XX m/s²

---

## 🔍 **SI TODAVÍA NO VES LOS BOTONES**

### **Abre DevTools (F12) y ejecuta:**

```javascript
// 1. Ver tu rol
const user = JSON.parse(localStorage.getItem('user'));
console.log('========================================');
console.log('1. Tu email:', user?.email);
console.log('2. Tu rol:', user?.role);
console.log('3. ¿Eres ADMIN o MANAGER?:', user?.role === 'ADMIN' || user?.role === 'MANAGER');
console.log('========================================');

// 2. Ver si hay mapa
console.log('4. ¿Hay mapa cargado?:', !!document.querySelector('.leaflet-container'));

// 3. Ver elementos en página
console.log('5. Total botones:', document.querySelectorAll('button').length);

// 4. Buscar botones específicos
const buttons = Array.from(document.querySelectorAll('button')).map(b => b.textContent?.trim());
console.log('6. Botones encontrados:', buttons.filter(b => b?.includes('Comparar') || b?.includes('Caso') || b?.includes('Evaluar')));
```

**Copia el resultado aquí y te digo qué está fallando.**

---

## 🚨 **ERRORES COMUNES**

### **Error 1: No eres ADMIN o MANAGER**

**Solución:** Actualiza tu rol en la base de datos:

```sql
UPDATE "User"
SET role = 'ADMIN'
WHERE email = 'ahermoso@rugexport.de';
```

---

### **Error 2: No hay datos GPS en la sesión**

**Síntoma:** El mapa no se carga o está vacío

**Solución:** Selecciona otra sesión que tenga datos GPS reales

---

### **Error 3: Caché del navegador**

**Síntoma:** Ves el código viejo aunque frontend se actualizó

**Solución:**
1. Presiona **Ctrl + Shift + Delete**
2. Marca "Imágenes y archivos en caché"
3. Click "Borrar datos"
4. Recarga con **Ctrl + Shift + R**

---

### **Error 4: Frontend tiene errores de compilación**

**Verificar:** Abre la terminal donde corre frontend y busca errores en rojo

**Si hay errores:** Cópialos y envíamelos

---

## 🔧 **COMANDOS ÚTILES**

### **Ver logs del frontend:**

```powershell
Get-Content "C:\Users\Cosigein SL\.cursor\projects\c-Users-Cosigein-SL-Desktop-DobackSoft\terminals\320043.txt"
```

### **Verificar que frontend responde:**

```powershell
Invoke-WebRequest -Uri "http://localhost:5174" -UseBasicParsing
```

### **Ver procesos Node corriendo:**

```powershell
Get-Process -Name "node" | Select-Object Id, ProcessName, StartTime
```

---

## ✅ **CHECKLIST DE VERIFICACIÓN**

- [ ] Frontend corriendo en http://localhost:5174
- [ ] Backend corriendo en http://localhost:9998
- [ ] Navegador abierto y recargado (Ctrl + Shift + R)
- [ ] Usuario logueado
- [ ] Rol es ADMIN o MANAGER
- [ ] Sesión seleccionada con datos GPS
- [ ] Mapa visible en pantalla
- [ ] 3 botones visibles debajo del mapa

---

## 📞 **SI NADA FUNCIONA**

Ejecuta esto y envíame el resultado:

```powershell
# 1. Estado del frontend
Get-Content "C:\Users\Cosigein SL\.cursor\projects\c-Users-Cosigein-SL-Desktop-DobackSoft\terminals\320043.txt" -Tail 50

# 2. Estado del backend
Invoke-WebRequest -Uri "http://localhost:9998/health" -UseBasicParsing

# 3. Usuario en consola del navegador (F12)
# Ejecuta en console: JSON.parse(localStorage.getItem('user'))
```

---

**¡El frontend está corriendo AHORA!**

**Ve a http://localhost:5174 y recarga con Ctrl + Shift + R** 🚀
