# 🚒 VISIÓN Y PROPUESTA: SISTEMA DE FORMACIÓN PARA VEHÍCULOS DE EMERGENCIA

**Fecha:** 2026-01-13  
**Autor:** Análisis conjunto Usuario + IA  
**Objetivo:** Definir funcionalidad útil y práctica para la formación de conductores de emergencias

---

## 📊 SITUACIÓN ACTUAL

### ✅ Lo que TENEMOS funcionando

#### 1. **Visor Operativo** (`/formacion/visor`)
- **Funcionalidad:**
  - Selector de vehículo + sesión
  - Visualización de recorrido GPS en mapa
  - Eventos sincronizados con la ruta
  - Timeline con puntos GPS y eventos
  
- **Datos disponibles en BBDD:**
  - **GPS**: Puntos de geolocalización con coordenadas, velocidad, timestamp
  - **Estabilidad**: Eventos de estabilidad (leves, graves, críticos)
  - **Rotativo**: Estado rotativo (clave 2 / clave 5) durante el recorrido
  - **Sesiones**: Agrupación por tramos según segmentos de conducción

- **Lo que hace BIEN:**
  - Ver UN recorrido de UN vehículo de UN día
  - Sincronizar eventos con el mapa
  - Navegar por la timeline
  
- **Lo que NO puede hacer:**
  - ❌ Comparar dos sesiones lado a lado
  - ❌ Guardar casos de estudio desde el visor
  - ❌ Marcar/anotar tramos específicos del recorrido
  - ❌ Crear evaluaciones desde el visor
  - ❌ Filtrar o segmentar tramos por características

#### 2. **Casos de Estudio** (`/formacion/casos-estudio`)
- **Funcionalidad (actual):**
  - Biblioteca visual de casos guardados
  - Categorización: Buena práctica / Error común / Caso crítico
  - Filtros por tipo, tags, favoritos
  - Vista de tarjetas con metadatos
  
- **Problemas:**
  - ❌ **Datos mockeados** (no conectados a backend real)
  - ❌ **No hay forma de CREAR** un caso desde el visor
  - ❌ **No está claro QUÉ es** un caso de estudio (¿sesión completa? ¿tramo?)
  - ❌ No se pueden añadir observaciones/notas desde el visor
  - ❌ Botón "Nuevo Caso" sin funcionalidad

#### 3. **Evaluaciones** (`/formacion/evaluaciones`)
- **Funcionalidad (actual):**
  - Historial de evaluaciones
  - Estadísticas de progreso (puntuación media, tendencia, mejor score)
  - Comentarios del instructor
  
- **Problemas:**
  - ❌ **Datos mockeados**
  - ❌ **No hay flujo de CREACIÓN** de evaluaciones
  - ❌ No está claro CÓMO se genera una evaluación
  - ❌ No se vincula con el visor para evaluar sesiones

---

## 🎯 PROPUESTA DE FUNCIONALIDAD REAL Y ÚTIL

### 🧭 Principios de Diseño

1. **Foco en aprendizaje práctico**: Cada funcionalidad debe ayudar a **mejorar la conducción**
2. **Flujo natural**: Visualizar → Analizar → Comparar → Guardar → Evaluar
3. **No funcionalidades decorativas**: Solo lo que realmente se usaría en formación
4. **Datos reales**: Todo conectado a la BBDD real (GPS, estabilidad, rotativo)

---

## 📋 FUNCIONALIDADES PROPUESTAS (PRIORIDAD)

### 🟢 **P0 - CRÍTICAS** (Implementar YA)

#### 1. **Comparador Dual de Sesiones**
**Problema que resuelve:** Un instructor quiere mostrar dos recorridos del mismo vehículo (o diferentes) para comparar conducción buena vs mala.

**Funcionalidad:**
- **Vista dual:** Dos mapas lado a lado + dos timelines sincronizadas
- **Comparación estadística:**
  - Eventos totales (A vs B)
  - Tiempo con rotativo encendido (A vs B)
  - Velocidad promedio/máxima (A vs B)
  - Km recorridos (A vs B)
  - Duración total (A vs B)
- **Sincronización de timeline:**
  - Opción de reproducir ambas al mismo tiempo (si recorridos son similares)
  - Opción de reproducir independiente
- **Exportar comparación a PDF**

**Ubicación:** `/formacion/visor` → Botón "Comparar con otra sesión"

**Flujo:**
1. Usuario selecciona sesión A en visor
2. Click en "Comparar"
3. Selector aparece para elegir sesión B
4. Vista se divide en dos columnas:
   - Izquierda: Sesión A (mapa + timeline + stats)
   - Derecha: Sesión B (mapa + timeline + stats)
