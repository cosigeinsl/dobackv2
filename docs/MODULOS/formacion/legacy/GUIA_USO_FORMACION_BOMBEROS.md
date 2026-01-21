# 🎓 GUÍA DE USO - MÓDULO DE FORMACIÓN PARA BOMBEROS

**Versión:** 1.0  
**Fecha:** 2026-01-14  
**Destinatarios:** Bomberos, Conductores de Vehículos de Emergencia e Instructores

---

## 📋 ÍNDICE

1. [Introducción](#introducción)
2. [Acceso al Módulo](#acceso-al-módulo)
3. [Páginas Principales](#páginas-principales)
   - [Visor Operativo](#1-visor-operativo)
   - [Casos de Estudio](#2-casos-de-estudio)
   - [Evaluaciones](#3-evaluaciones)
   - [Estudiantes](#4-estudiantes)
   - [Comparador Dual](#5-comparador-dual)
4. [Funcionalidades Detalladas](#funcionalidades-detalladas)
   - [Reproducir una Misión](#reproducir-una-misión)
   - [Guardar Casos de Estudio](#guardar-casos-de-estudio)
   - [Evaluar Sesiones](#evaluar-sesiones)
   - [Comparar Sesiones](#comparar-sesiones)
   - [Realizar Ejercicios](#realizar-ejercicios)
5. [Flujos de Trabajo Prácticos](#flujos-de-trabajo-prácticos)
6. [Preguntas Frecuentes](#preguntas-frecuentes)

---

## 🎯 INTRODUCCIÓN

El **Módulo de Formación** es una herramienta diseñada específicamente para mejorar las habilidades de conducción de vehículos de emergencia. Permite:

- ✅ **Reproducir misiones completas** paso a paso, como si fuera un video
- ✅ **Analizar eventos de estabilidad** y errores de conducción
- ✅ **Guardar casos de estudio** para formación futura
- ✅ **Evaluar el desempeño** de conductores
- ✅ **Comparar diferentes sesiones** lado a lado
- ✅ **Realizar ejercicios prácticos** sobre casos reales

---

## 🔐 ACCESO AL MÓDULO

### Cómo Acceder

1. Inicia sesión en DobackSoft con tus credenciales
2. En el menú principal, busca la sección **"📚 Formación"**
3. Haz clic para acceder al módulo

### Permisos

- **Bomberos/Conductores:** Pueden ver sus propias sesiones, realizar ejercicios y consultar casos de estudio
- **Instructores/ADMIN:** Acceso completo: pueden evaluar, crear casos, gestionar estudiantes y generar certificados

---

## 📄 PÁGINAS PRINCIPALES

### 1. VISOR OPERATIVO

**Ruta:** `/formacion/visor-operativo`

#### ¿Qué es?

El Visor Operativo es como un **"reproductor de video"** de una misión completa. Te permite ver exactamente qué pasó en cada momento de una jornada de trabajo.

#### ¿Qué información muestra?

**A. Barra de Filtros (Arriba)**
- **Selector de Vehículo:** Elige qué vehículo quieres revisar
- **Selector de Fecha:** Elige qué día quieres ver
- **Botones de Acción:**
  - 🔵 **"Guardar como Caso de Estudio"** - Guarda la sesión para formación
  - 🟣 **"Comparar Sesiones"** - Abre el comparador dual
  - ⭐ **"Evaluar Sesión"** - Crea una evaluación (solo instructores)

**B. Timeline (Línea de Tiempo)**

El timeline muestra toda la misión de principio a fin:

- **Barra de Progreso Principal:**
  - Muestra la duración total de la misión
  - Puedes hacer clic en cualquier punto para saltar a ese momento
  - Un cursor indica el momento actual que estás viendo

- **Segmentos de Colores:**
  - 🔵 **Clave 0:** Mantenimiento
  - 🟢 **Clave 1:** En parque
  - 🔴 **Clave 2:** En emergencia (rotativo encendido)
  - 🟡 **Clave 3:** En servicio normal
  - 🟠 **Clave 5:** En emergencia con prioridad

- **Eventos Marcados:**
  - 🔴 **Puntos rojos:** Eventos críticos (muy peligrosos)
  - 🟠 **Puntos naranjas:** Eventos graves
  - 🟡 **Puntos amarillos:** Eventos leves
  - Haz clic en un evento para ver detalles

**C. Mapa GPS**

- Muestra la ruta completa del vehículo
- Puntos de colores según la velocidad
- Marcadores de eventos de estabilidad
- Se actualiza en tiempo real mientras reproduces

**D. Controles de Reproducción**

- ▶️ **Play/Pause:** Reproduce o pausa la misión
- ⏩ **Velocidad:** Cambia la velocidad de reproducción (0.5x, 1x, 2x, 5x)
- ⏮️ **Anterior/Siguiente:** Salta al evento anterior o siguiente
- 🔄 **Reiniciar:** Vuelve al inicio

**E. Métricas en Tiempo Real**

- **Velocidad actual:** km/h
- **Aceleración:** m/s²
- **Estabilidad (SI):** Índice de estabilidad (0-100%)
- **Distancia recorrida:** km
- **Tiempo transcurrido:** minutos

**F. Visualización 3D (Arriba a la Derecha)**

- Muestra la inclinación del vehículo en tiempo real
- **Roll:** Inclinación lateral (izquierda/derecha)
- **Pitch:** Inclinación longitudinal (adelante/atrás)
- **Yaw:** Dirección del vehículo
- **Velocidad y aceleración** actuales

#### Cómo Usar el Visor

1. **Selecciona vehículo y fecha** en los filtros de arriba
2. **Espera a que cargue** la sesión (verás un indicador de carga)
3. **Haz clic en Play** para comenzar la reproducción
4. **Navega por el timeline** haciendo clic en cualquier punto
5. **Haz clic en eventos** para ver detalles
6. **Ajusta la velocidad** según necesites analizar más rápido o más lento

---

### 2. CASOS DE ESTUDIO

**Ruta:** `/formacion/casos-estudio`

#### ¿Qué es?

Una **biblioteca visual** de misiones guardadas que sirven como material de formación. Los casos pueden ser:

- ✅ **Buenas Prácticas:** Ejemplos de conducción excelente
- ⚠️ **Errores Comunes:** Errores típicos para aprender de ellos
- 🚨 **Casos Críticos:** Situaciones peligrosas para análisis profundo

#### ¿Qué información muestra?

**A. Estadísticas (Arriba)**
- Total de casos guardados
- Cantidad por tipo (Buenas prácticas, Errores, Críticos)

**B. Filtros**
- **Búsqueda:** Busca por título, descripción o tags
- **Filtro por tipo:** Muestra solo buenas prácticas, errores o críticos
- **Solo favoritos:** Muestra solo tus casos marcados como favoritos
- **Tags:** Filtra por etiquetas específicas
- **Ordenar:** Por fecha, título o puntuación

**C. Tarjetas de Casos**

Cada tarjeta muestra:
- **Título y descripción** del caso
- **Tipo** (con color distintivo)
- **Vehículo y fecha** de la misión
- **Puntuación** (si tiene)
- **Tags** (etiquetas temáticas)
- **Botón "Ver caso"** para abrirlo en el visor

#### Cómo Usar Casos de Estudio

**Para Ver un Caso:**
1. Navega a la página de Casos de Estudio
2. Usa los filtros para encontrar el caso que buscas
3. Haz clic en **"Ver caso"** en la tarjeta
4. Se abrirá el visor operativo con esa misión cargada

**Para Guardar un Caso (Solo Instructores):**
1. Ve al Visor Operativo
2. Carga la sesión que quieres guardar
3. Haz clic en **"Guardar como Caso de Estudio"**
4. Completa el formulario:
   - **Título:** Nombre descriptivo
   - **Tipo:** Buena práctica / Error común / Caso crítico
   - **Descripción:** Explica qué hace especial este caso
   - **Tags:** Etiquetas temáticas (ej: "curvas", "velocidad", "rotativo")
   - **Puntuación:** Opcional, para casos de buenas prácticas
5. Haz clic en **"Guardar"**

**Para Marcar Favoritos:**
- Haz clic en la ⭐ en la esquina superior izquierda de cualquier tarjeta
- Los favoritos aparecen con la estrella dorada

---

### 3. EVALUACIONES

**Ruta:** `/formacion/evaluaciones`

#### ¿Qué es?

Un **historial completo** de todas las evaluaciones realizadas a conductores. Muestra el progreso, puntuaciones y comentarios de los instructores.

#### ¿Qué información muestra?

**A. Tabla de Evaluaciones**

Cada fila muestra:
- **Conductor/Estudiante:** Nombre de la persona evaluada
- **Vehículo y Fecha:** Sesión evaluada
- **Puntuación:** 0-100 puntos
- **Estado:**
  - ✅ **Aprobado** (verde): 80+ puntos
  - ⚠️ **Mejorable** (amarillo): 60-79 puntos
  - ❌ **Suspendido** (rojo): <60 puntos
- **Rating:** Estrellas (1-5)
- **Instructor:** Quién realizó la evaluación
- **Acciones:**
  - 👁️ Ver sesión en el visor
  - 📥 Descargar informe PDF

**B. Estadísticas**

- Total de evaluaciones
- Promedio de puntuaciones
- Distribución por estado
- Tendencias de mejora

#### Cómo Usar Evaluaciones

**Para Ver una Evaluación:**
1. Navega a la página de Evaluaciones
2. Busca la evaluación en la tabla
3. Haz clic en el icono 👁️ para ver la sesión en el visor
4. O haz clic en 📥 para descargar el informe PDF

**Para Crear una Evaluación (Solo Instructores):**
1. Ve al Visor Operativo
2. Carga la sesión que quieres evaluar
3. Haz clic en **"Evaluar Sesión"**
4. Completa el formulario:
   - **Nombre del Conductor:** Quién condujo
   - **Puntuación:** 0-100 (usar el slider)
   - **Estado:** Se ajusta automáticamente según la puntuación
   - **Rating:** 1-5 estrellas
   - **Comentarios:** Obligatorio - describe el desempeño
   - **Puntos Fuertes:** Selecciona o escribe aspectos positivos
   - **Áreas de Mejora:** Selecciona o escribe aspectos a mejorar
5. Haz clic en **"Guardar Evaluación"**

---

### 4. ESTUDIANTES

**Ruta:** `/formacion/estudiantes`

#### ¿Qué es?

Gestión completa de estudiantes/conductores en formación. Permite ver su progreso, niveles, badges y generar certificados.

#### ¿Qué información muestra?

**A. Estadísticas (Arriba)**
- Total de estudiantes
- Activos, Graduados, Novatos, Avanzados

**B. Filtros**
- **Búsqueda:** Por nombre, email o DNI
- **Estado:** Activo, Inactivo, Graduado, Suspendido
- **Nivel:** Novato, Principiante, Intermedio, Avanzado, Experto, Master

**C. Tabla de Estudiantes**

Cada fila muestra:
- **Nombre y DNI**
- **Contacto:** Email y teléfono
- **Nivel:** Con icono y color
- **Estado:** Activo, Inactivo, etc.
- **Licencia:** Tipo y número
- **Acciones:**
  - 👁️ Ver detalle completo
  - 🏆 Generar certificado (solo ADMIN)
  - ✏️ Editar (solo ADMIN)
  - 🗑️ Eliminar (solo ADMIN)

#### Cómo Usar Estudiantes

**Para Ver Detalle de un Estudiante:**
1. Haz clic en el icono 👁️
2. Se abrirá un diálogo con:
   - **Progreso:**
     - Sesiones totales
     - Horas de conducción
     - Kilómetros recorridos
     - Puntuación media
     - Sesiones aprobadas/suspendidas
     - Puntos XP
   - **Logros (Badges):** Todos los badges ganados
   - **Información de contacto**

**Para Crear un Estudiante (Solo ADMIN):**
1. Haz clic en **"Nuevo Estudiante"**
2. Completa el formulario:
   - Nombre (obligatorio)
   - Email, teléfono, DNI
   - Tipo y número de licencia
   - Notas adicionales
3. Haz clic en **"Guardar"**

**Para Generar un Certificado (Solo ADMIN):**
1. Haz clic en el icono 🏆 junto al estudiante
2. Se generará un PDF con:
   - Nombre del estudiante
   - Progreso completo
   - Badges obtenidos
   - Fecha de emisión

---

### 5. COMPARADOR DUAL

**Ruta:** `/formacion/comparador`

#### ¿Qué es?

Una herramienta para **comparar dos sesiones lado a lado** simultáneamente. Perfecto para:
- Comparar el desempeño de dos conductores
- Ver la evolución de un mismo conductor
- Analizar diferencias entre turnos

#### ¿Qué información muestra?

**A. Selectores (Arriba)**
- **Sesión A (Principal):** Selector de vehículo y sesión (fondo azul)
- **Sesión B (Comparación):** Selector de vehículo y sesión (fondo verde)

**B. Mapa Compartido (Arriba)**

- Muestra **ambas rutas** superpuestas:
  - Ruta A en color azul
  - Ruta B en color verde
- Marcadores de eventos de ambas sesiones
- Se actualiza según el momento que estás viendo en cada timeline

**C. Columnas Laterales**

**Columna Izquierda - Sesión A:**
- HUD de estabilidad (arriba)
- Timeline completo con controles
- Métricas en tiempo real
- Eventos marcados

**Columna Derecha - Sesión B:**
- HUD de estabilidad (arriba)
- Timeline completo con controles
- Métricas en tiempo real
- Eventos marcados

#### Cómo Usar el Comparador

1. **Selecciona Sesión A:**
   - Elige vehículo y sesión en el selector azul
   - Espera a que cargue

2. **Selecciona Sesión B:**
   - Elige vehículo y sesión en el selector verde
   - Espera a que cargue

3. **Reproduce ambas sesiones:**
   - Cada timeline tiene sus propios controles
   - Puedes reproducir ambas a la vez o independientemente
   - El mapa se actualiza mostrando ambas posiciones

4. **Analiza las diferencias:**
   - Compara velocidades
   - Compara eventos de estabilidad
   - Compara rutas en el mapa
   - Observa diferencias en el manejo

---

## ⚙️ FUNCIONALIDADES DETALLADAS

### REPRODUCIR UNA MISIÓN

#### Paso a Paso

1. **Accede al Visor Operativo**
   - Menú → Formación → Visor Operativo

2. **Selecciona Filtros**
   - Elige un vehículo del selector
   - Elige una fecha del calendario
   - El sistema cargará automáticamente las sesiones de ese día

3. **Espera la Carga**
   - Verás un indicador de carga mientras se obtienen los datos
   - Una vez cargado, aparecerá el timeline y el mapa

4. **Inicia la Reproducción**
   - Haz clic en el botón ▶️ Play
   - La misión comenzará a reproducirse desde el inicio
   - El mapa se actualizará mostrando la posición del vehículo

5. **Navega por la Misión**
   - **Timeline:** Haz clic en cualquier punto para saltar
   - **Controles:** Usa Play/Pause, velocidad, anterior/siguiente
   - **Eventos:** Haz clic en los puntos de colores para ver detalles

6. **Analiza los Datos**
   - Observa las métricas en tiempo real
   - Revisa la visualización 3D de inclinación
   - Lee las narrativas IA (si están disponibles)

#### Consejos de Uso

- **Velocidad lenta (0.5x):** Para análisis detallado de eventos críticos
- **Velocidad normal (1x):** Para revisión general
- **Velocidad rápida (2x-5x):** Para ver la misión completa rápidamente
- **Saltar a eventos:** Usa los botones "Anterior/Siguiente evento" para ir directo a los momentos importantes

---

### GUARDAR CASOS DE ESTUDIO

#### Cuándo Guardar un Caso

- ✅ Cuando encuentras una **buena práctica** que quieres usar como ejemplo
- ✅ Cuando detectas un **error común** que otros deben evitar
- ✅ Cuando ocurre un **caso crítico** que requiere análisis profundo

#### Cómo Guardar

1. **Reproduce la misión** en el Visor Operativo
2. **Haz clic en "Guardar como Caso de Estudio"** (botón azul)
3. **Completa el formulario:**

   **Título (Obligatorio):**
   - Ejemplo: "Frenada brusca en curva cerrada"
   - Ejemplo: "Excelente uso del rotativo en emergencia"
   - Ejemplo: "Caso crítico: Inclinación peligrosa"

   **Tipo:**
   - **Buena Práctica:** Para ejemplos positivos
   - **Error Común:** Para errores típicos
   - **Caso Crítico:** Para situaciones peligrosas

   **Descripción:**
   - Explica qué hace especial este caso
   - Describe el contexto
   - Menciona aspectos clave a observar

   **Tags:**
   - Etiquetas temáticas separadas por comas
   - Ejemplos: "curvas", "velocidad", "rotativo", "frenadas", "emergencia"
   - Ayudan a encontrar el caso más tarde

   **Puntuación (Opcional):**
   - Solo para casos de buenas prácticas
   - 0-100 puntos según la calidad

4. **Haz clic en "Guardar"**
   - El caso quedará guardado en la biblioteca
   - Podrás acceder a él desde "Casos de Estudio"

---

### EVALUAR SESIONES

#### Cuándo Evaluar

- Después de una sesión de formación práctica
- Para documentar el progreso de un conductor
- Para proporcionar feedback estructurado

#### Cómo Evaluar

1. **Carga la sesión** en el Visor Operativo
2. **Reproduce y analiza** la misión completa
3. **Haz clic en "Evaluar Sesión"** (botón con estrella)
4. **Completa el formulario:**

   **Nombre del Conductor (Obligatorio):**
   - Escribe el nombre de la persona que condujo
   - Si es estudiante registrado, aparecerá en su historial

   **Puntuación (0-100):**
   - Usa el slider para ajustar
   - **80-100:** Aprobado (verde)
   - **60-79:** Mejorable (amarillo)
   - **0-59:** Suspendido (rojo)

   **Rating (1-5 estrellas):**
   - Valoración general con estrellas
   - 5 = Excelente, 1 = Muy deficiente

   **Comentarios (Obligatorio):**
   - Describe el desempeño observado
   - Menciona aspectos destacados
   - Indica áreas de mejora
   - Proporciona recomendaciones

   **Puntos Fuertes:**
   - Selecciona de la lista o escribe los tuyos
   - Ejemplos: "Control de velocidad", "Conducción suave", "Buen uso del rotativo"

   **Áreas de Mejora:**
   - Selecciona de la lista o escribe las tuyas
   - Ejemplos: "Exceso de velocidad", "Frenadas bruscas", "Anticipación"

5. **Haz clic en "Guardar Evaluación"**
   - La evaluación quedará registrada
   - Aparecerá en el historial de evaluaciones
   - Si el conductor es estudiante registrado, se actualizará su progreso

---

### COMPARAR SESIONES

#### Cuándo Comparar

- Para ver la evolución de un mismo conductor
- Para comparar dos conductores diferentes
- Para analizar diferencias entre turnos del mismo vehículo

#### Cómo Comparar

1. **Accede al Comparador Dual**
   - Desde el Visor Operativo: Botón "Comparar Sesiones"
   - O directamente: Menú → Formación → Comparador

2. **Selecciona Sesión A**
   - Elige vehículo y sesión en el selector azul
   - Espera a que cargue completamente

3. **Selecciona Sesión B**
   - Elige vehículo y sesión en el selector verde
   - Espera a que cargue completamente

4. **Analiza la Comparación**
   - **Mapa:** Observa las rutas superpuestas
   - **Timelines:** Reproduce ambas sesiones
   - **HUDs:** Compara la estabilidad en tiempo real
   - **Métricas:** Observa diferencias en velocidad, aceleración, etc.

5. **Sincroniza la Reproducción (Opcional)**
   - Puedes reproducir ambas a la vez
   - O reproducirlas independientemente
   - El mapa mostrará ambas posiciones simultáneamente

---

### REALIZAR EJERCICIOS

#### ¿Qué son los Ejercicios?

Ejercicios prácticos donde los estudiantes analizan casos de estudio y responden preguntas sobre ellos.

#### Cómo Realizar un Ejercicio

1. **Accede a un Caso de Estudio**
   - Ve a "Casos de Estudio"
   - Selecciona un caso que quieras analizar

2. **Abre el Ejercicio**
   - Si el caso tiene ejercicios disponibles, verás un botón "Hacer Ejercicio"
   - O desde el detalle del caso, haz clic en "Realizar Ejercicio"

3. **Analiza la Misión**
   - Se abrirá el visor operativo con la misión cargada
   - Reproduce la misión completa
   - Observa eventos, velocidad, estabilidad, etc.

4. **Completa el Ejercicio**
   - **Marca eventos críticos:** Selecciona los eventos que identificas como críticos
   - **Escribe fallos:** Describe los principales fallos que detectas
   - Puedes seleccionar de una lista o escribir los tuyos

5. **Envía el Ejercicio**
   - Haz clic en "Enviar Ejercicio"
   - Tu respuesta quedará guardada
   - El instructor podrá revisarla y darte feedback

---

## 🔄 FLUJOS DE TRABAJO PRÁCTICOS

### FLUJO 1: Revisar una Misión Después del Turno

**Objetivo:** Analizar tu propio desempeño después de una jornada

1. Accede al **Visor Operativo**
2. Selecciona tu vehículo y la fecha del turno
3. Reproduce la misión completa
4. Observa:
   - Eventos de estabilidad detectados
   - Velocidades alcanzadas
   - Uso del rotativo
   - Rutas tomadas
5. Si encuentras algo interesante, guárdalo como caso de estudio
6. Si tienes dudas, consulta con tu instructor

---

### FLUJO 2: Formación con Instructor

**Objetivo:** Sesión de formación práctica con feedback

1. **Instructor prepara:**
   - Selecciona una sesión para analizar
   - Opcionalmente, guarda casos de estudio relevantes

2. **Durante la sesión:**
   - Instructor y estudiante ven la misión juntos
   - Instructor explica eventos y situaciones
   - Estudiante hace preguntas

3. **Al finalizar:**
   - Instructor crea una evaluación
   - Completa puntuación, comentarios y áreas de mejora
   - Estudiante puede ver su progreso

---

### FLUJO 3: Comparar Dos Conductores

**Objetivo:** Ver diferencias entre dos estilos de conducción

1. Accede al **Comparador Dual**
2. Selecciona sesión A (primer conductor)
3. Selecciona sesión B (segundo conductor)
4. Reproduce ambas sesiones
5. Observa diferencias:
   - En el mapa: rutas diferentes
   - En velocidad: quién va más rápido/lento
   - En estabilidad: quién tiene más eventos
   - En el uso del rotativo
6. Analiza qué hace mejor cada uno

---

### FLUJO 4: Ejercicio Práctico para Estudiante

**Objetivo:** Que el estudiante analice un caso y demuestre comprensión

1. **Instructor:**
   - Guarda un caso de estudio (error común o caso crítico)
   - Asigna el ejercicio al estudiante

2. **Estudiante:**
   - Accede a "Casos de Estudio"
   - Encuentra el caso asignado
   - Hace clic en "Hacer Ejercicio"
   - Reproduce la misión completa
   - Marca eventos críticos que identifica
   - Escribe los fallos principales que detecta
   - Envía el ejercicio

3. **Instructor:**
   - Revisa la respuesta del estudiante
   - Compara con las respuestas correctas (si el caso las tiene)
   - Proporciona feedback
   - Actualiza el progreso del estudiante

---

### FLUJO 5: Crear Material de Formación

**Objetivo:** Construir una biblioteca de casos para formación continua

1. **Identifica casos interesantes:**
   - Buenas prácticas observadas
   - Errores comunes que se repiten
   - Casos críticos que requieren atención

2. **Guarda cada caso:**
   - Ve al Visor Operativo
   - Carga la sesión
   - Haz clic en "Guardar como Caso de Estudio"
   - Completa título, tipo, descripción y tags

3. **Organiza la biblioteca:**
   - Usa tags consistentes (ej: "curvas", "velocidad", "rotativo")
   - Marca casos importantes como favoritos
   - Actualiza descripciones con contexto

4. **Usa los casos:**
   - En sesiones de formación
   - Para ejercicios prácticos
   - Como material de referencia

---

## ❓ PREGUNTAS FRECUENTES

### ¿Puedo ver mis propias sesiones?

Sí, cualquier bombero puede ver sus propias sesiones en el Visor Operativo. Solo necesitas seleccionar tu vehículo y la fecha.

### ¿Puedo guardar casos de estudio?

Solo los instructores (rol ADMIN) pueden guardar casos de estudio. Si eres bombero y encuentras algo interesante, contacta con tu instructor.

### ¿Cómo sé si mi conducción fue buena o mala?

- Revisa los **eventos de estabilidad** en el timeline (puntos rojos/naranjas/amarillos)
- Observa la **velocidad promedio** y si hubo excesos
- Revisa si hay **evaluaciones** creadas por tu instructor
- Compara con otras sesiones tuyas para ver evolución

### ¿Qué significan los colores en el timeline?

- **Rojo:** Eventos críticos (muy peligrosos)
- **Naranja:** Eventos graves
- **Amarillo:** Eventos leves
- **Azul:** Mantenimiento (clave 0)
- **Verde:** En parque (clave 1)
- **Rojo:** En emergencia (clave 2)
- **Amarillo:** Servicio normal (clave 3)
- **Naranja:** Emergencia prioritaria (clave 5)

### ¿Puedo descargar informes de mis sesiones?

Sí, desde la página de Evaluaciones, hay un botón de descarga (📥) que genera un PDF con toda la información de la evaluación.

### ¿Cómo funcionan los niveles de estudiantes?

Los niveles van de **Novato** a **Master**:
- 🔰 **Novato:** Recién comenzando
- 🌱 **Principiante:** Primeras sesiones completadas
- 📊 **Intermedio:** Experiencia moderada
- ⭐ **Avanzado:** Buen desempeño constante
- 🏆 **Experto:** Desempeño excelente
- 👑 **Master:** Nivel máximo alcanzado

Los niveles se actualizan automáticamente según el progreso y las evaluaciones.

### ¿Qué son los badges?

Los **badges** son logros que se otorgan automáticamente o manualmente por:
- Completar cierto número de sesiones
- Obtener buenas puntuaciones
- Mejorar consistentemente
- Logros especiales

Puedes ver tus badges en tu perfil de estudiante.

### ¿Puedo comparar mi sesión de hoy con la de ayer?

Sí, usa el **Comparador Dual**:
1. Selecciona tu vehículo y la sesión de hoy (Sesión A)
2. Selecciona tu vehículo y la sesión de ayer (Sesión B)
3. Compara ambas lado a lado

### ¿Qué hago si no veo datos en el visor?

Verifica:
1. Que hayas seleccionado un vehículo y una fecha válidos
2. Que existan datos GPS para ese día
3. Que tengas conexión a internet
4. Si persiste, contacta con soporte técnico

### ¿Puedo ver sesiones de otros vehículos?

Depende de tus permisos:
- Si eres ADMIN o MANAGER, puedes ver todas las sesiones de tu organización
- Si eres bombero, normalmente solo puedes ver tus propias sesiones
- Consulta con tu administrador sobre los permisos específicos

---

## 📞 SOPORTE

Si tienes dudas o problemas:

1. **Consulta esta guía** primero
2. **Contacta con tu instructor** para dudas sobre formación
3. **Contacta con soporte técnico** para problemas técnicos

---

## 📝 NOTAS FINALES

- El módulo de formación está en constante mejora
- Tus comentarios y sugerencias son bienvenidos
- Usa el módulo regularmente para mejorar tus habilidades
- La práctica y el análisis son clave para la mejora continua

---

**¡Buena formación y conducción segura!** 🚒🔥
