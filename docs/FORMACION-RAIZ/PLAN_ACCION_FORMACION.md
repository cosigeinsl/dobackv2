# 🚀 PLAN DE ACCIÓN - SISTEMA DE FORMACIÓN COMPLETO

**Fecha:** 2026-01-13  
**Objetivo:** Activar funcionalidades existentes + completar las faltantes

---

## 📋 FASES DEL PLAN

### 🔴 **FASE 0: DIAGNÓSTICO Y ACTIVACIÓN** (10 min) - AHORA

**Objetivo:** Ver por qué los botones no aparecen

**Pasos:**
1. Usuario ejecuta comandos en consola del navegador
2. Verificar rol (ADMIN o no)
3. Verificar que hay datos cargados
4. Si no es ADMIN → actualizar rol en BD
5. Si es ADMIN y hay datos → investigar por qué no se muestran

**Resultado esperado:** Botones visibles en visor

---

### 🟠 **FASE 1: MOSTRAR CAMPOS NUEVOS** (30 min) - PRIORIDAD ALTA

**Objetivo:** Mostrar `turn_direction` y aceleraciones en el visor

**Archivos a modificar:**
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

**Cambios:**
1. Agregar columnas en tabla de eventos:
   - "Giro" → mostrar turn_direction (🔄 Izquierda, ➡️ Recto, 🔄 Derecha)
   - "Acel. Lateral" → mostrar lateral_accel (m/s²)
   - "Acel. Long." → mostrar longitudinal_accel (m/s²)

2. Agregar indicadores visuales en mapa:
   - Iconos de flechas según turn_direction
   - Colores según intensidad de aceleraciones

3. Agregar métricas en resumen:
   - Giros totales (izquierda, derecha)
   - Aceleraciones máximas

**Complejidad:** Media  
**Tiempo estimado:** 30 minutos  
**Impacto:** Alto (mejora inmediata visible)

---

### 🟡 **FASE 2: IMPLEMENTAR EVALUACIONES** (2-3 horas) - PRIORIDAD MEDIA

**Objetivo:** Sistema completo de evaluaciones de sesiones

#### **2.1 Backend (1 hora)**

**Crear migration:**
```sql
-- database/migrations/007_create_evaluations.sql
CREATE TABLE evaluations (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    session_id TEXT REFERENCES "Session"(id) ON DELETE CASCADE,
    instructor_id TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    student_id TEXT,
    score INT NOT NULL CHECK (score >= 0 AND score <= 100),
    status VARCHAR(50) NOT NULL CHECK (status IN ('aprobado', 'mejorable', 'suspendido')),
    event_count INT,
    duration INT,
    notes TEXT,
    rating INT CHECK (rating >= 1 AND rating <= 5),
    strong_points TEXT[],
    improvement_areas TEXT[],
    organization_id TEXT REFERENCES "Organization"(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_evaluations_session ON evaluations(session_id);
CREATE INDEX idx_evaluations_instructor ON evaluations(instructor_id);
CREATE INDEX idx_evaluations_org ON evaluations(organization_id);
CREATE INDEX idx_evaluations_status ON evaluations(status);
```

**Crear servicio:**
- `backend/src/services/EvaluationService.ts`
  - `createEvaluation()`
  - `getEvaluationById()`
  - `listEvaluations(filters)`
  - `updateEvaluation()`
  - `deleteEvaluation()`
  - `getStudentProgress(studentId)`

**Crear endpoints:**
- `backend/src/routes/evaluations.ts`
  - GET `/api/evaluations` - Listar con filtros
  - GET `/api/evaluations/:id` - Obtener específica
  - POST `/api/evaluations` - Crear evaluación
  - PUT `/api/evaluations/:id` - Actualizar
  - DELETE `/api/evaluations/:id` - Eliminar
  - GET `/api/evaluations/student/:studentId/progress` - Progreso

**Registrar rutas:**
- `backend/src/routes/index.ts` → `router.use('/evaluations', evaluationsRoutes);`

---

#### **2.2 Frontend (1-2 horas)**