5. Panel central: Comparativa de métricas clave
6. Botón: "Exportar comparación a PDF"

---

#### 2. **Crear Caso de Estudio desde el Visor**
**Problema que resuelve:** Un instructor ve un recorrido interesante y quiere guardarlo como caso de estudio para formación futura.

**Funcionalidad:**
- **Desde el visor:** Botón "Guardar como Caso de Estudio"
- **Modal de creación:**
  - Título del caso (ej: "Conducción ejemplar en emergencia nocturna")
  - Descripción detallada (máx 500 caracteres)
  - Categoría: Buena práctica / Error común / Caso crítico
  - Tags personalizados (ej: "nocturno", "lluvia", "exceso-velocidad")
  - **Guardar sesión COMPLETA** o **seleccionar TRAMOS específicos** (ver funcionalidad siguiente)
- **Guardado en BBDD:** Tabla `case_studies` con:
  - `id`, `title`, `description`, `type`, `tags`
  - `session_id` (referencia a sesión completa)
  - O `segment_ids` (array de IDs de tramos específicos)
  - `created_by` (usuario instructor)
  - `created_at`, `is_favorite`, `thumbnail` (screenshot del mapa)

**Flujo:**
1. Usuario visualiza sesión en visor
2. Click en "Guardar como Caso"
3. Modal se abre con campos
4. Opción: "Guardar sesión completa" o "Seleccionar tramos"
5. Al guardar → Se crea entrada en `case_studies`
6. Aparece en `/formacion/casos-estudio`

---

#### 3. **Segmentación y Marcado de Tramos**
**Problema que resuelve:** Un recorrido puede tener partes buenas y malas. El instructor quiere aislar tramos específicos para analizar o guardar.

**Funcionalidad:**
- **En el visor:** Herramienta de selección de tramos
  - Drag & drop en timeline para marcar inicio/fin de tramo
  - Vista del tramo seleccionado resaltado en mapa
- **Acciones sobre tramo:**
  - Reproducir solo ese tramo
  - Ver estadísticas solo de ese tramo
  - Añadir observaciones/notas al tramo
  - Guardar como caso de estudio
  - Marcar como "problema detectado" o "ejemplo a seguir"
- **Guardado en BBDD:** Tabla `segments` con:
  - `id`, `session_id`, `start_timestamp`, `end_timestamp`
  - `label` (nombre del tramo, ej: "Curva peligrosa")
  - `notes` (observaciones)
  - `category` (problema / buena-practica / neutro)
  - `created_by`, `created_at`

**Flujo:**
1. Usuario en visor
2. Click en "Marcar tramo"
3. Drag en timeline desde punto A → punto B
4. Mapa resalta solo ese tramo
5. Panel lateral muestra:
   - Stats del tramo
   - Campo de notas
   - Botón "Guardar tramo"
6. Al guardar → Entrada en `segments`
7. Tramos guardados visibles en visor como marcadores

---

### 🟡 **P1 - IMPORTANTES** (Siguiente iteración)

#### 4. **Evaluación de Sesiones por Instructor**
**Problema que resuelve:** Un instructor revisa una sesión de un alumno y quiere dejar evaluación formal.

**Funcionalidad:**
- **Desde el visor:** Botón "Evaluar sesión"
- **Modal de evaluación:**
  - Puntuación (0-100)
  - Estado: Aprobado / Mejorable / No superado
  - Eventos detectados (automático desde datos)
  - Comentarios del instructor (campo texto)
  - Valoración por estrellas (1-5)
  - Puntos fuertes / Áreas de mejora
- **Guardado en BBDD:** Tabla `evaluations` con:
  - `id`, `session_id`, `instructor_id`, `student_id`
  - `score`, `status`, `event_count`, `notes`, `rating`
  - `created_at`, `previous_score` (para cálculo de tendencia)
- **Vista en `/formacion/evaluaciones`:**
  - Historial de evaluaciones con datos reales
  - Progreso del alumno a lo largo del tiempo
  - Gráficos de evolución

**Flujo:**
1. Instructor revisa sesión en visor
2. Click en "Evaluar"
3. Completa formulario de evaluación
4. Al guardar → Entrada en `evaluations`
5. Alumno puede ver su evaluación en `/formacion/evaluaciones`

---

#### 5. **Filtros y Búsqueda Avanzada de Sesiones**
**Problema que resuelve:** Encontrar sesiones específicas entre cientos de recorridos.

