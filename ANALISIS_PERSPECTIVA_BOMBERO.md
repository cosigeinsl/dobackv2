# 🔥 ANÁLISIS DEL SISTEMA DESDE LA PERSPECTIVA DE UN BOMBERO

**Fecha:** 2026-01-13  
**Propósito:** Explicar qué información ve un bombero en cada módulo y para qué sirve en su trabajo diario

---

## 📋 ÍNDICE

1. [Panel de Control (Dashboard)](#panel-de-control)
2. [Módulo de Estabilidad](#módulo-de-estabilidad)
3. [Módulo de Telemetría](#módulo-de-telemetría)
4. [Módulo de Formación](#módulo-de-formación)
5. [Módulo de Operaciones](#módulo-de-operaciones)
6. [Flujos de Trabajo Prácticos](#flujos-de-trabajo-prácticos)
7. [Preguntas Frecuentes](#preguntas-frecuentes)

---

## 🏠 PANEL DE CONTROL (DASHBOARD)

### **¿Qué información ve un bombero aquí?**

El Panel de Control es la **pantalla principal** donde se ven los **indicadores clave (KPIs)** de toda la flota de bomberos.

#### **KPIs Principales (Tarjetas grandes con números):**

1. **⏱️ Horas de Conducción**
   - **Qué es:** Tiempo total que los bomberos han estado conduciendo
   - **Para qué sirve:** Saber cuánto tiempo operativo tiene la flota
   - **Ejemplo:** "125.5 horas" significa que en total se han conducido 125 horas y media

2. **🛣️ Kilómetros Recorridos**
   - **Qué es:** Distancia total que han recorrido todos los vehículos
   - **Para qué sirve:** Planificar mantenimientos, calcular costes de combustible
   - **Ejemplo:** "2,450 km" significa que la flota ha recorrido 2,450 kilómetros

3. **📊 Velocidad Promedio**
   - **Qué es:** Velocidad media a la que se ha conducido
   - **Para qué sirve:** Evaluar si se conduce de forma segura y eficiente
   - **Ejemplo:** "45.2 km/h" es la velocidad promedio

4. **🚨 Tiempo con Rotativo**
   - **Qué es:** Porcentaje del tiempo que se ha usado el rotativo (sirena/luces)
   - **Para qué sirve:** Saber cuánto tiempo se ha estado en emergencias
   - **Ejemplo:** "68%" significa que el 68% del tiempo se ha usado el rotativo
   - **⚠️ Importante:** Si es menos del 60%, puede indicar que no se usa el rotativo cuando debería

5. **⚠️ Incidencias Detectadas**
   - **Qué es:** Número de eventos de inestabilidad (curvas peligrosas, frenazos bruscos, etc.)
   - **Para qué sirve:** Identificar conductas de riesgo que necesitan corrección
   - **Desglose:**
     - **Críticas:** Situaciones muy peligrosas (riesgo de vuelco)
     - **Moderadas:** Situaciones de riesgo medio
     - **Leves:** Situaciones que requieren atención pero no son críticas
   - **Ejemplo:** "23 incidencias (5 críticas, 10 moderadas, 8 leves)"

6. **⏰ Tiempo Fuera de Parque**
   - **Qué es:** Tiempo total que los vehículos han estado operativos (fuera del parque)
   - **Para qué sirve:** Planificar turnos y disponibilidad de vehículos

#### **Pestañas del Dashboard:**

1. **Panel (KPIs)**
   - Muestra las tarjetas con los números principales
   - Gráficas de tendencias (cómo han evolucionado los KPIs)
   - Distribución de incidencias por severidad

2. **Estados & Tiempos** (Solo ADMIN)
   - **Qué es:** Desglose detallado de en qué estados ha estado cada vehículo
   - **Estados importantes:**
     - **Clave 2:** Vehículo en emergencia (rotativo encendido)
     - **Clave 5:** Vehículo en emergencia con prioridad
     - **Clave 3:** Vehículo en servicio normal
     - **Parque:** Vehículo en el parque (sin servicio)
   - **Para qué sirve:** Saber exactamente cuánto tiempo se ha estado en emergencias vs servicio normal
   - **Ejemplo:** Ver que un vehículo estuvo 4 horas en emergencia y 2 horas en servicio normal

3. **Puntos Negros**
   - **Qué es:** Zonas de la ciudad donde se concentran más incidencias de estabilidad
   - **Para qué sirve:** Identificar calles o intersecciones peligrosas que requieren atención
   - **Información mostrada:**
     - Mapa con puntos marcados (más rojos = más peligrosos)
     - Lista de zonas ordenadas por número de eventos
     - Detalle de cada zona: coordenadas, número de eventos, severidad
   - **Ejemplo:** "Intersección Calle Mayor con Avenida Central: 15 eventos (3 críticos)"

4. **Velocidad**
   - **Qué es:** Análisis de velocidades alcanzadas durante las misiones
   - **Para qué sirve:** Verificar que se respetan límites de velocidad y detectar excesos
   - **Información mostrada:**
     - Gráficas de velocidad por vehículo
     - Excesos de velocidad detectados
     - Velocidades máximas alcanzadas

5. **Sesiones**
   - **Qué es:** Lista de todas las sesiones (misiones/salidas) registradas
   - **Para qué sirve:** Acceder a una misión específica para revisarla en detalle
   - **Información mostrada:**
     - Fecha y hora de inicio/fin
     - Vehículo utilizado
     - Duración
     - Número de eventos detectados
     - Botón para abrir el visor operativo

6. **Visor Operativo**
   - **Qué es:** Herramienta para reproducir una misión completa como si fuera una película
   - **Para qué sirve:** Revisar exactamente qué pasó durante una misión, ver el recorrido en el mapa, los eventos en tiempo real
   - **Más detalles en el módulo de Formación**

---

## 📊 MÓDULO DE ESTABILIDAD

### **¿Qué es la Estabilidad?**

La estabilidad mide cómo de **seguro** es el manejo del vehículo. Detecta situaciones peligrosas como:
- Curvas tomadas demasiado rápido
- Frenazos bruscos
- Aceleraciones peligrosas
- Inclinaciones del vehículo que pueden llevar a vuelco

### **¿Qué información ve un bombero aquí?**

#### **1. Métricas Principales (Tarjetas):**

- **Índice de Estabilidad (SI)**
  - **Qué es:** Un número que indica qué tan estable fue la conducción (0 = muy inestable, 1 = muy estable)
  - **Promedio:** SI promedio de toda la sesión
  - **Máximo:** El peor momento de estabilidad
  - **Mínimo:** El mejor momento
  - **Para qué sirve:** Evaluar rápidamente si una misión fue segura o peligrosa

- **Eventos Críticos/Advertencias**
  - **Qué es:** Número de situaciones peligrosas detectadas
  - **Para qué sirve:** Saber cuántas veces se puso en riesgo la seguridad

- **Velocidad**
  - Promedio y máxima alcanzada

- **Distancia Total**
  - Kilómetros recorridos en la sesión

#### **2. Gráficas Interactivas:**

- **Gráfica de Estabilidad en el Tiempo**
  - Muestra cómo cambió el SI durante toda la misión
  - Permite ver en qué momentos fue más peligrosa la conducción
  - **Para qué sirve:** Identificar momentos específicos problemáticos

- **Gráficas de Aceleraciones**
  - **Aceleración Longitudinal (ax):** Frenazos y aceleraciones
  - **Aceleración Lateral (ay):** Curvas (valores altos = curvas bruscas)
  - **Aceleración Vertical (az):** Saltos, baches

- **Gráficas de Inclinación**
  - **Roll:** Inclinación lateral (curvas)
  - **Pitch:** Inclinación frontal (frenazos/aceleraciones)
  - **Yaw:** Giro del vehículo

#### **3. Mapa GPS con Eventos:**

- **Qué es:** Mapa que muestra el recorrido completo de la misión
- **Información mostrada:**
  - Ruta completa (línea azul)
  - Puntos donde ocurrieron eventos de estabilidad
  - **Colores según severidad:**
    - 🔴 **Rojo:** Eventos críticos (muy peligrosos)
    - 🟠 **Naranja:** Eventos moderados
    - 🟡 **Amarillo:** Eventos leves
- **Para qué sirve:** Ver exactamente dónde ocurrieron los problemas

#### **4. Narrativas de Eventos:**

- **Qué es:** Descripciones en lenguaje natural de cada evento
- **Ejemplos:**
  - "Curva cerrada a la derecha a 65 km/h con aceleración lateral de 2.3 m/s². Inclinación de 8.5° detectada. SI crítico de 0.15."
  - "Frenazo brusco detectado a 80 km/h con aceleración longitudinal de -4.2 m/s²."
- **Para qué sirve:** Entender qué pasó sin necesidad de interpretar números

#### **5. Comparador de Sesiones:**

- **Qué es:** Herramienta para comparar dos misiones lado a lado
- **Para qué sirve:**
  - Comparar el desempeño de dos conductores diferentes
  - Comparar la misma ruta en diferentes momentos
  - Ver mejoras o empeoramientos
- **Información mostrada:**
  - Dos mapas sincronizados
  - Dos gráficas de estabilidad
  - Comparación de métricas (velocidad, eventos, etc.)

---

## 📡 MÓDULO DE TELEMETRÍA

### **¿Qué es la Telemetría?**

La telemetría son los **datos del vehículo** capturados por sensores:
- Velocidad
- RPM (revoluciones del motor)
- Temperatura del motor
- Combustible
- Datos GPS (posición)

### **¿Qué información ve un bombero aquí?**

#### **1. Datos CAN (Datos del Vehículo):**

- **Velocidad en Tiempo Real**
  - Gráfica que muestra la velocidad durante toda la misión
  - **Para qué sirve:** Verificar que se respetaron límites de velocidad

- **RPM (Revoluciones del Motor)**
  - **Qué es:** Qué tan rápido gira el motor
  - **Para qué sirve:** Detectar si se forzó el motor, evaluar eficiencia

- **Temperatura del Motor**
  - **Qué es:** Temperatura a la que funcionó el motor
  - **Para qué sirve:** Detectar sobrecalentamientos que pueden causar averías

- **Combustible**
  - Consumo y nivel de combustible
  - **Para qué sirve:** Planificar repostajes, evaluar eficiencia

#### **2. Mapa GPS:**

- **Qué es:** Mapa que muestra el recorrido completo
- **Características:**
  - Puntos GPS coloreados según velocidad
  - Eventos marcados en el mapa
  - Violaciones de geofences (si el vehículo entró en zonas prohibidas)
- **Para qué sirve:** Ver exactamente por dónde se fue y a qué velocidad

#### **3. Alarmas Configurables:**

- **Qué es:** Alertas automáticas cuando algo supera un umbral
- **Ejemplos:**
  - Alarma si la velocidad supera 100 km/h
  - Alarma si la temperatura supera 90°C
  - Alarma si el RPM supera 4000
- **Para qué sirve:** Detectar problemas automáticamente sin revisar todo manualmente

#### **4. Comparador CAN/GPS:**

- **Qué es:** Comparar datos de telemetría entre dos sesiones
- **Para qué sirve:** Comparar el comportamiento del vehículo en diferentes misiones

---

## 🎓 MÓDULO DE FORMACIÓN

### **¿Para qué sirve este módulo?**

Este módulo está diseñado específicamente para **entrenar y evaluar** a los bomberos conductores. Permite:
- Revisar misiones pasadas para aprender
- Evaluar el desempeño de los conductores
- Comparar diferentes conductores
- Generar certificados de formación

### **¿Qué información ve un bombero aquí?**

#### **1. Visor Operativo:**

- **Qué es:** Herramienta para "reproducir" una misión completa como una película
- **Características:**
  - **Timeline (Línea de tiempo):** Barra que muestra toda la duración de la misión
  - **Controles de reproducción:** Play, pausa, velocidad (x1, x2, x5, etc.)
  - **Mapa en tiempo real:** Muestra la posición del vehículo según avanza la reproducción
  - **HUD (Heads-Up Display):** Panel que muestra métricas en tiempo real:
    - Velocidad actual
    - Aceleración
    - Índice de Estabilidad
    - Próximos eventos
  - **Visualización 3D:** Muestra la inclinación del vehículo en 3D
    - **Roll:** Inclinación lateral (en curvas)
    - **Pitch:** Inclinación frontal (en frenazos/aceleraciones)
    - **Yaw:** Giro del vehículo
  - **Narrativas IA:** Descripciones automáticas de lo que está pasando
- **Para qué sirve:**
  - **Para instructores:** Revisar el desempeño de un conductor y dar feedback
  - **Para conductores:** Ver sus propios errores y aprender de ellos
  - **Para análisis:** Entender exactamente qué pasó en un momento específico

#### **2. Comparador:**

- **Qué es:** Herramienta para comparar DOS misiones lado a lado
- **Características:**
  - Dos visores completos sincronizados
  - Reproducción sincronizada (ambos avanzan al mismo tiempo)
  - Comparación visual de rutas, velocidades, eventos
- **Para qué sirve:**
  - Comparar dos conductores diferentes en la misma ruta
  - Comparar el mismo conductor en diferentes momentos (ver mejoras)
  - Comparar diferentes rutas para la misma emergencia

#### **3. Casos de Estudio:**

- **Qué es:** Misiones guardadas como "ejemplos" para estudiar
- **Para qué sirve:**
  - Guardar misiones ejemplares para mostrar a nuevos conductores
  - Guardar misiones problemáticas para analizar qué salió mal
  - Crear material de formación

#### **4. Evaluaciones:**

- **Qué es:** Sistema para evaluar el desempeño de un conductor en una misión
- **Información mostrada:**
  - Puntuación numérica
  - Comentarios del instructor
  - Eventos detectados
  - Recomendaciones de mejora
- **Para qué sirve:**
  - Dar feedback estructurado a los conductores
  - Llevar un registro del progreso
  - Identificar áreas de mejora

#### **5. Estudiantes/Conductores:**

- **Qué es:** Lista de todos los bomberos conductores registrados
- **Información mostrada:**
  - Nombre, nivel (novato, intermedio, avanzado, experto)
  - Progreso (número de misiones, horas de conducción)
  - Badges/Logros
  - Historial de evaluaciones
- **Para qué sirve:**
  - Gestionar quién puede conducir
  - Ver el progreso de cada conductor
  - Generar certificados de formación

#### **6. Certificados:**

- **Qué es:** Documentos PDF que certifican la formación de un conductor
- **Para qué sirve:**
  - Documentar la formación recibida
  - Cumplir con requisitos legales
  - Mostrar competencias adquiridas

---

## 🛠️ MÓDULO DE OPERACIONES

### **¿Para qué sirve este módulo?**

Este módulo unifica la gestión de:
- **Eventos:** Situaciones que ocurrieron durante las misiones
- **Alertas:** Notificaciones automáticas de problemas
- **Mantenimiento:** Tareas de mantenimiento de vehículos

### **¿Qué información ve un bombero aquí?**

#### **1. Eventos:**

- **Qué es:** Lista de todos los eventos registrados durante las misiones
- **Tipos de eventos:**
  - Eventos de estabilidad (curvas peligrosas, frenazos)
  - Eventos de velocidad (excesos)
  - Eventos de geofences (entrada en zonas prohibidas)
  - Eventos de telemetría (temperatura alta, etc.)
- **Información mostrada:**
  - Fecha y hora
  - Vehículo
  - Tipo de evento
  - Severidad
  - Ubicación (GPS)
  - Detalles técnicos
- **Para qué sirve:**
  - Revisar todos los eventos de un período
  - Filtrar por tipo, severidad, vehículo
  - Exportar reportes

#### **2. Alertas:**

- **Qué es:** Sistema de notificaciones automáticas
- **Tipos de alertas:**
  - Alertas de estabilidad (muchos eventos críticos)
  - Alertas de velocidad (excesos frecuentes)
  - Alertas de mantenimiento (vehículo necesita revisión)
  - Alertas de geofences (violaciones)
- **Características:**
  - Configurables (puedes definir umbrales)
  - Notificaciones por email/push
  - Severidad (crítica, alta, media, baja)
- **Para qué sirve:**
  - Ser notificado automáticamente de problemas
  - No tener que revisar todo manualmente
  - Actuar rápidamente ante situaciones críticas

#### **3. Mantenimiento:**

- **Qué es:** Gestión de tareas de mantenimiento de vehículos
- **Tipos de mantenimiento:**
  - **Preventivo:** Mantenimientos programados (cada X km o X tiempo)
  - **Correctivo:** Reparaciones necesarias
  - **Predictivo:** Mantenimientos sugeridos por el sistema (basado en datos)
- **Información mostrada:**
  - Calendario de mantenimientos
  - Historial de mantenimientos realizados
  - Tareas pendientes
  - Costes
- **Para qué sirve:**
  - Planificar mantenimientos
  - Evitar averías
  - Llevar un registro de costes

#### **4. Estado de Ingesta:**

- **Qué es:** Estado de la subida de datos al sistema
- **Información mostrada:**
  - Archivos subidos
  - Archivos procesados
  - Errores en la subida
  - Estado del procesamiento
- **Para qué sirve:**
  - Verificar que los datos se están subiendo correctamente
  - Detectar problemas en la ingesta de datos

---

## 🔄 FLUJOS DE TRABAJO PRÁCTICOS

### **Flujo 1: Revisar una Misión Después de una Emergencia**

1. **Ir al Panel de Control**
   - Ver los KPIs generales
   - Ver si hay incidencias detectadas

2. **Ir a "Sesiones" en el Dashboard**
   - Buscar la misión por fecha/vehículo
   - Ver resumen: duración, eventos, distancia

3. **Abrir el Visor Operativo (módulo Formación)**
   - Seleccionar la misión
   - Reproducir la misión completa
   - Ver el mapa, la velocidad, los eventos en tiempo real
   - Pausar en momentos problemáticos para analizar

4. **Revisar Eventos Específicos**
   - Ir al módulo de Estabilidad
   - Ver la gráfica de estabilidad
   - Ver el mapa con eventos marcados
   - Leer las narrativas de cada evento

5. **Exportar Reporte (si es necesario)**
   - Generar PDF con toda la información
   - Incluir gráficas, mapa, métricas, análisis IA

### **Flujo 2: Entrenar a un Nuevo Conductor**

1. **Ir al módulo de Formación → Estudiantes**
   - Crear/ver el perfil del nuevo conductor
   - Asignar nivel (novato)

2. **Seleccionar una Misión de Ejemplo**
   - Ir al Visor Operativo
   - Seleccionar una misión bien ejecutada (caso de estudio)

3. **Reproducir la Misión con el Conductor**
   - Explicar qué está pasando en cada momento
   - Señalar buenas prácticas
   - Explicar los eventos que aparecen

4. **Comparar con una Misión Problemática**
   - Usar el Comparador
   - Mostrar lado a lado una buena vs una mala ejecución
   - Explicar las diferencias

5. **Evaluar una Misión del Nuevo Conductor**
   - Después de que conduzca, ir a Evaluaciones
   - Reproducir su misión
   - Dar puntuación y comentarios
   - Guardar la evaluación

6. **Generar Certificado (cuando esté listo)**
   - Ir a Estudiantes
   - Generar certificado PDF
   - Descargar e imprimir

### **Flujo 3: Identificar Zonas Peligrosas**

1. **Ir al Dashboard → Puntos Negros**
   - Ver el mapa con zonas marcadas
   - Ver la lista ordenada por número de eventos

2. **Seleccionar una Zona**
   - Ver detalles: coordenadas, número de eventos, severidad
   - Ver lista de eventos en esa zona

3. **Revisar Eventos Específicos**
   - Abrir cada evento para ver detalles
   - Ver narrativas: "Curva cerrada a la derecha a 65 km/h..."

4. **Analizar Patrones**
   - Ver si todos los eventos son del mismo tipo (curvas, frenazos, etc.)
   - Ver si son del mismo vehículo o diferentes
   - Ver si son a la misma hora del día

5. **Tomar Acciones**
   - Si es un problema de infraestructura: reportar a tráfico
   - Si es un problema de conducción: dar formación adicional
   - Si es un problema de ruta: sugerir rutas alternativas

### **Flujo 4: Revisar el Desempeño de un Conductor**

1. **Ir al módulo de Formación → Estudiantes**
   - Buscar el conductor
   - Ver su progreso: número de misiones, horas, nivel

2. **Ver Historial de Evaluaciones**
   - Ver todas las evaluaciones recibidas
   - Ver tendencia: ¿mejora o empeora?

3. **Comparar Misiones**
   - Usar el Comparador
   - Comparar una misión reciente con una antigua
   - Ver si hay mejoras

4. **Revisar Eventos del Conductor**
   - Ir al módulo de Estabilidad
   - Filtrar por vehículo/conductor
   - Ver si hay patrones (siempre tiene problemas en curvas, etc.)

5. **Dar Feedback**
   - Ir a Evaluaciones
   - Crear nueva evaluación
   - Dar recomendaciones específicas

### **Flujo 5: Detectar Problemas con un Vehículo**

1. **Ir al módulo de Telemetría**
   - Seleccionar el vehículo
   - Ver datos CAN: temperatura, RPM, velocidad

2. **Revisar Alarmas**
   - Ir a Operaciones → Alertas
   - Ver si hay alertas relacionadas con ese vehículo

3. **Revisar Mantenimiento**
   - Ir a Operaciones → Mantenimiento
   - Ver si hay tareas pendientes para ese vehículo
   - Ver historial de mantenimientos

4. **Analizar Datos**
   - Ver si la temperatura es consistentemente alta
   - Ver si el RPM es anormal
   - Ver si hay patrones que indiquen un problema

5. **Programar Mantenimiento**
   - Crear tarea de mantenimiento
   - Asignar fecha
   - Registrar el problema detectado

---

## ❓ PREGUNTAS FRECUENTES

### **¿Cuál es la diferencia entre Estabilidad y Telemetría?**

- **Estabilidad:** Se enfoca en la **seguridad de la conducción**. Detecta situaciones peligrosas (curvas bruscas, frenazos, riesgo de vuelco).
- **Telemetría:** Se enfoca en los **datos del vehículo** (velocidad, RPM, temperatura, combustible). Es más técnica.

**En la práctica:**
- Usa **Estabilidad** para evaluar si un conductor maneja de forma segura
- Usa **Telemetría** para verificar el estado del vehículo y detectar problemas mecánicos

### **¿Qué es el Índice de Estabilidad (SI)?**

El SI es un número entre 0 y 1 que indica qué tan estable es la conducción:
- **SI cercano a 1:** Conducción muy estable y segura
- **SI cercano a 0:** Conducción muy inestable y peligrosa (riesgo de vuelco)

**Interpretación práctica:**
- **SI > 0.7:** Excelente
- **SI 0.5 - 0.7:** Bueno
- **SI 0.3 - 0.5:** Mejorable
- **SI < 0.3:** Peligroso

### **¿Qué son los "Puntos Negros"?**

Son **zonas de la ciudad** donde se concentran muchos eventos de estabilidad. Indican lugares peligrosos que requieren atención.

**Ejemplos:**
- Una intersección donde muchos vehículos tienen problemas
- Una curva donde frecuentemente se detectan eventos críticos
- Una calle con muchos baches que causan inestabilidad

### **¿Para qué sirve el Comparador?**

El Comparador permite ver **dos misiones lado a lado** para:
- Comparar dos conductores diferentes
- Ver mejoras de un mismo conductor
- Comparar diferentes rutas para la misma emergencia
- Identificar qué hace diferente un buen conductor vs uno malo

### **¿Qué son las Narrativas IA?**

Son **descripciones automáticas** de los eventos en lenguaje natural, sin tecnicismos.

**Ejemplo:**
En vez de ver: "ax: -4.2, ay: 2.3, roll: 8.5, SI: 0.15"

Ves: "Curva cerrada a la derecha a 65 km/h con aceleración lateral de 2.3 m/s². Inclinación de 8.5° detectada. SI crítico de 0.15."

### **¿Cuándo debo usar el Visor Operativo vs solo ver las gráficas?**

- **Usa el Visor Operativo cuando:**
  - Quieres ver exactamente qué pasó en un momento específico
  - Estás entrenando a un conductor (puedes pausar y explicar)
  - Necesitas entender el contexto completo (dónde estaba, qué velocidad, qué pasó)

- **Usa solo las gráficas cuando:**
  - Quieres una vista rápida de la misión
  - Estás buscando patrones generales
  - No necesitas el detalle momento a momento

### **¿Qué información se exporta en los PDFs?**

Los PDFs incluyen:
- KPIs principales (horas, km, incidencias, etc.)
- Gráficas de estabilidad y telemetría
- Mapa con ruta y eventos marcados
- Narrativas de eventos
- Análisis IA (patrones detectados, recomendaciones)
- Tablas de datos detallados

**Útil para:**
- Reportes a superiores
- Documentación de incidentes
- Material de formación
- Análisis posteriores

### **¿Cómo sé si un conductor está mejorando?**

1. Ve a **Formación → Estudiantes**
2. Selecciona el conductor
3. Revisa:
   - **Nivel:** ¿Ha subido de nivel? (novato → intermedio → avanzado)
   - **Evaluaciones:** ¿Las puntuaciones van subiendo?
   - **Eventos:** ¿Disminuye el número de eventos por misión?
   - **SI promedio:** ¿Aumenta el Índice de Estabilidad promedio?

4. Usa el **Comparador** para ver una misión antigua vs una reciente

### **¿Qué hago si detecto muchos eventos críticos en una zona?**

1. **Investiga:**
   - Ve a **Puntos Negros**
   - Revisa los eventos de esa zona
   - Identifica el patrón (¿son todos curvas? ¿frenazos? ¿del mismo vehículo?)

2. **Toma acciones según el caso:**
   - **Si es problema de infraestructura:** Reporta a tráfico/ayuntamiento
   - **Si es problema de conducción:** Da formación adicional a los conductores
   - **Si es problema de ruta:** Sugiere rutas alternativas
   - **Si es problema del vehículo:** Revisa el vehículo en mantenimiento

---

## 📝 RESUMEN: ¿QUÉ MÓDULO USAR PARA QUÉ?

| **Necesitas...** | **Ve a...** |
|-----------------|-------------|
| Ver resumen general de la flota | **Panel de Control** |
| Evaluar si un conductor maneja de forma segura | **Estabilidad** |
| Verificar el estado de un vehículo | **Telemetría** |
| Entrenar o evaluar conductores | **Formación** |
| Revisar eventos y alertas | **Operaciones** |
| Identificar zonas peligrosas | **Panel de Control → Puntos Negros** |
| Reproducir una misión completa | **Formación → Visor Operativo** |
| Comparar dos misiones | **Formación → Comparador** |
| Ver datos técnicos del vehículo | **Telemetría → Datos CAN** |
| Gestionar mantenimientos | **Operaciones → Mantenimiento** |
| Generar reportes | Cualquier módulo → Botón "Exportar PDF" |

---

**¿Tienes más preguntas?** Este documento se puede ampliar con más casos de uso específicos según las necesidades del cuerpo de bomberos.
