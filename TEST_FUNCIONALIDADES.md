# 🧪 GUÍA DE TESTING - FUNCIONALIDADES DE FORMACIÓN

**Fecha:** 2026-01-13 17:00  
**Estado:** ✅ Implementado - Listo para probar

---

## 🎯 **FUNCIONALIDADES IMPLEMENTADAS**

### **1. Comparar Sesiones (🟣)**
- **Qué hace:** Compara dos sesiones con mapas y estadísticas lado a lado
- **Componente:** `ComparisonView.tsx`
- **Backend:** Usa datos de `/api/session-route/:id` y `/api/telemetry-v2/sessions/timeline`

### **2. Guardar Caso de Estudio (🔵)**
- **Qué hace:** Guarda una sesión como caso de estudio con categorías y tags
- **Componente:** `SaveCaseStudyModal.tsx`
- **Backend:** `POST /api/case-studies`
- **Base de datos:** Tabla `case_studies`

### **3. Evaluar Sesión (🟠)**
- **Qué hace:** Evalúa la conducción de un estudiante con puntuación y notas
- **Componente:** `EvaluateSessionModal.tsx`
- **Backend:** `POST /api/evaluations`
- **Base de datos:** Tabla `evaluations`

---

## 📋 **CÓMO PROBAR CADA FUNCIONALIDAD**

### **🟣 COMPARAR SESIONES**

#### **Pasos:**
1. Ve a `http://localhost:5174/formacion/visor`
2. Selecciona un vehículo (ej: BUP-0 / 41.11)
3. Selecciona una fecha con datos GPS (ej: 07/12/2025)
4. Espera a que cargue el mapa
5. Click en **🟣 Comparar** (en la barra de filtros)

#### **Resultado esperado:**
- Se abre un modal grande con:
  - **Selector de Sesión A** (pre-seleccionada la actual)
  - **Selector de Sesión B** (selecciona otra)
  - **2 mapas lado a lado** con sus rutas
  - **Tabla de comparación** con métricas:
    - Distancia
    - Duración
    - Velocidad promedio
    - Velocidad máxima
    - Total de eventos
    - Eventos por severidad

#### **Errores posibles:**
- **"No hay datos para la sesión"**: La fecha seleccionada no tiene datos GPS
- **Modal vacío**: El backend no está respondiendo

---

### **🔵 GUARDAR CASO DE ESTUDIO**

#### **Pasos:**
1. Ve a `http://localhost:5174/formacion/visor`
2. Selecciona un vehículo y fecha con datos
3. Click en **🔵 Guardar Caso** (en la barra de filtros)

#### **Resultado esperado:**
- Se abre un modal con formulario:
  - **Título** (campo texto, obligatorio)
  - **Descripción** (campo texto multilínea, obligatorio)
  - **Categoría** (selector):
    - Excelente Conducción
    - Conducción con Mejoras
    - Caso Crítico
    - Situación de Emergencia
    - Ejemplo Educativo
  - **Tags** (Autocomplete con chips):
    - Sugeridos: "Giro brusco", "Frenada fuerte", "Exceso velocidad", etc.
    - Puedes añadir custom
  - **Nivel de dificultad** (1-5 estrellas)
  - **Público/Privado** (switch)
  - **Información de la sesión** (solo lectura):
    - Vehículo
    - Fecha
    - Duración
    - Distancia
    - Eventos

#### **Al enviar:**
- Click **"Guardar Caso de Estudio"**
- Se envía `POST /api/case-studies`
- **Éxito:** Toast verde "Caso de estudio guardado"
- **Error:** Toast rojo con mensaje de error

#### **Verificar en BD:**
```sql
SELECT * FROM case_studies ORDER BY created_at DESC LIMIT 1;
```

#### **Ver en la app:**
1. Ve a `http://localhost:5174/formacion/casos`
2. Deberías ver el caso recién guardado

---

### **🟠 EVALUAR SESIÓN**

#### **Pasos:**
1. Ve a `http://localhost:5174/formacion/visor`
2. Selecciona un vehículo y fecha con datos
3. Click en **🟠 Evaluar** (en la barra de filtros)

#### **Resultado esperado:**
- Se abre un modal con formulario:
  - **Nombre del estudiante** (campo texto, obligatorio)
  - **Puntuación** (slider 0-100):
    - 0-59: ❌ Suspendido (rojo)
    - 60-79: ⚠️ Mejorable (amarillo)
    - 80-100: ✅ Aprobado (verde)
  - **Estado** (auto-calculado según puntuación, editable):
    - Aprobado
    - Mejorable
    - Suspendido
  - **Valoración** (estrellas 1-5)
  - **Comentarios** (campo texto multilínea, obligatorio)
  - **Puntos fuertes** (Autocomplete con chips):
    - Sugeridos: "Control de velocidad", "Conducción suave", "Buena anticipación", etc.
  - **Áreas de mejora** (Autocomplete con chips):
    - Sugeridos: "Frenadas bruscas", "Giros bruscos", "Control de velocidad", etc.
  - **Resumen de la sesión** (solo lectura):
    - Vehículo
    - Fecha
    - Duración
    - Distancia
    - Eventos detectados

#### **Al enviar:**
- Click **"Guardar Evaluación"**
- Se envía `POST /api/evaluations`
- **Éxito:** Toast verde "Evaluación guardada correctamente"
- **Error:** Toast rojo con mensaje de error

#### **Verificar en BD:**
```sql
SELECT * FROM evaluations ORDER BY created_at DESC LIMIT 1;
```

#### **Ver en la app:**
1. Ve a `http://localhost:5174/formacion/evaluacion`
2. Deberías ver la evaluación recién guardada
3. **Nota:** Esta página aún no está conectada a la API (TODO pendiente)

---

