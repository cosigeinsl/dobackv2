# 🎯 PROPUESTA REALISTA: UNIFICACIÓN CASOS + EVALUACIONES

**Fecha:** 2026-01-13  
**Análisis:** Basado en código existente - Solo propone lo que es práctico y útil

---

## 📊 ANÁLISIS DE LO QUE EXISTE

### ✅ **Lo que YA está implementado:**

1. **Tabla `case_studies`:**
   - Campos: id, title, description, type, tags, score (opcional), session_id
   - API completa: GET, POST, PUT, DELETE
   - Frontend: Modal de guardado, página de listado

2. **Tabla `evaluations`:**
   - Campos: id, session_id, student_id, score, status, notes, rating
   - API completa: GET, POST, PUT, DELETE
   - Frontend: Modal de evaluación, página de listado

3. **Visor Operativo:**
   - Timeline interactivo con eventos marcados
   - Reproducción de misiones
   - HUD con métricas

### ❌ **Lo que NO existe:**
- Sistema de ejercicios de estudiantes
- Interacción de estudiantes con casos
- Marcado de eventos por estudiantes
- Respuestas correctas en casos

---

## 🎯 PROPUESTA REALISTA Y PRÁCTICA

### **Concepto: Casos de Estudio con Ejercicios Opcionales**

**Idea central:** Un caso de estudio puede tener ejercicios de estudiantes asociados. Las evaluaciones pueden venir de ejercicios o ser directas.

---

## 📋 CAMBIOS MÍNIMOS NECESARIOS

### **1. Extender tabla `case_studies` (1 campo nuevo)**

```sql
-- Agregar campo para respuestas correctas (opcional)
ALTER TABLE case_studies 
ADD COLUMN correct_answers JSONB;

-- Comentario
COMMENT ON COLUMN case_studies.correct_answers IS 
'Respuestas correctas del instructor: {criticalEvents: [eventIds], mainIssues: [strings]}';
```

**Estructura del JSON:**
```json
{
  "criticalEvents": ["event-id-1", "event-id-2"],
  "mainIssues": [
    "Exceso de velocidad en curva",
    "Frenazo brusco a 80 km/h"
  ]
}
```

**¿Por qué JSON?**
- Flexible (puede crecer sin cambios de esquema)
- Opcional (NULL si no tiene respuestas)
- No requiere tabla nueva

---

### **2. Crear tabla `student_exercises` (nueva, simple)**

```sql
CREATE TABLE student_exercises (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    case_study_id TEXT NOT NULL REFERENCES case_studies(id) ON DELETE CASCADE,
    student_id TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    student_name VARCHAR(200), -- Por si no está en sistema
    
    -- Lo que el estudiante identificó
    identified_events TEXT[], -- IDs de eventos que marcó
    identified_issues TEXT[], -- Fallos que escribió
    
    -- Estado
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'graded')),
    
    -- Auditoría
    organization_id TEXT NOT NULL REFERENCES "Organization"(id) ON DELETE CASCADE,
    submitted_at TIMESTAMP DEFAULT NOW(),
    reviewed_at TIMESTAMP,
    reviewed_by TEXT REFERENCES "User"(id),
    
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Índices
CREATE INDEX idx_student_exercises_case ON student_exercises(case_study_id);
CREATE INDEX idx_student_exercises_student ON student_exercises(student_id) WHERE student_id IS NOT NULL;
CREATE INDEX idx_student_exercises_status ON student_exercises(status);
CREATE INDEX idx_student_exercises_org ON student_exercises(organization_id);
```

**¿Por qué esta estructura?**
- Simple (solo lo esencial)
- Relaciona con casos existentes
- Permite estudiantes sin cuenta (student_name)
- Estado claro (pending/reviewed/graded)

---

### **3. Modificar tabla `evaluations` (1 campo opcional)**

```sql
-- Agregar relación opcional con ejercicio
ALTER TABLE evaluations 
ADD COLUMN exercise_id TEXT REFERENCES student_exercises(id) ON DELETE SET NULL;

-- Comentario
COMMENT ON COLUMN evaluations.exercise_id IS 
'Si tiene exercise_id, es evaluación de un ejercicio. Si es NULL, es evaluación directa.';
```