**Funcionalidad:**
- **Filtros adicionales:**
  - Por rango de fechas
  - Por duración (ej: >30min, <1h)
  - Por número de eventos (ej: >5 eventos)
  - Por velocidad máxima alcanzada
  - Por tiempo con rotativo encendido
  - Por tipo de evento (frenada brusca, exceso velocidad, etc.)
  - Por evaluación (aprobado / mejorable / no superado)
- **Búsqueda por texto libre:** (ej: "nocturno", "lluvia", tags de casos)
- **Guardado de filtros:** "Mis búsquedas guardadas"

**Flujo:**
1. Usuario en visor
2. Click en "Filtros avanzados"
3. Panel lateral con todos los filtros
4. Aplicar filtros → Lista de sesiones se actualiza
5. Opción: "Guardar búsqueda" → Se guarda configuración de filtros

---

#### 6. **Biblioteca de Observaciones y Comentarios**
**Problema que resuelve:** Durante formación, instructor hace observaciones en tiempo real. Necesita sistema de notas estructuradas.

**Funcionalidad:**
- **En el visor:** Botón "Añadir observación"
- **Modal rápido:**
  - Timestamp actual (automático, desde posición de timeline)
  - Tipo: Info / Advertencia / Error crítico
  - Nota de texto
  - Captura de pantalla del mapa (opcional)
- **Vista de observaciones:** Panel lateral con todas las observaciones de la sesión
  - Ordenadas por timestamp
  - Click en observación → timeline salta a ese punto
- **Guardado en BBDD:** Tabla `observations` con:
  - `id`, `session_id`, `timestamp`, `type`, `note`, `screenshot_url`
  - `created_by`, `created_at`

**Flujo:**
1. Instructor visualiza sesión
2. Detecta algo importante en minuto 12:30
3. Click "Añadir observación"
4. Escribe: "Exceso de velocidad innecesario en zona residencial"
5. Tipo: Advertencia
6. Guardar → Marcador aparece en timeline
7. Cuando alumno revisa sesión, ve todas las observaciones

---

### 🔵 **P2 - DESEABLES** (Futuro)

#### 7. **Modo Instructor vs Modo Alumno**
- **Instructor:** Puede crear casos, evaluar, añadir observaciones
- **Alumno:** Solo visualizar, ver sus evaluaciones, comparar sus propias sesiones

#### 8. **Estadísticas Agregadas de Formación**
- Progreso de todos los alumnos
- Mejora promedio después de X sesiones
- Errores más comunes
- Casos más consultados

#### 9. **Simulador de Recorrido**
- Reproducción automática animada del recorrido
- Velocidad ajustable (1x, 2x, 4x)
- Pause en eventos automáticos

#### 10. **Integración con IA**
- Análisis automático de sesiones
- Detección de patrones peligrosos
- Sugerencias de mejora personalizadas

---

## 🗂️ ESTRUCTURA DE DATOS PROPUESTA (Backend)

### Tablas a crear/modificar:

```sql
-- Casos de estudio
CREATE TABLE case_studies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(200) NOT NULL,
    description TEXT,
    type VARCHAR(50) NOT NULL, -- 'buena-practica', 'error-comun', 'caso-critico'
    tags TEXT[], -- Array de tags
    score INT, -- Puntuación 0-100
    session_id UUID REFERENCES sessions(id), -- Sesión completa
    segment_ids UUID[], -- O tramos específicos
    event_count INT,
    duration INT, -- Segundos
    is_favorite BOOLEAN DEFAULT false,
    thumbnail_url TEXT, -- URL del screenshot
    created_by UUID REFERENCES users(id),
    organization_id UUID REFERENCES organizations(id),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Segmentos/Tramos marcados
CREATE TABLE segments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES sessions(id) NOT NULL,
    start_timestamp TIMESTAMP NOT NULL,
    end_timestamp TIMESTAMP NOT NULL,
    label VARCHAR(200), -- Nombre del tramo
    notes TEXT, -- Observaciones
    category VARCHAR(50), -- 'problema', 'buena-practica', 'neutro'
    metadata JSONB, -- Stats del tramo (velocidad, eventos, etc.)
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Evaluaciones de sesiones
CREATE TABLE evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES sessions(id) NOT NULL,
    instructor_id UUID REFERENCES users(id) NOT NULL,
    student_id UUID REFERENCES users(id),
    score INT NOT NULL, -- 0-100
    status VARCHAR(50) NOT NULL, -- 'aprobado', 'mejorable', 'suspendido'
    event_count INT,
    duration INT,
    notes TEXT, -- Comentarios del instructor
    rating INT, -- 1-5 estrellas
    previous_score INT, -- Para calcular tendencia
    organization_id UUID REFERENCES organizations(id),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Observaciones en sesiones
CREATE TABLE observations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES sessions(id) NOT NULL,
    timestamp TIMESTAMP NOT NULL, -- Momento específico en el recorrido
    type VARCHAR(50) NOT NULL, -- 'info', 'warning', 'critical'
    note TEXT NOT NULL,
    screenshot_url TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT NOW()
);
```