## 🔍 **DEBUGGING**

### **Si los botones no funcionan:**

1. **Abre DevTools (F12) → Console**
2. **Busca errores en rojo**
3. **Errores comunes:**
   - `Cannot read property 'sessionId' of undefined` → No hay sesión cargada
   - `Network Error` → Backend caído
   - `401 Unauthorized` → No estás logueado

### **Si el modal no se abre:**

```javascript
// En console (F12)
console.log('currentDailySummary:', window.currentDailySummary);
console.log('routeData:', window.routeData);
```

### **Si falla al guardar:**

1. **Mira la pestaña Network (F12)**
2. **Busca el request POST**
3. **Mira el Response:**
   - **200:** Éxito
   - **400:** Datos inválidos (mira el mensaje)
   - **401:** No autenticado
   - **500:** Error del servidor (mira logs del backend)

---

## 🧪 **TESTS MANUALES COMPLETOS**

### **Test 1: Flujo completo de evaluación**

```
1. Loguéate
2. Ve al visor
3. Selecciona: BUP-0, 07/12/2025
4. Click 🟠 Evaluar
5. Rellena:
   - Estudiante: "Juan Pérez"
   - Puntuación: 85
   - Valoración: 4 estrellas
   - Comentarios: "Buena conducción en general"
   - Puntos fuertes: "Control de velocidad", "Conducción suave"
   - Áreas de mejora: "Frenadas bruscas"
6. Click "Guardar Evaluación"
7. Verifica toast verde
8. Ve a /formacion/evaluacion
9. Verifica que aparece la evaluación
```

### **Test 2: Comparación de sesiones**

```
1. Ve al visor
2. Selecciona: BUP-0, 07/12/2025
3. Click 🟣 Comparar
4. Sesión A: Ya pre-seleccionada
5. Sesión B: Selecciona otra fecha/vehículo
6. Verifica que aparecen 2 mapas
7. Verifica tabla de comparación con datos
8. Click "Cerrar"
```

### **Test 3: Guardar caso de estudio**

```
1. Ve al visor
2. Selecciona: BUP-0, 07/12/2025
3. Click 🔵 Guardar Caso
4. Rellena:
   - Título: "Conducción urbana ejemplar"
   - Descripción: "Sesión con buen control de velocidad..."
   - Categoría: "Excelente Conducción"
   - Tags: "control velocidad", "conducción suave"
   - Dificultad: 3 estrellas
   - Público: ON
5. Click "Guardar Caso de Estudio"
6. Verifica toast verde
7. Ve a /formacion/casos
8. Verifica que aparece el caso guardado
```

---

## 📊 **VERIFICAR EN BASE DE DATOS**

### **Ver casos de estudio guardados:**

```sql
SELECT 
    id,
    title,
    category,
    tags,
    difficulty_level,
    is_public,
    created_at
FROM case_studies
ORDER BY created_at DESC
LIMIT 10;
```

### **Ver evaluaciones guardadas:**

```sql
SELECT 
    id,
    student_name,
    score,
    status,
    rating,
    strong_points,
    improvement_areas,
    created_at
FROM evaluations
ORDER BY created_at DESC
LIMIT 10;
```

### **Contar por estado:**

```sql
SELECT status, COUNT(*) as total
FROM evaluations
GROUP BY status;
```

---

## 🚨 **ERRORES CONOCIDOS Y SOLUCIONES**

### **Error: "Backend no responde"**

**Solución:**
```powershell
.\iniciar.ps1
```

### **Error: "Session not found"**

**Causa:** La fecha seleccionada no tiene datos GPS  
**Solución:** Selecciona otra fecha con datos (ej: 07/12/2025)

### **Error: "Unauthorized"**

**Causa:** Token expirado  
**Solución:**
1. Logout
2. Login de nuevo

### **Error: Modal no abre**

**Causa:** `currentDailySummary` o `routeData` es null  
**Solución:**
1. Selecciona vehículo
2. Selecciona fecha
3. Espera a que cargue el mapa completamente
4. Intenta de nuevo

---

## ✅ **CHECKLIST DE FUNCIONALIDAD**

### **Comparar Sesiones:**
- [ ] Botón visible en barra de filtros
- [ ] Modal abre correctamente
- [ ] Se pueden seleccionar 2 sesiones
- [ ] Aparecen 2 mapas con rutas
- [ ] Tabla de comparación muestra datos
- [ ] Botón "Cerrar" funciona

### **Guardar Caso:**
- [ ] Botón visible en barra de filtros
- [ ] Modal abre correctamente
- [ ] Todos los campos son editables
- [ ] Validación funciona (campos obligatorios)
- [ ] Se guarda en BD correctamente
- [ ] Aparece en /formacion/casos

### **Evaluar Sesión:**
- [ ] Botón visible en barra de filtros
- [ ] Modal abre correctamente
- [ ] Slider de puntuación funciona
- [ ] Estado se auto-calcula según puntuación
- [ ] Estrellas funcionan
- [ ] Chips de puntos fuertes/mejoras funcionan
- [ ] Se guarda en BD correctamente
- [ ] Toast de éxito aparece

---

## 📞 **SI ALGO NO FUNCIONA**

1. **Revisa logs del backend:**
   ```powershell
   Get-Content "logs\backend_*.log" -Tail 50
   ```

2. **Revisa logs del frontend:**
   - Abre DevTools (F12)
   - Pestaña Console
   - Busca errores en rojo

3. **Verifica rutas API:**
   ```powershell
   Invoke-WebRequest -Uri "http://localhost:9998/api/case-studies" -Method GET -Headers @{Authorization="Bearer TOKEN"}
   ```

---

**TODAS LAS FUNCIONALIDADES ESTÁN IMPLEMENTADAS Y LISTAS PARA PROBAR** ✅
