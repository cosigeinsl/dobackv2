# 🔧 FIX: Error 400 al crear Evaluación

**Error Original:**
```
Failed to load resource: the server responded with a status of 400 (Bad Request)
❌ Error creando evaluación: AxiosError
```

---

## 🔍 DEBUGGING AÑADIDO

He añadido logs detallados para diagnosticar exactamente qué validación está fallando:

### **Frontend (`EvaluateSessionModal.tsx`):**
- ✅ Log de datos antes de enviar
- ✅ Conversión explícita de `score` y `rating` a número
- ✅ Filtrado de arrays vacíos en `strongPoints` y `improvementAreas`
- ✅ Log de respuesta del backend

### **Backend (`routes/evaluations.ts`):**
- ✅ Log de body recibido
- ✅ Log de organizationId y userId
- ✅ Log específico cuando cada validación falla
- ✅ Información detallada del error (qué campo, qué valor, qué tipo)

---

## 🧪 CÓMO DIAGNOSTICAR

### **Paso 1: Recarga el frontend**
```
Ctrl + Shift + R
```

### **Paso 2: Abre DevTools (F12)**
- Pestaña Console
- Limpia la consola (Ctrl+L)

### **Paso 3: Intenta crear una evaluación**
```
1. Ve a /formacion/visor
2. Selecciona vehículo y sesión
3. Click 🟠 Evaluar
4. Rellena formulario:
   - Nombre estudiante: "Juan Pérez"
   - Score: 75 (usa slider)
   - Rating: 4 estrellas
   - Comentarios: "Buena conducción"
   - Puntos fuertes: "precaución"
   - Áreas de mejora: "velocidad"
5. Click "Guardar Evaluación"
```

### **Paso 4: Lee los logs**

**En consola del navegador (frontend):**
```javascript
📤 Enviando evaluación al backend: {
    sessionId: "...",
    studentName: "Juan Pérez",
    score: 75,  // ← Debe ser número
    status: "mejorable",
    rating: 4,  // ← Debe ser número
    notes: "Buena conducción",
    strongPoints: ["precaución"],
    improvementAreas: ["velocidad"],
    // ... otros campos
}
```

**En logs del backend (PowerShell):**
```powershell
# Ver logs en tiempo real
Get-Content "logs\backend_*.log" -Tail 30 -Wait

# Deberías ver:
📥 POST /api/evaluations - Datos recibidos: {
    body: { ... },
    organizationId: "...",
    userId: "...",
    hasUser: true
}
```

**Si hay error de validación, verás:**
```
❌ Campos obligatorios faltantes: { sessionId: undefined, score: 75, status: "mejorable" }
O
❌ Score inválido: { score: "75", type: "string" }
O
❌ Status inválido: { status: "aprobado " } ← espacio extra
O
❌ Rating inválido: { rating: 6 } ← fuera de rango 1-5
```

---

## 🐛 ERRORES POSIBLES Y SOLUCIONES

### **Error 1: sessionId faltante**
```json
{
  "success": false,
  "message": "Campos obligatorios: sessionId, score, status",
  "received": { "sessionId": null, "score": 75, "status": "mejorable" }
}
```

**Causa:** `sessionData.sessionId` es `null` o `undefined`

**Solución:**
```typescript
// Verifica que sessionData tenga sessionId válido
console.log('sessionData:', sessionData);
console.log('sessionId:', sessionData.sessionId);
```

**Fix en frontend:**
```typescript
if (!sessionData.sessionId) {
    setError('No se puede evaluar: sesión sin ID válido');
    return;
}
```

---

### **Error 2: score no es número**
```json
{
  "success": false,
  "message": "Score debe ser un número entre 0 y 100",
  "received": { "score": "75", "type": "string" }
}
```

**Causa:** El slider devuelve string en lugar de número

**Solución:** ✅ Ya aplicada en el código
```typescript
score: Number(score), // Conversión explícita
```

---

### **Error 3: rating fuera de rango**
```json
{
  "success": false,
  "message": "Rating debe ser un número entre 1 y 5",
  "received": { "rating": 0 }
}
```

**Causa:** Rating inicial es 0 o mayor que 5

**Solución:** ✅ Ya aplicada - rating inicial = 3
```typescript
const [rating, setRating] = useState<number>(3);
```

---

### **Error 4: status con espacios o typo**
```json
{
  "success": false,
  "message": "Status debe ser: aprobado, mejorable o suspendido",
  "received": { "status": "aprovado" }
}
```

**Causa:** Typo o espacios en el string

**Solución:** Verificar lógica de determinación de status
```typescript
// Asegurar valores exactos
if (score >= 80) {
    setStatus('aprobado'); // Sin espacios
}
```

---

### **Error 5: Organization ID o User ID faltante**
```json
{
  "success": false,
  "message": "Organization ID y User ID requeridos"
}
```

