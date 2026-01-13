# 🚨 DEBUG URGENTE: Error 400 al crear Evaluación

**Necesito que me envíes los logs específicos para diagnosticar el problema.**

---

## 📋 INSTRUCCIONES PASO A PASO

### **Paso 1: Abre DevTools**
```
Presiona F12 en el navegador
Ve a la pestaña "Console"
```

### **Paso 2: Limpia la consola**
```
Click derecho en la consola → "Clear console"
O presiona Ctrl+L
```

### **Paso 3: Intenta crear una evaluación**
```
1. Ve al visor
2. Selecciona vehículo y sesión
3. Click 🟠 Evaluar
4. Rellena el formulario:
   - Nombre: "Test Debug"
   - Deja el score en 75
   - Rating: 3 estrellas
   - Comentarios: "Test"
5. Click "Guardar Evaluación"
```

### **Paso 4: Busca estos logs en la consola**

**BUSCA EXACTAMENTE ESTE LOG:**
```
📤 Enviando evaluación al backend:
```

**COPIA TODO EL OBJETO que aparece después**, debería verse así:
```javascript
{
    sessionId: "...",
    studentName: "Test Debug",
    score: 75,
    status: "mejorable",
    rating: 3,
    notes: "Test",
    strongPoints: [],
    improvementAreas: [],
    eventCount: ...,
    duration: ...,
    vehicleId: "...",
    vehicleName: "...",
    sessionDate: "..."
}
```

### **Paso 5: TAMBIÉN busca este log:**
```
📥 Respuesta del backend:
```

**Si aparece**, cópialo también.

---

## 📤 ENVÍAME ESTO:

### **Opción 1: Captura de pantalla**
- Captura toda la consola mostrando los logs
- Asegúrate de que se vea el objeto completo

### **Opción 2: Copia y pega**
```
Copia todo desde "📤 Enviando evaluación" hasta el error
```

---

## 🔍 ALTERNATIVA: Revisar logs del backend

Si los logs del frontend no aparecen, también necesito los del backend:

```powershell
# En PowerShell, ejecuta:
Get-Content "logs\backend_20260113_142725.log" -Tail 100 | Select-String -Pattern "evaluations"

# O busca manualmente:
Get-Content "logs\backend_20260113_142725.log" -Tail 200
```

**Busca líneas que contengan:**
- `POST /api/evaluations`
- `Datos recibidos`
- `❌` (errores)

---

## 🎯 LO QUE NECESITO SABER:

1. **¿Qué datos se están enviando?** (del log `📤 Enviando evaluación`)
2. **¿Qué responde el backend?** (del log `📥 Respuesta` o error 400)
3. **¿Qué validación está fallando?** (del backend log)

---

## ⚡ QUICK FIX TEMPORAL

Mientras esperamos los logs, intenta esto:

### **Test 1: Valores básicos**
```
Nombre: Test
Score: 80 (usa el slider, muévelo)
Rating: 3 estrellas (click en las estrellas)
Comentarios: Prueba de evaluacion
Puntos fuertes: [dejar vacío]
Áreas de mejora: [dejar vacío]
```

### **Test 2: Verificar que sessionId existe**

Antes de abrir el modal de evaluación, en la consola ejecuta:
```javascript
// Copia y pega esto en la consola
const visorState = document.querySelector('[data-session-id]');
console.log('Session ID:', visorState?.getAttribute('data-session-id'));
```

Si retorna `null` o `undefined`, **ese es el problema**.

---

## 🔴 PROBLEMAS COMUNES Y SOLUCIONES

### **Problema 1: sessionId es null**
```javascript
// En el log verás:
{
    sessionId: null,  // ← PROBLEMA
    ...
}
```

**Solución:**
- El `SessionsAndRoutesView` no está pasando `sessionId` correctamente
- Necesito ver cómo se construye `sessionData` al abrir el modal

### **Problema 2: score no es número**
```javascript
// En el log verás:
{
    score: "75",  // ← String en lugar de número
    ...
}
```

**Solución:**
- Ya debería estar corregido con `Number(score)`
- Si aún aparece como string, hay un problema de conversión

### **Problema 3: rating fuera de rango**
```javascript
// En el log verás:
{
    rating: 0,  // ← Fuera de rango (debe ser 1-5)
    ...
}
```

**Solución:**
- El valor inicial es 3, pero si cambias y vuelves a 0 puede fallar
- Asegúrate de que las estrellas tengan un valor

---

## 📞 RESPUESTA RÁPIDA

**SOLO necesito que copies y pegues:**

```
📤 Enviando evaluación al backend: {
  [PEGA AQUÍ TODO EL OBJETO]
}
```

Y si aparece:
```
❌ Error... [PEGA EL ERROR COMPLETO]
```

Con eso sabré exactamente qué está fallando y te daré el fix inmediato.

---

**Estoy esperando los logs para darte la solución exacta.** 🔍
