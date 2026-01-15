# 🎓 ANÁLISIS DEL MÓDULO DE FORMACIÓN - PERSPECTIVA BOMBERO

**Fecha:** 2026-01-13  
**Propósito:** Explicar detalladamente cada componente del módulo de Formación y qué información práctica muestra a los bomberos

---

## 📋 ÍNDICE

1. [Visor Operativo](#visor-operativo)
2. [Casos de Estudio](#casos-de-estudio)
3. [Evaluaciones](#evaluaciones)
4. [Estudiantes](#estudiantes)
5. [Visor 3D](#visor-3d)
6. [Flujos de Trabajo Prácticos](#flujos-de-trabajo-prácticos)

---

## 🎬 VISOR OPERATIVO

### **¿Qué es el Visor Operativo?**

El Visor Operativo es como un **"reproductor de video"** de una misión completa. Permite reproducir una misión paso a paso, viendo exactamente qué pasó en cada momento, como si estuvieras viendo una película de la misión.

### **¿Qué información ve un bombero aquí?**

#### **1. Barra de Filtros (Arriba)**

- **Selector de Vehículo:** Elegir qué vehículo quieres revisar
- **Selector de Fecha:** Elegir qué día quieres ver
- **Para qué sirve:** Filtrar rápidamente la misión que quieres analizar

#### **2. Timeline (Línea de Tiempo) - La Parte Principal**

El timeline muestra toda la misión de principio a fin. Es como una barra de progreso de un video, pero con mucha más información:

**A. Barra de Progreso Principal:**
- Muestra toda la duración de la misión
- Puedes hacer clic en cualquier punto para saltar a ese momento
- Se ve un "cursor" que indica el momento actual que estás viendo

**B. Segmentos de la Misión:**
- La barra está dividida en **segmentos de colores** que representan diferentes estados:
  - **Clave 0:** Mantenimiento
  - **Clave 1:** En parque
  - **Clave 2:** En emergencia (rotativo encendido)
  - **Clave 3:** En servicio normal
  - **Clave 5:** En emergencia con prioridad
- **Para qué sirve:** Ver rápidamente cuánto tiempo se estuvo en emergencia vs servicio normal

**C. Eventos Marcados en el Timeline:**
- **Puntos rojos/naranjas/amarillos:** Eventos de estabilidad detectados
  - 🔴 **Rojo:** Eventos críticos (muy peligrosos)
  - 🟠 **Naranja:** Eventos moderados
  - 🟡 **Amarillo:** Eventos leves
- **Puntos azules:** Excesos de velocidad
- **Puntos verdes:** Eventos de geofences (entrada/salida de zonas)
- **Para qué sirve:** Ver de un vistazo dónde ocurrieron los problemas durante la misión

**D. Gráfica de Índice de Estabilidad (SI):**
- Una línea que muestra cómo cambió el SI durante toda la misión
- **Verde:** SI alto (conducción estable)
- **Amarillo:** SI medio (atención)
- **Rojo:** SI bajo (peligroso)
- **Para qué sirve:** Ver rápidamente qué momentos fueron más peligrosos

#### **3. Mapa GPS (Centro de la Pantalla)**

- **Ruta Completa:** Línea azul que muestra todo el recorrido
- **Posición Actual:** Punto que se mueve según avanza la reproducción
- **Eventos Marcados:** Puntos de colores en el mapa donde ocurrieron eventos
- **Geofences:** Zonas marcadas (si el vehículo entró en zonas prohibidas)
- **Para qué sirve:** Ver exactamente por dónde se fue y dónde ocurrieron los problemas

#### **4. HUD (Heads-Up Display) - Panel de Métricas en Tiempo Real**

El HUD muestra información que se actualiza según avanza la reproducción:

**A. Métricas del Momento Actual:**
- **Velocidad:** Velocidad actual en ese momento (ej: "65 km/h")
- **Aceleración Lateral:** Fuerza en curvas (ej: "2.3 m/s²")
- **Aceleración Longitudinal:** Fuerza en frenazos/aceleraciones (ej: "-4.2 m/s²")
- **Índice de Estabilidad (SI):** Estabilidad actual (ej: "0.45")
- **Inclinación (Roll):** Inclinación lateral del vehículo (ej: "8.5°")
- **Inclinación (Pitch):** Inclinación frontal (ej: "-2.1°")

**B. Tiempos Acumulados:**
- **Tiempo total:** Cuánto tiempo ha pasado desde el inicio
- **Tiempo en Clave 2:** Cuánto tiempo se ha estado en emergencia
- **Tiempo en Clave 5:** Cuánto tiempo en emergencia con prioridad
- **Tiempo en Clave 3:** Cuánto tiempo en servicio normal

**C. Próximos Eventos:**
- Lista de eventos que están por venir
- Muestra: tipo, severidad, distancia/tiempo hasta el evento
- **Para qué sirve:** Anticipar qué va a pasar

**D. Estado del Rotativo:**
- Indicador si el rotativo está encendido o apagado
- **Para qué sirve:** Verificar que se usó el rotativo cuando correspondía

#### **5. Controles de Reproducción**

- **▶️ Play/Pausa:** Reproducir o pausar la misión
- **Velocidad:** Cambiar la velocidad de reproducción
  - **x0.5:** Mitad de velocidad (más lento, para análisis detallado)
  - **x1:** Velocidad normal
  - **x2:** Doble velocidad
  - **x5:** Cinco veces más rápido
  - **x10:** Diez veces más rápido
  - **x30:** Treinta veces más rápido (para ver la misión completa rápidamente)
- **⏮️ Anterior Evento / ⏭️ Siguiente Evento:** Saltar directamente a eventos
- **Para qué sirve:** Controlar cómo quieres ver la misión (lento para analizar, rápido para resumen)

#### **6. Narrativas IA (Abajo)**

- **Qué es:** Descripciones automáticas en lenguaje natural de lo que está pasando
- **Ejemplos:**
  - "Curva cerrada a la derecha a 65 km/h con aceleración lateral de 2.3 m/s². Inclinación de 8.5° detectada. SI crítico de 0.15."
  - "Frenazo brusco detectado a 80 km/h con aceleración longitudinal de -4.2 m/s²."
  - "Entrada en zona de geofence: Base Central a las 14:23:15"
- **Para qué sirve:** Entender qué pasó sin necesidad de interpretar números técnicos

#### **7. Resumen Diario (Daily Summary)**

- **Métricas Totales:**
  - Distancia total recorrida
  - Duración total
  - Velocidad promedio
  - Velocidad máxima
  - Número de eventos
  - Tiempo con rotativo
- **Para qué sirve:** Ver un resumen rápido de toda la misión

### **¿Cómo se usa el Visor Operativo?**

#### **Caso de Uso 1: Revisar una Misión Después de una Emergencia**

1. **Seleccionar vehículo y fecha** en los filtros
2. **Esperar a que cargue** el timeline
3. **Hacer clic en Play** para reproducir la misión
4. **Observar:**
   - El mapa muestra el recorrido
   - El HUD muestra métricas en tiempo real
   - Los eventos aparecen marcados en el timeline y el mapa
5. **Pausar en momentos problemáticos** para analizar:
   - Ver exactamente qué velocidad tenía
   - Ver la inclinación del vehículo
   - Leer la narrativa del evento
6. **Usar controles de velocidad:**
   - **x0.5 o x1** para análisis detallado
   - **x5 o x10** para ver la misión completa rápidamente

#### **Caso de Uso 2: Entrenar a un Nuevo Conductor**

1. **Seleccionar una misión de ejemplo** (preferiblemente una bien ejecutada)
2. **Reproducir la misión** con el nuevo conductor presente
3. **Pausar en momentos clave** para explicar:
   - "Aquí se tomó la curva correctamente, mira la velocidad y la inclinación"
   - "Aquí se frenó suavemente, la aceleración es baja"
   - "Aquí se activó el rotativo, como debe ser en emergencia"
4. **Señalar eventos problemáticos** y explicar qué se hizo mal
5. **Usar las narrativas** para explicar en lenguaje natural

#### **Caso de Uso 3: Analizar un Incidente Específico**

1. **Ir directamente al evento** usando el botón "Siguiente Evento"
2. **Ver el contexto:**
   - ¿A qué velocidad iba?
   - ¿Dónde estaba (en el mapa)?
   - ¿Qué estaba haciendo (frenando, girando, acelerando)?
3. **Ver los segundos antes y después** del evento
4. **Leer la narrativa** para entender qué pasó
5. **Exportar o guardar** como caso de estudio si es importante

---

## 📚 CASOS DE ESTUDIO

### **¿Qué son los Casos de Estudio?**

Los Casos de Estudio son **misiones guardadas** que se pueden usar para formación, análisis o referencia. Es como tener una "biblioteca" de misiones importantes.

### **¿Qué información ve un bombero aquí?**

#### **1. Vista de Biblioteca (Grid de Tarjetas)**

Cada caso de estudio se muestra como una **tarjeta** con:

**A. Preview Visual:**
- **Color de fondo** según el tipo:
  - 🟢 **Verde:** Buena práctica (ejemplo a seguir)
  - 🟠 **Naranja:** Error común (para aprender qué no hacer)
  - 🔴 **Rojo:** Caso crítico (situación peligrosa para analizar)
- **Icono grande** que indica el tipo
- **Badge de puntuación** (si tiene evaluación)

**B. Información del Caso:**
- **Título:** Nombre descriptivo del caso (ej: "Curva peligrosa en Avenida Central")
- **Descripción:** Breve explicación de qué es el caso
- **Tipo:** Badge que indica si es buena práctica, error común o caso crítico
- **Vehículo:** Qué vehículo se usó
- **Fecha:** Cuándo ocurrió
- **Tags (Etiquetas):** Palabras clave para buscar (ej: "curva", "velocidad", "emergencia")
- **Favorito:** Estrella para marcar casos importantes

**C. Estadísticas Rápidas:**
- Número de eventos
- Duración
- Distancia
- Velocidad promedio/máxima

#### **2. Estadísticas Generales (Arriba)**

- **Total de casos:** Cuántos casos hay guardados
- **Buenas prácticas:** Cuántos casos son ejemplos positivos
- **Errores comunes:** Cuántos casos son para aprender de errores
- **Casos críticos:** Cuántos casos son situaciones peligrosas

#### **3. Filtros y Búsqueda**

- **Barra de búsqueda:** Buscar por título, descripción, vehículo o tags
- **Filtro por tipo:** Mostrar solo buenas prácticas, errores comunes o casos críticos
- **Solo favoritos:** Mostrar solo casos marcados como favoritos
- **Para qué sirve:** Encontrar rápidamente el caso que necesitas

#### **4. Acciones Disponibles**

- **Ver caso:** Abre el caso en el Visor Operativo
- **Editar:** Modificar título, descripción, tags (solo instructores)
- **Compartir:** Compartir el caso con otros
- **Descargar:** Descargar el caso como archivo
- **Eliminar:** Eliminar el caso (solo instructores)
- **Marcar como favorito:** Guardar en favoritos para acceso rápido

### **¿Para qué sirven los Casos de Estudio?**

#### **Caso de Uso 1: Crear Material de Formación**

1. **Después de una misión importante:**
   - Si fue bien ejecutada → Guardar como "Buena Práctica"
   - Si tuvo errores → Guardar como "Error Común"
   - Si fue peligrosa → Guardar como "Caso Crítico"

2. **Desde el Visor Operativo:**
   - Reproducir la misión
   - Cuando encuentres un momento importante, hacer clic en "Guardar como Caso de Estudio"
   - Completar:
     - Título descriptivo
     - Descripción
     - Tipo (buena práctica/error común/caso crítico)
     - Tags para facilitar búsqueda

3. **Usar en formación:**
   - Los nuevos conductores pueden ver casos de "Buenas Prácticas" para aprender
   - Pueden ver "Errores Comunes" para saber qué evitar
   - Pueden analizar "Casos Críticos" para entender situaciones peligrosas

#### **Caso de Uso 2: Biblioteca de Referencia**

1. **Guardar casos importantes:**
   - Situaciones especiales (emergencias complejas)
   - Rutas problemáticas
   - Ejemplos de buen manejo

2. **Organizar con tags:**
   - "curva-peligrosa"
   - "rotativo"
   - "velocidad"
   - "emergencia-urbana"

3. **Buscar cuando se necesite:**
   - "Necesito mostrar un ejemplo de buena conducción en emergencia"
   - Buscar por tag "emergencia" y tipo "buena-practica"

#### **Caso de Uso 3: Análisis Comparativo**

1. **Guardar casos similares:**
   - Misma ruta en diferentes momentos
   - Mismo conductor en diferentes situaciones
   - Diferentes conductores en la misma ruta

2. **Comparar usando el Comparador:**
   - Abrir dos casos lado a lado
   - Ver diferencias en el desempeño

---

## 📝 EVALUACIONES

### **¿Qué es el Sistema de Evaluaciones?**

El Sistema de Evaluaciones permite a los **instructores** evaluar el desempeño de los conductores en misiones específicas, dando puntuaciones, comentarios y recomendaciones.

### **¿Qué información ve un bombero aquí?**

#### **1. Tarjetas de Resumen (Arriba)**

**A. Puntuación Media:**
- Promedio de todas las evaluaciones recibidas
- Barra de progreso visual
- **Para qué sirve:** Ver rápidamente el nivel general

**B. Sesiones Evaluadas:**
- Número total de misiones que han sido evaluadas
- **Para qué sirve:** Saber cuánta experiencia evaluada tiene

**C. Mejora Media:**
- Promedio de mejora entre evaluaciones
- **Verde:** Mejora positiva
- **Rojo:** Empeoramiento
- **Para qué sirve:** Ver si está mejorando con el tiempo

**D. Mejor Puntuación:**
- La puntuación más alta alcanzada
- **Para qué sirve:** Ver el potencial máximo

#### **2. Tabla de Historial de Evaluaciones**

Cada fila muestra una evaluación con:

**A. Información Básica:**
- **Fecha:** Cuándo se hizo la evaluación
- **Vehículo:** Qué vehículo se usó
- **Puntuación:** Puntuación numérica (0-100)
  - **Verde (80-100):** Excelente
  - **Naranja (60-79):** Bueno
  - **Rojo (0-59):** Necesita mejora

**B. Tendencia:**
- **Flecha arriba (verde):** Mejoró respecto a la evaluación anterior
- **Flecha abajo (rojo):** Empeoró
- **Flecha plana (gris):** Sin cambio
- **Número:** Diferencia con la evaluación anterior (ej: "+5" significa 5 puntos más)

**C. Eventos:**
- Número de eventos detectados en la misión
- **Color:**
  - **Verde:** Pocos eventos (0-3)
  - **Naranja:** Eventos moderados (4-5)
  - **Rojo:** Muchos eventos (6+)

**D. Estado:**
- **Aprobado (verde):** Puntuación ≥ 80
- **Mejorable (naranja):** Puntuación 60-79
- **No Superado (rojo):** Puntuación < 60

**E. Valoración:**
- Estrellas (1-5) que da el instructor
- **Para qué sirve:** Evaluación cualitativa además de la numérica

**F. Instructor:**
- Nombre del instructor que hizo la evaluación

**G. Acciones:**
- **Ver sesión:** Abre la misión en el Visor Operativo
- **Descargar informe:** Descarga un PDF con la evaluación completa

#### **3. Comentarios del Instructor (Abajo)**

- **Qué es:** Sección que muestra todos los comentarios escritos por instructores
- **Información mostrada:**
  - Comentario completo
  - Nombre del instructor
  - Fecha
  - Color según estado (verde/naranja/rojo)
- **Para qué sirve:** Leer feedback detallado sobre el desempeño

### **¿Cómo se Crea una Evaluación? (Para Instructores)**

#### **Paso a Paso:**

1. **Abrir el Visor Operativo** con la misión a evaluar

2. **Hacer clic en "Evaluar Sesión"** (botón o menú)

3. **Completar el Formulario:**

   **A. Nombre del Conductor/Estudiante:**
   - Escribir el nombre de la persona que condujo
   - **Obligatorio**

   **B. Puntuación (0-100):**
   - Usar el slider para dar una puntuación
   - El sistema sugiere automáticamente el estado:
     - **80-100:** Aprobado
     - **60-79:** Mejorable
     - **0-59:** Suspendido

   **C. Estado:**
   - Seleccionar: Aprobado / Mejorable / Suspendido
   - Se ajusta automáticamente según la puntuación

   **D. Valoración (Estrellas):**
   - Dar 1-5 estrellas
   - Evaluación cualitativa rápida

   **E. Comentarios:**
   - Escribir feedback detallado
   - **Obligatorio**
   - Ejemplos:
     - "Buena mejora en control de velocidad. Sigue trabajando en frenadas más suaves."
     - "Muchos eventos críticos en curvas. Necesita reducir velocidad antes de entrar en curvas."

   **F. Puntos Fuertes:**
   - Seleccionar o escribir aspectos positivos
   - Opciones predefinidas:
     - Control de velocidad
     - Conducción suave
     - Buen uso del rotativo
     - Respeto de normas
     - Anticipación
     - Estabilidad
     - etc.

   **G. Áreas de Mejora:**
   - Seleccionar o escribir aspectos a mejorar
   - Opciones predefinidas:
     - Exceso de velocidad
     - Frenadas bruscas
     - Giros bruscos
     - Uso del rotativo
     - etc.

4. **Guardar la Evaluación:**
   - Hacer clic en "Guardar Evaluación"
   - La evaluación se guarda y aparece en el historial del conductor

### **¿Para qué sirven las Evaluaciones?**

#### **Caso de Uso 1: Seguimiento del Progreso**

1. **Ver el historial de evaluaciones** de un conductor
2. **Observar la tendencia:**
   - ¿Las puntuaciones van subiendo?
   - ¿Hay mejoras consistentes?
   - ¿Hay áreas que siempre necesitan mejora?
3. **Identificar patrones:**
   - "Siempre tiene problemas en curvas"
   - "Mejora en velocidad pero empeora en frenadas"

#### **Caso de Uso 2: Dar Feedback Estructurado**

1. **Después de una misión:**
   - Reproducir la misión en el Visor Operativo
   - Identificar momentos clave
   - Crear evaluación con:
     - Puntuación objetiva
     - Comentarios específicos
     - Puntos fuertes y áreas de mejora

2. **El conductor puede:**
   - Ver su evaluación
   - Leer los comentarios
   - Ver qué debe mejorar
   - Reproducir la misión para ver los errores señalados

#### **Caso de Uso 3: Documentación para Certificación**

1. **Acumular evaluaciones** de un conductor
2. **Verificar que cumple requisitos:**
   - Número mínimo de evaluaciones
   - Puntuación promedio mínima
   - Mejora consistente
3. **Generar certificado** cuando esté listo

---

## 👥 ESTUDIANTES

### **¿Qué es la Gestión de Estudiantes?**

La Gestión de Estudiantes es donde se **administran los conductores** del cuerpo de bomberos. Permite crear perfiles, ver progreso, asignar niveles y generar certificados.

### **¿Qué información ve un bombero aquí?**

#### **1. Lista de Estudiantes/Conductores**

Cada fila muestra un conductor con:

**A. Información Básica:**
- **Nombre:** Nombre completo
- **Email:** Correo electrónico
- **Nivel:** 
  - 🟢 **Novato:** Principiante
  - 🟡 **Intermedio:** Con experiencia básica
  - 🟠 **Avanzado:** Con experiencia considerable
  - 🔴 **Experto:** Nivel máximo
- **Estado:** Activo / Inactivo

**B. Progreso:**
- **Misiones:** Número de misiones completadas
- **Horas:** Horas totales de conducción
- **Evaluaciones:** Número de evaluaciones recibidas
- **Puntuación Media:** Promedio de todas las evaluaciones

**C. Badges/Logros:**
- Iconos que indican logros alcanzados
- Ejemplos:
  - 🏆 "Primera Misión"
  - ⭐ "10 Misiones Completadas"
  - 🎯 "Puntuación Perfecta"
  - 🚀 "Mejora Rápida"

**D. Acciones:**
- **Ver perfil:** Ver detalles completos del conductor
- **Editar:** Modificar información
- **Generar certificado:** Crear certificado PDF
- **Eliminar:** Eliminar conductor (solo ADMIN)

#### **2. Estadísticas Generales (Arriba)**

- **Total de conductores:** Cuántos hay registrados
- **Por nivel:** Cuántos en cada nivel
- **Activos/Inactivos:** Distribución por estado

#### **3. Filtros y Búsqueda**

- **Barra de búsqueda:** Buscar por nombre o email
- **Filtro por nivel:** Mostrar solo novatos, intermedios, etc.
- **Filtro por estado:** Activos o inactivos
- **Ordenar por:** Nombre, nivel, puntuación, misiones, etc.

#### **4. Crear Nuevo Estudiante**

**Campos requeridos:**
- **Nombre:** Nombre completo
- **Email:** Correo electrónico
- **Nivel inicial:** Novato (por defecto)
- **Organización:** A qué organización pertenece

**Campos opcionales:**
- **Teléfono**
- **Notas:** Información adicional

### **¿Para qué sirve la Gestión de Estudiantes?**

#### **Caso de Uso 1: Registrar Nuevos Conductores**

1. **Cuando llega un nuevo bombero:**
   - Crear su perfil en "Estudiantes"
   - Asignar nivel "Novato"
   - Asociar a su organización

2. **Asignar formación:**
   - Mostrarle casos de estudio de "Buenas Prácticas"
   - Programar evaluaciones después de sus primeras misiones

#### **Caso de Uso 2: Seguimiento del Progreso**

1. **Ver el perfil de un conductor:**
   - Número de misiones
   - Horas de conducción
   - Puntuación media
   - Historial de evaluaciones

2. **Identificar necesidades:**
   - Si tiene muchas evaluaciones bajas → necesita más formación
   - Si está mejorando → puede avanzar de nivel
   - Si tiene muchos eventos → necesita trabajar en estabilidad

#### **Caso de Uso 3: Generar Certificados**

1. **Cuando un conductor está listo:**
   - Verificar que cumple requisitos:
     - Número mínimo de misiones
     - Puntuación promedio mínima
     - Evaluaciones aprobadas

2. **Generar certificado:**
   - Hacer clic en "Generar Certificado"
   - Se crea un PDF profesional con:
     - Nombre del conductor
     - Nivel alcanzado
     - Estadísticas (misiones, horas, puntuación)
     - Fecha de emisión
     - Firma/logo de la organización

3. **Descargar e imprimir:**
   - El PDF se descarga automáticamente
   - Se puede imprimir para archivo físico

---

## 🎮 VISOR 3D

### **¿Qué es el Visor 3D?**

El Visor 3D muestra una **visualización en 3 dimensiones** de la inclinación del vehículo en tiempo real. Es como un "simulador" que muestra cómo se inclina el vehículo durante la conducción.

### **¿Qué información ve un bombero aquí?**

#### **1. Visualización 3D del Vehículo**

**A. Vehículo Renderizado:**
- Un vehículo 3D que se **inclina** según los datos reales
- **Inclinación Lateral (Roll):** Se inclina hacia los lados en curvas
  - **Derecha:** Inclinación positiva
  - **Izquierda:** Inclinación negativa
- **Inclinación Frontal (Pitch):** Se inclina hacia adelante/atrás
  - **Adelante (subida):** Inclinación positiva
  - **Atrás (bajada):** Inclinación negativa
- **Giro (Yaw):** Rotación del vehículo (dirección)

**B. Colores según Gravedad:**
- **Verde:** Inclinación normal (< 5° lateral, < 10° frontal)
- **Amarillo:** Inclinación de advertencia (5-15° lateral, 10-20° frontal)
- **Rojo:** Inclinación peligrosa (15-25° lateral, > 20° frontal)
- **Rojo Oscuro:** Inclinación crítica (> 25° lateral)

**C. Cuadrícula de Fondo:**
- Cuadrícula 3D que ayuda a visualizar la inclinación
- Se inclina junto con el vehículo para dar contexto

**D. Horizonte Artificial:**
- Línea horizontal que muestra el horizonte
- Se inclina según el roll del vehículo
- **Para qué sirve:** Ver visualmente qué tan inclinado está

#### **2. Panel de Información**

**A. Nombre del Vehículo:**
- Muestra qué vehículo se está visualizando

**B. Velocidad Actual:**
- Badge que muestra la velocidad en km/h
- Se actualiza en tiempo real

**C. Valores Numéricos (si está habilitado):**
- **Roll:** Inclinación lateral en grados (ej: "8.5°")
- **Pitch:** Inclinación frontal en grados (ej: "-2.1°")
- **Yaw:** Dirección en grados (ej: "145°")
- **Velocidad:** Velocidad actual
- **Aceleración:** Aceleración/deceleración en g

#### **3. Indicadores de Advertencia**

**A. Borde Rojo:**
- Si la inclinación es peligrosa, el borde del panel se pone rojo
- **Para qué sirve:** Llamar la atención visualmente

**B. Animación de Pulso:**
- Si hay un evento crítico, el panel "pulsa" (parpadea)
- **Para qué sirve:** Alerta visual inmediata

**C. Icono de Advertencia:**
- Icono ⚠️ aparece cuando hay advertencia
- **Para qué sirve:** Indicador visual claro

### **¿Dónde se Ve el Visor 3D?**

El Visor 3D aparece como un **overlay (superposición)** en el Visor Operativo:

- **Posición:** Arriba a la derecha de la pantalla
- **Tamaño:** Mediano (configurable)
- **Siempre visible:** Se mantiene visible mientras se reproduce la misión
- **Se actualiza:** Cambia según avanza la reproducción

### **¿Para qué sirve el Visor 3D?**

#### **Caso de Uso 1: Visualizar Inclinación en Curvas**

1. **Reproducir una misión** en el Visor Operativo
2. **Observar el Visor 3D** cuando el vehículo entra en una curva
3. **Ver la inclinación:**
   - El vehículo 3D se inclina hacia el lado de la curva
   - El color cambia según la gravedad (verde → amarillo → rojo)
   - Los valores numéricos muestran los grados exactos
4. **Interpretar:**
   - **Verde:** Curva tomada correctamente
   - **Amarillo:** Curva tomada con cierta inclinación (atención)
   - **Rojo:** Curva peligrosa (riesgo de vuelco)

#### **Caso de Uso 2: Entrenar en Estabilidad**

1. **Mostrar a un nuevo conductor** cómo se ve una curva peligrosa
2. **Reproducir una misión** con eventos críticos
3. **Pausar en el momento del evento**
4. **Señalar el Visor 3D:**
   - "Mira cómo se inclina el vehículo aquí"
   - "Esta inclinación es peligrosa, el color es rojo"
   - "Debería estar más verde, significa que la curva se tomó demasiado rápido"

#### **Caso de Uso 3: Análisis de Frenazos y Aceleraciones**

1. **Observar el Pitch (inclinación frontal)** durante frenazos
2. **Ver cómo se inclina:**
   - **Pitch negativo grande:** Frenazo muy brusco (el vehículo se inclina hacia adelante)
   - **Pitch positivo grande:** Aceleración muy brusca (el vehículo se inclina hacia atrás)
3. **Interpretar:**
   - Inclinaciones grandes = maniobras bruscas = menos seguro

#### **Caso de Uso 4: Comparación Visual**

1. **Usar el Comparador** para ver dos misiones lado a lado
2. **Cada una tiene su propio Visor 3D**
3. **Comparar visualmente:**
   - "Mira cómo en esta misión el vehículo se inclina más (más rojo)"
   - "En esta otra misión, la inclinación es menor (más verde)"
   - "Esto significa que la segunda misión fue más segura"

### **Limitación Actual**

**Nota importante:** Actualmente, el Visor 3D muestra el **punto medio** del timeline, no el punto actual de la reproducción. Esto significa que:

- Si reproduces la misión, el 3D no se actualiza en tiempo real
- Muestra una "foto" del punto medio de la misión
- **Mejora futura:** Se podría hacer que se actualice con el punto actual de reproducción

**Solución temporal:**
- Pausar la reproducción en el momento que quieres analizar
- El 3D mostrará ese momento (aunque actualmente muestra el punto medio)

---

## 🔄 FLUJOS DE TRABAJO PRÁCTICOS

### **Flujo 1: Entrenar a un Nuevo Conductor (Completo)**

1. **Registrar al Conductor:**
   - Ir a **Estudiantes**
   - Crear nuevo perfil
   - Asignar nivel "Novato"

2. **Mostrar Casos de Estudio:**
   - Ir a **Casos de Estudio**
   - Filtrar por "Buenas Prácticas"
   - Seleccionar un caso de ejemplo
   - Abrir en **Visor Operativo**

3. **Reproducir y Explicar:**
   - Reproducir la misión a velocidad x1
   - Explicar qué está pasando:
     - Señalar el mapa: "Aquí va por esta calle"
     - Señalar el HUD: "Mira la velocidad, está a 50 km/h"
     - Señalar el Visor 3D: "Mira cómo se inclina en esta curva"
     - Leer narrativas: "Aquí dice que tomó la curva correctamente"

4. **Mostrar Errores:**
   - Ir a **Casos de Estudio**
   - Filtrar por "Errores Comunes"
   - Seleccionar un caso con errores
   - Reproducir y explicar qué se hizo mal

5. **Primera Misión del Nuevo Conductor:**
   - Después de que conduzca, ir al **Visor Operativo**
   - Seleccionar su misión
   - Reproducir junto con él

6. **Evaluar:**
   - Hacer clic en "Evaluar Sesión"
   - Dar puntuación
   - Escribir comentarios
   - Seleccionar puntos fuertes y áreas de mejora
   - Guardar

7. **Seguimiento:**
   - Ir a **Evaluaciones**
   - Ver el historial del conductor
   - Ver si mejora con el tiempo

8. **Certificación:**
   - Cuando esté listo, ir a **Estudiantes**
   - Seleccionar el conductor
   - Generar certificado

### **Flujo 2: Analizar un Incidente Específico**

1. **Identificar el Incidente:**
   - Recibir reporte de un evento problemático
   - Saber vehículo y fecha

2. **Abrir en Visor Operativo:**
   - Seleccionar vehículo y fecha
   - Esperar a que cargue

3. **Localizar el Evento:**
   - Ver el timeline: buscar puntos rojos (eventos críticos)
   - Hacer clic en el evento o usar "Siguiente Evento"

4. **Analizar el Contexto:**
   - Ver el mapa: ¿dónde estaba?
   - Ver el HUD: ¿qué velocidad tenía?
   - Ver el Visor 3D: ¿qué inclinación tenía?
   - Leer la narrativa: ¿qué dice el sistema?

5. **Ver Antes y Después:**
   - Reproducir desde 30 segundos antes del evento
   - Ver qué pasó antes
   - Ver qué pasó después

6. **Guardar como Caso de Estudio:**
   - Si es importante, guardar como "Caso Crítico"
   - Agregar tags: "incidente", "curva-peligrosa", etc.
   - Agregar descripción de qué pasó

7. **Evaluar (si aplica):**
   - Si el conductor necesita feedback, crear evaluación
   - Explicar qué salió mal y cómo mejorarlo

### **Flujo 3: Comparar Dos Conductores**

1. **Seleccionar Dos Misiones:**
   - Misma ruta, diferentes conductores
   - O mismo conductor, diferentes momentos

2. **Abrir Comparador:**
   - Desde el **Visor Operativo**, hacer clic en "Comparar"
   - O ir directamente a la página de **Comparador**

3. **Seleccionar Sesión A y Sesión B:**
   - Elegir la primera misión
   - Elegir la segunda misión

4. **Reproducir Sincronizado:**
   - Ambas misiones se reproducen al mismo tiempo
   - Ver diferencias en:
     - Rutas (dos mapas lado a lado)
     - Velocidades (dos HUDs)
     - Inclinaciones (dos Visores 3D)
     - Eventos (dos timelines)

5. **Analizar Diferencias:**
   - "Este conductor tomó la curva más rápido (más rojo en el 3D)"
   - "Este otro frenó antes (velocidad más baja)"
   - "Este tuvo menos eventos (timeline más limpio)"

6. **Guardar Comparación:**
   - Si es útil, guardar como caso de estudio
   - Usar para formación

### **Flujo 4: Crear Material de Formación**

1. **Identificar Misiones Importantes:**
   - Buena ejecución → Guardar como "Buena Práctica"
   - Errores comunes → Guardar como "Error Común"
   - Situaciones peligrosas → Guardar como "Caso Crítico"

2. **Reproducir la Misión:**
   - Abrir en **Visor Operativo**
   - Reproducir completa

3. **Identificar Momentos Clave:**
   - Pausar en momentos importantes
   - Tomar nota de qué hace especial este momento

4. **Guardar como Caso de Estudio:**
   - Hacer clic en "Guardar como Caso de Estudio"
   - Completar:
     - **Título:** Descriptivo (ej: "Curva peligrosa en Avenida Central")
     - **Descripción:** Explicar qué es importante de este caso
     - **Tipo:** Buena Práctica / Error Común / Caso Crítico
     - **Tags:** Palabras clave para buscar

5. **Organizar la Biblioteca:**
   - Usar tags consistentes
   - Marcar casos importantes como favoritos
   - Agrupar por temas (curvas, velocidad, rotativo, etc.)

6. **Usar en Formación:**
   - Los nuevos conductores pueden buscar casos por tags
   - Los instructores pueden usar casos específicos según la necesidad

---

## ❓ PREGUNTAS FRECUENTES ESPECÍFICAS

### **¿Cuál es la diferencia entre Visor Operativo y Visor 3D?**

- **Visor Operativo:** Es la herramienta completa para reproducir misiones. Incluye mapa, timeline, HUD, narrativas, etc.
- **Visor 3D:** Es un componente que aparece dentro del Visor Operativo. Solo muestra la inclinación 3D del vehículo.

**En resumen:** El Visor 3D es una parte del Visor Operativo, no es algo separado.

### **¿Puedo usar el Visor Operativo sin ser instructor?**

Sí, cualquier bombero puede usar el Visor Operativo para:
- Ver sus propias misiones
- Analizar qué pasó
- Aprender de errores

Solo los **instructores (ADMIN)** pueden:
- Crear evaluaciones
- Guardar casos de estudio
- Gestionar estudiantes

### **¿Cómo sé si un caso de estudio es bueno para mí?**

- **Buenas Prácticas:** Útiles para ver ejemplos de cómo hacer las cosas bien
- **Errores Comunes:** Útiles para saber qué evitar
- **Casos Críticos:** Útiles para entender situaciones peligrosas

**Recomendación:** Empieza con "Buenas Prácticas" para ver ejemplos positivos, luego revisa "Errores Comunes" para saber qué no hacer.

### **¿Puedo ver mis propias evaluaciones?**

Sí, cualquier bombero puede ir a **Evaluaciones** y ver:
- Sus propias evaluaciones
- Puntuaciones recibidas
- Comentarios de instructores
- Progreso a lo largo del tiempo

### **¿El Visor 3D se actualiza en tiempo real?**

**Actualmente no.** Muestra el punto medio del timeline. Esto es una limitación técnica que se puede mejorar en el futuro.

**Para ver un momento específico:**
- Pausar la reproducción en ese momento
- El 3D mostrará ese momento (aunque actualmente muestra el punto medio)

### **¿Puedo comparar más de dos misiones?**

Actualmente el comparador solo permite comparar **dos misiones** a la vez. Para comparar más:

1. Comparar A vs B
2. Luego comparar B vs C
3. Etc.

O usar el historial de evaluaciones para ver tendencias a lo largo del tiempo.

### **¿Cómo se determina el nivel de un conductor (Novato/Intermedio/Avanzado/Experto)?**

El nivel se puede asignar manualmente por un instructor, o el sistema puede sugerirlo basado en:
- Número de misiones completadas
- Puntuación promedio
- Mejora consistente
- Evaluaciones aprobadas

**Recomendación:** Los instructores deben revisar y ajustar los niveles según su criterio.

---

## 📝 RESUMEN: ¿QUÉ HERRAMIENTA USAR PARA QUÉ?

| **Necesitas...** | **Ve a...** |
|-----------------|-------------|
| Reproducir una misión completa | **Visor Operativo** |
| Ver inclinación 3D del vehículo | **Visor 3D** (dentro del Visor Operativo) |
| Guardar una misión importante | **Casos de Estudio** (desde el Visor Operativo) |
| Ver misiones guardadas | **Casos de Estudio** |
| Evaluar a un conductor | **Evaluaciones** (desde el Visor Operativo) |
| Ver historial de evaluaciones | **Evaluaciones** |
| Registrar nuevo conductor | **Estudiantes** |
| Ver progreso de conductores | **Estudiantes** |
| Generar certificado | **Estudiantes** → Botón "Generar Certificado" |
| Comparar dos misiones | **Comparador** (desde el Visor Operativo) |

---

**¿Tienes más preguntas sobre el módulo de Formación?** Este documento se puede ampliar con más casos de uso específicos según las necesidades del cuerpo de bomberos.