**Crear modal evaluación:**
- `frontend/src/components/formacion/EvaluateSessionModal.tsx`
  - Formulario con campos:
    - Puntuación (0-100) con slider
    - Estado (aprobado/mejorable/suspendido) con radio buttons
    - Rating (1-5 estrellas) con StarsRating
    - Comentarios (textarea)
    - Puntos fuertes (chips + autocomplete)
    - Áreas de mejora (chips + autocomplete)
  - Resumen de sesión evaluada
  - Botón "Guardar Evaluación"

**Agregar botón en visor:**
- `SessionsAndRoutesView.tsx` líneas 2565-2591
  - Nuevo botón "Evaluar Sesión" (naranja)
  - Abre `EvaluateSessionModal`

**Conectar página evaluaciones:**
- `frontend/src/pages/formacion/EvaluacionPage.tsx`
  - Eliminar datos mock
  - Conectar a `/api/evaluations`
  - Mostrar historial de evaluaciones
  - Gráficos de progreso (Chart.js o Recharts)
  - Filtros (por instructor, estado, fecha)
  - Detalle de evaluación al hacer click

**Crear servicio API:**
- `frontend/src/services/evaluations.ts`
  - `evaluationsService.list(filters)`
  - `evaluationsService.get(id)`
  - `evaluationsService.create(data)`
  - `evaluationsService.update(id, data)`
  - `evaluationsService.delete(id)`
  - `evaluationsService.getStudentProgress(studentId)`

---

### 🟢 **FASE 3: IMPLEMENTAR GUARDAR TRAMOS** (3-4 horas) - PRIORIDAD BAJA

**Objetivo:** Seleccionar y guardar tramos específicos de sesiones

#### **3.1 Backend (1 hora)**

**Crear migration:**
```sql
-- database/migrations/008_create_segments.sql
CREATE TABLE segments (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    session_id TEXT REFERENCES "Session"(id) ON DELETE CASCADE,
    start_timestamp TIMESTAMP NOT NULL,
    end_timestamp TIMESTAMP NOT NULL,
    start_index INT, -- Índice en array de puntos GPS
    end_index INT,
    label VARCHAR(200),
    notes TEXT,
    category VARCHAR(50) CHECK (category IN ('problema', 'buena-practica', 'neutro', 'critico')),
    metadata JSONB,
    created_by TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    organization_id TEXT REFERENCES "Organization"(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_segments_session ON segments(session_id);
CREATE INDEX idx_segments_org ON segments(organization_id);
CREATE INDEX idx_segments_category ON segments(category);
```

**Crear servicio:**
- `backend/src/services/SegmentService.ts`

**Crear endpoints:**
- `backend/src/routes/segments.ts`

---

#### **3.2 Frontend (2-3 horas)**

**Crear herramienta de selección:**
- `frontend/src/components/formacion/SegmentSelector.tsx`
  - Drag & drop en timeline
  - Resaltar tramo en mapa
  - Vista de tramo seleccionado

**Crear modal guardar tramo:**
- `frontend/src/components/formacion/SaveSegmentModal.tsx`
  - Campos: label, notas, categoría
  - Preview del tramo
  - Stats del tramo

**Agregar al visor:**
- Botón "Marcar Tramo"
- Timeline con selección visual
- Panel lateral con tramos guardados

---

### 🔵 **FASE 4: MEJORAS UX** (1-2 horas) - OPCIONAL

**Mejoras visuales:**
- Animaciones de transición
- Skeleton loaders
- Tooltips informativos
- Atajos de teclado

**Exportación:**
- PDF de comparaciones
- PDF de evaluaciones
- CSV de tramos

**Notificaciones:**
- Toast messages mejorados
- Confirmaciones de acciones críticas

---

## 📊 PRIORIDADES RESUMIDAS

### 🔴 **URGENTE (HACER YA)**
1. Verificar rol ADMIN
2. Mostrar botones de formación
3. Agregar campos nuevos (turn_direction, aceleraciones) al visor

### 🟠 **ALTA (ESTA SEMANA)**
4. Implementar evaluaciones (backend + frontend)

### 🟡 **MEDIA (PRÓXIMA SEMANA)**
5. Implementar guardar tramos

### 🟢 **BAJA (CUANDO HAYA TIEMPO)**
6. Mejoras UX
7. Exportaciones avanzadas

---

## ⏱️ TIEMPO TOTAL ESTIMADO