**Causa:** Usuario no autenticado o token expirado

**Solución:**
```javascript
// En consola del navegador
const user = JSON.parse(localStorage.getItem('user'));
console.log('User:', user);
console.log('Token:', localStorage.getItem('auth_token'));

// Si no hay token, re-loguéate
```

---

## 📊 VALIDACIONES DEL BACKEND

El backend valida estos campos en orden:

1. ✅ **organizationId** (de auth)
2. ✅ **userId** (de auth)
3. ✅ **sessionId** (required, string)
4. ✅ **score** (required, number, 0-100)
5. ✅ **status** (required, uno de: 'aprobado', 'mejorable', 'suspendido')
6. ✅ **rating** (optional, number, 1-5)

---

## 🧪 TEST MANUAL PASO A PASO

### **Test 1: Evaluación básica**
```
1. Abre modal de evaluación
2. Nombre: "Test Usuario"
3. Slider score: 85 (debería ser "aprobado")
4. Rating: 4 estrellas
5. Comentarios: "Prueba básica"
6. NO añadir puntos fuertes ni mejoras
7. Guardar
```

**Resultado esperado:**
```
✅ Evaluación creada exitosamente
```

**Si falla:**
- Mira consola del navegador: "📤 Enviando evaluación"
- Mira logs backend: "📥 POST /api/evaluations"
- Identifica qué campo causa el 400

### **Test 2: Evaluación completa**
```
1. Abre modal
2. Nombre: "María García"
3. Score: 65 (debería ser "mejorable")
4. Rating: 3 estrellas
5. Comentarios: "Necesita más práctica en curvas"
6. Puntos fuertes: "puntualidad", "comunicación"
7. Mejoras: "giros bruscos", "velocidad en curvas"
8. Guardar
```

**Resultado esperado:**
```
✅ Evaluación creada con puntos fuertes y mejoras
```

### **Test 3: Evaluación suspendida**
```
1. Score: 45 (debería ser "suspendido")
2. Resto igual
3. Guardar
```

**Resultado esperado:**
```
✅ Status = "suspendido"
```

---

## 🔄 SI EL ERROR PERSISTE

### **1. Verificar estructura de sessionData**

En `SessionsAndRoutesView.tsx`, verifica qué se pasa al modal:

```typescript
<EvaluateSessionModal
    open={evaluateModalOpen}
    onClose={() => setEvaluateModalOpen(false)}
    sessionData={{
        sessionId: currentDailySummary.sessionId, // ← DEBE existir
        vehicleId: currentDailySummary.vehicleId,
        vehicleName: currentDailySummary.vehicleName,
        date: currentDailySummary.date,
        duration: currentDailySummary.durationSeconds,
        eventCount: currentDailySummary.eventCount
    }}
/>
```

### **2. Verificar que currentDailySummary tenga datos válidos**

```javascript
// En consola del navegador, cuando esté en el visor
console.log('currentDailySummary:', window.currentDailySummary);

// Debe tener:
// - sessionId: string UUID
// - vehicleId: string UUID
// - etc.
```

### **3. Verificar backend está corriendo**

```powershell
# Test directo al endpoint
curl http://localhost:9998/health

# Debería retornar: {"status": "ok"}
```

### **4. Verificar autenticación**

```javascript
// En consola del navegador
fetch('http://localhost:9998/api/auth/verify', {
    headers: {
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
    }
}).then(r => r.json()).then(console.log);

// Debería retornar: { success: true, user: {...} }
```

---

## 📝 CAMBIOS REALIZADOS

### **Frontend:**
1. ✅ Conversión explícita `Number(score)` y `Number(rating)`
2. ✅ Filtrado de arrays vacíos
3. ✅ Log antes de enviar
4. ✅ Log de respuesta

### **Backend:**
1. ✅ Log de body completo recibido
2. ✅ Log de organizationId y userId
3. ✅ Log específico por cada validación fallida
4. ✅ Información detallada en respuestas 400

---

## 🎯 PRÓXIMOS PASOS

**EJECUTA EL TEST Y ENVÍAME:**

1. **Logs de consola del navegador**
   - Específicamente el log "📤 Enviando evaluación al backend"
   - Y el log "📥 Respuesta del backend" (si llega)

2. **Logs del backend**
   - El log "📥 POST /api/evaluations - Datos recibidos"
   - Y cualquier log de "❌" que aparezca

3. **Mensaje exacto del error 400**
   - Copia el JSON completo de la respuesta

Con esa información sabré exactamente qué validación está fallando.

---

**Fecha:** 2026-01-13 17:45  
**Archivos modificados:**
- `frontend/src/components/formacion/EvaluateSessionModal.tsx`
- `backend/src/routes/evaluations.ts`

**Status:** 🔍 **DEBUGGING ACTIVADO - ESPERANDO LOGS**