**¿Por qué?**
- Mantiene compatibilidad (evaluaciones directas siguen funcionando)
- Relaciona evaluaciones con ejercicios cuando aplica
- No rompe código existente

---

## 🎨 INTERFAZ PROPUESTA (Realista)

### **A. Vista del Estudiante - Hacer Ejercicio**

**Ubicación:** En la página de Casos de Estudio, botón "Hacer Ejercicio" en cada caso

**Modal/Componente:** `StudentExerciseModal.tsx`

**Funcionalidad:**
1. **Reproducir la misión** (usar el visor existente)
2. **Marcar eventos críticos:**
   - Timeline interactivo (ya existe)
   - Click en eventos para marcarlos
   - Lista de eventos marcados
3. **Escribir fallos identificados:**
   - Campo de texto libre
   - O lista de checkboxes con opciones comunes
4. **Enviar ejercicio**

**Código mínimo necesario:**
- Componente modal simple
- Guardar en `student_exercises`
- Mostrar estado "Enviado, pendiente de revisión"

---

### **B. Vista del Instructor - Configurar Respuestas**

**Ubicación:** Al crear/editar caso de estudio

**Funcionalidad:**
- Checkbox: "Este caso tiene ejercicio para estudiantes"
- Si está marcado, mostrar:
  - Lista de eventos de la sesión (checkboxes)
  - Campo de texto: "Fallos principales esperados"
- Guardar en `correct_answers` (JSON)

**Código mínimo necesario:**
- Extender `SaveCaseStudyModal.tsx`
- Agregar sección opcional
- Guardar JSON en nuevo campo

---

### **C. Vista del Instructor - Revisar Ejercicios**

**Ubicación:** Nueva pestaña en página de Casos de Estudio: "Ejercicios Enviados"

**Funcionalidad:**
1. **Lista de ejercicios pendientes:**
   - Estudiante, fecha, caso
   - Botón "Revisar"
2. **Modal de revisión:**
   - Lo que identificó el estudiante
   - Comparación con respuestas correctas
   - Calificar y crear evaluación

**Código mínimo necesario:**
- Nueva pestaña en `CasosEstudioPage.tsx`
- Componente de revisión
- Crear evaluación desde ejercicio

---

## 🔄 FLUJO COMPLETO PROPUESTO

### **Flujo 1: Instructor crea caso con ejercicio**

1. Instructor ve una misión en el visor
2. Click "Guardar como Caso de Estudio"
3. Completa formulario:
   - Título, descripción, tipo, tags
   - **NUEVO:** Checkbox "Crear ejercicio para estudiantes"
   - Si marca el checkbox:
     - Selecciona eventos críticos (checkboxes)
     - Escribe fallos principales esperados
4. Guarda caso
5. El caso queda guardado con `correct_answers` (JSON)

---

### **Flujo 2: Estudiante hace ejercicio**

1. Estudiante va a "Casos de Estudio"
2. Ve un caso con badge "Tiene ejercicio"
3. Click "Hacer Ejercicio"
4. Se abre modal con:
   - Visor de la misión (reproducir)
   - Timeline con eventos marcables
   - Campo para escribir fallos
5. Estudiante:
   - Marca eventos que considera críticos
   - Escribe fallos que identifica
6. Click "Enviar Ejercicio"
7. Se guarda en `student_exercises` con status='pending'

---

### **Flujo 3: Instructor revisa ejercicio**

1. Instructor va a "Casos de Estudio" → Pestaña "Ejercicios"
2. Ve lista de ejercicios pendientes
3. Click "Revisar" en un ejercicio
4. Modal muestra:
   - **Lo que identificó el estudiante:**
     - Eventos marcados (verde si correcto, rojo si incorrecto)
     - Fallos escritos
   - **Comparación automática:**
     - "Identificó 3/5 eventos críticos"
     - "Se perdió: Evento X, Evento Y"
     - "Identificó correctamente: Evento Z"