| Fase | Tiempo | Prioridad |
|------|--------|-----------|
| Fase 0: Diagnóstico | 10 min | 🔴 URGENTE |
| Fase 1: Campos nuevos | 30 min | 🔴 URGENTE |
| Fase 2: Evaluaciones | 2-3 h | 🟠 ALTA |
| Fase 3: Tramos | 3-4 h | 🟡 MEDIA |
| Fase 4: UX | 1-2 h | 🟢 BAJA |
| **TOTAL** | **7-10 horas** | |

---

## 🎯 ORDEN DE EJECUCIÓN RECOMENDADO

### **HOY (2-3 horas):**
1. ✅ Diagnóstico (10 min)
2. ✅ Activar botones (10 min)
3. ✅ Agregar campos nuevos al visor (30 min)
4. ✅ Backend evaluaciones (1 hora)
5. ✅ Frontend modal evaluación (30 min)

**Al final del día:** Comparador funcional + Guardar casos funcional + Evaluaciones creadas (sin página completa aún)

---

### **MAÑANA (2-3 horas):**
6. ✅ Conectar página evaluaciones con API (1 hora)
7. ✅ Gráficos de progreso (1 hora)
8. ✅ Testing completo del sistema (1 hora)

**Al final:** Sistema de formación funcional al 90%

---

### **PRÓXIMA SEMANA (SI SE QUIERE):**
9. ⏳ Implementar guardar tramos (3-4 horas)
10. ⏳ Mejoras UX (1-2 horas)

---

## 🚦 CHECKLIST DE VALIDACIÓN

### ✅ **FASE 0 COMPLETA CUANDO:**
- [ ] Usuario puede ver su rol en consola
- [ ] Usuario es ADMIN (o se actualizó en BD)
- [ ] Botones "Comparar" y "Guardar Caso" aparecen en visor
- [ ] Modal de comparación se abre correctamente
- [ ] Modal de guardar caso se abre correctamente

---

### ✅ **FASE 1 COMPLETA CUANDO:**
- [ ] Tabla de eventos muestra columna "Giro"
- [ ] Tabla de eventos muestra columnas de aceleraciones
- [ ] Los valores se muestran correctamente formateados
- [ ] Hay indicadores visuales en el mapa (opcional)

---

### ✅ **FASE 2 COMPLETA CUANDO:**
- [ ] Tabla `evaluations` creada en BD
- [ ] Endpoints `/api/evaluations` responden
- [ ] Modal "Evaluar Sesión" se abre desde visor
- [ ] Se puede crear evaluación y guardar
- [ ] Página evaluaciones muestra datos reales
- [ ] Gráficos de progreso funcionan

---

### ✅ **FASE 3 COMPLETA CUANDO:**
- [ ] Se puede seleccionar tramo en timeline
- [ ] Tramo seleccionado se resalta en mapa
- [ ] Modal guardar tramo funciona
- [ ] Tramos guardados aparecen en visor
- [ ] Se pueden editar/eliminar tramos

---

## 📞 COMUNICACIÓN CON USUARIO

**Después de cada fase completada, preguntar:**
1. ¿Funciona como esperabas?
2. ¿Hay algo que no se ve bien?
3. ¿Quieres continuar con la siguiente fase?

**NO asumir que todo está bien. Validar siempre.**

---

## 🎉 ESTADO FINAL ESPERADO

Al completar todas las fases:

### **Usuario podrá:**
- ✅ Ver sus sesiones con todos los datos (incluyendo giros y aceleraciones)
- ✅ Comparar dos sesiones lado a lado
- ✅ Guardar sesiones como casos de estudio
- ✅ Evaluar sesiones con puntuación y comentarios
- ✅ Ver progreso de evaluaciones a lo largo del tiempo
- ✅ Seleccionar y guardar tramos específicos (opcional)
- ✅ Filtrar y buscar casos de estudio
- ✅ Exportar reportes en PDF

### **Sistema será:**
- ✅ 100% funcional para formación de conductores
- ✅ Útil en escenarios reales de formación
- ✅ Intuitivo y fácil de usar
- ✅ Escalable (se pueden agregar más funcionalidades)

---

## ⏭️ ¿EMPEZAMOS?

**Paso inmediato:** Ejecuta los comandos de consola del INFORME_FINAL_FORMACION.md (PASO 1) y dime qué sale.

**Luego:** Arreglo lo que esté fallando y seguimos con el plan. 🚀