---

## 🛣️ ROADMAP DE IMPLEMENTACIÓN

### **FASE 1: Comparador y Casos** (1-2 semanas)
- [ ] Comparador dual de sesiones
- [ ] Modal "Guardar como Caso de Estudio"
- [ ] Backend: Tabla `case_studies`
- [ ] API endpoints: `POST /api/case-studies`, `GET /api/case-studies`
- [ ] Conectar página Casos de Estudio con datos reales

### **FASE 2: Tramos y Evaluaciones** (1-2 semanas)
- [ ] Herramienta de segmentación de tramos
- [ ] Backend: Tabla `segments`
- [ ] Modal "Evaluar sesión"
- [ ] Backend: Tabla `evaluations`
- [ ] Conectar página Evaluaciones con datos reales

### **FASE 3: Observaciones y Filtros** (1 semana)
- [ ] Sistema de observaciones en visor
- [ ] Backend: Tabla `observations`
- [ ] Filtros avanzados en visor
- [ ] Guardado de filtros personalizados

### **FASE 4: Pulido y UX** (1 semana)
- [ ] Exportación PDF de comparaciones
- [ ] Thumbnails automáticos de casos
- [ ] Gráficos de evolución en evaluaciones
- [ ] Testing con usuarios reales (instructores)

---

## 🎓 CASOS DE USO REALES

### **Caso 1: Formación de conductor nuevo**
1. Instructor asigna caso de estudio "Conducción ejemplar nocturna"
2. Alumno visualiza en visor
3. Alumno practica con su propio recorrido nocturno
4. Instructor compara ambas sesiones lado a lado
5. Instructor crea evaluación con observaciones
6. Alumno revisa su evaluación y mejora

### **Caso 2: Análisis de incidente grave**
1. Se detecta sesión con múltiples eventos críticos
2. Instructor marca el tramo problemático (curva a alta velocidad)
3. Añade observaciones en puntos clave
4. Guarda como caso de estudio "Caso crítico"
5. Se usa en futuras formaciones como ejemplo

### **Caso 3: Progreso de equipo**
1. Instructor filtra sesiones de último mes
2. Ve evaluaciones de todos los conductores
3. Identifica patrones comunes (ej: frenadas bruscas)
4. Crea caso de estudio específico para ese problema
5. Todo el equipo lo revisa en formación grupal

---

## ✅ VALIDACIÓN DE FUNCIONALIDADES

### ¿Cómo validar que una funcionalidad es útil?

**Pregunta clave:** *"¿Un instructor o alumno usaría esto en una formación real?"*

**Criterios:**
1. ✅ Resuelve un problema real de formación
2. ✅ Aporta valor claro (aprender, mejorar, comparar)
3. ✅ No es solo decorativo o "bonito de ver"
4. ✅ Se integra en un flujo natural (visualizar → analizar → actuar)
5. ✅ Usa datos reales de la BBDD (GPS, estabilidad, rotativo)

**Rechazar funcionalidades:**
- ❌ "Sería chulo tener un dashboard con gráficos 3D" → ¿Para qué? ¿Ayuda a formar?
- ❌ "Agregar badges/trofeos por logros" → Puede ser P3, pero no prioritario
- ❌ "Vista de realidad virtual del recorrido" → Over-engineering

---

## 📊 MÉTRICAS DE ÉXITO

**¿Cómo sabremos que el sistema funciona?**

1. **Casos de estudio creados:** >10 casos en primer mes
2. **Evaluaciones registradas:** >20 evaluaciones en primer mes
3. **Comparaciones realizadas:** >30 comparaciones en primer mes
4. **Observaciones añadidas:** >50 observaciones en primer mes
5. **Feedback de instructores:** "Esto realmente nos ayuda a formar mejor"

---

## 🚀 SIGUIENTE PASO

**Decisión a tomar AHORA:**

¿Empezamos por FASE 1 (Comparador + Casos de Estudio)?

Si la respuesta es **SÍ**, empezamos implementando:
1. Comparador dual de sesiones (P0)
2. Modal "Guardar como Caso" (P0)
3. Backend para `case_studies` (P0)
4. Conectar página de casos con datos reales (P0)

**¿Procedemos?** 🚀