5. Instructor:
   - Lee los fallos escritos por el estudiante
   - Da puntuación (0-100)
   - Escribe feedback
6. Click "Calificar y Crear Evaluación"
7. Se crea:
   - Evaluación en tabla `evaluations` (con `exercise_id`)
   - Ejercicio marcado como 'graded'

---

## ✅ VENTAJAS DE ESTA PROPUESTA

1. **Mínimos cambios:**
   - Solo 1 campo nuevo en `case_studies`
   - 1 tabla nueva (`student_exercises`)
   - 1 campo opcional en `evaluations`
   - No rompe código existente

2. **Realista:**
   - Usa componentes existentes (visor, timeline)
   - No requiere funcionalidades complejas
   - Se puede implementar en 1-2 días

3. **Útil:**
   - Estudiantes aprenden activamente
   - Instructores ven qué entendieron
   - Todo unificado en casos de estudio

4. **Flexible:**
   - Casos pueden tener ejercicio o no
   - Evaluaciones pueden venir de ejercicios o ser directas
   - Compatible con sistema actual

---

## ❌ LO QUE NO INCLUYO (Por ser innecesario o complejo)

1. **Sistema de preguntas tipo test:**
   - Añade complejidad sin mucho valor
   - Los estudiantes ya identifican problemas (suficiente)

2. **Autocorrección automática:**
   - Requiere lógica compleja
   - El instructor debe revisar de todas formas

3. **Gamificación (badges, puntos):**
   - No es necesario para el objetivo
   - Añade complejidad sin beneficio claro

4. **Sistema de observaciones en timeline:**
   - Ya existe en el visor
   - No necesita guardarse por separado

---

## 📝 IMPLEMENTACIÓN SUGERIDA

### **Fase 1: Base de datos (30 min)**
1. Agregar campo `correct_answers` a `case_studies`
2. Crear tabla `student_exercises`
3. Agregar campo `exercise_id` a `evaluations`
4. Crear migración SQL

### **Fase 2: Backend (2-3 horas)**
1. Extender `CaseStudyService` para manejar `correct_answers`
2. Crear `StudentExerciseService` (CRUD básico)
3. Endpoints API:
   - `POST /api/case-studies/:id/exercises` (crear ejercicio)
   - `GET /api/case-studies/:id/exercises` (listar ejercicios)
   - `POST /api/exercises/:id/review` (revisar y calificar)

### **Fase 3: Frontend - Instructor (2-3 horas)**
1. Extender `SaveCaseStudyModal.tsx`:
   - Checkbox "Crear ejercicio"
   - Selección de eventos críticos
   - Campo de fallos esperados
2. Nueva pestaña en `CasosEstudioPage.tsx`:
   - "Ejercicios Enviados"
   - Lista de pendientes
3. Componente `ReviewExerciseModal.tsx`:
   - Comparación automática
   - Calificación y feedback

### **Fase 4: Frontend - Estudiante (2-3 horas)**
1. Componente `StudentExerciseModal.tsx`:
   - Visor de misión
   - Timeline interactivo para marcar eventos
   - Campo de texto para fallos
   - Envío de ejercicio
2. Badge en `CasosEstudioPage.tsx`:
   - "Tiene ejercicio" en casos con `correct_answers`
   - Botón "Hacer Ejercicio"

**Tiempo total estimado:** 1-2 días de desarrollo

---

## 🎯 CONCLUSIÓN

**Propuesta realista:**
- ✅ Mínimos cambios en base de datos
- ✅ Usa componentes existentes
- ✅ No rompe funcionalidad actual
- ✅ Útil y práctico
- ✅ Se puede implementar rápidamente

**Resultado:**
- Casos de estudio pueden tener ejercicios opcionales
- Estudiantes pueden hacer ejercicios interactivos
- Instructores pueden revisar y calificar
- Todo unificado en un solo sistema
- Evaluaciones pueden venir de ejercicios o ser directas

---

**¿Procedemos con esta propuesta?** Es realista, práctica y no añade complejidad innecesaria.
