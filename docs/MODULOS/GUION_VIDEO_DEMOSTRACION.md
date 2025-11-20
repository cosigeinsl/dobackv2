# 🎬 Guion de Video - Demostración DobackSoft para Jefes de Bomberos

Guion completo y corregido para grabar el video de demostración del sistema DobackSoft.

---

## 🎯 INTRODUCCIÓN

Hola. En este video voy a mostrarles DobackSoft, el sistema de análisis y gestión de flotas de vehículos de emergencia.

En pocos minutos recorreremos las cinco pantallas principales que utilizan los jefes de bomberos para entender el estado de la flota, los riesgos en la conducción, la velocidad y los recorridos diarios.

**[Pausa 2 segundos]**

---

## 🔐 PANTALLA 1: LOGIN

Comenzamos con la pantalla de inicio de sesión.

Aquí vemos dos zonas: a la izquierda, una presentación del sistema y sus beneficios; y a la derecha, el formulario de acceso, donde el usuario introduce su correo, su contraseña y puede elegir recordar la sesión.

El formulario es simple e intuitivo. El campo de correo electrónico acepta cualquier dirección válida, y el campo de contraseña oculta los caracteres por seguridad.

Al hacer clic en el botón azul "Iniciar Sesión", el sistema valida los datos y, si son correctos, nos lleva directamente al panel principal.

Si las credenciales son incorrectas, aparece un mensaje de error indicando que debemos verificar el email y la contraseña.

Una vez validado correctamente, accedemos a la pantalla de KPIs ejecutivos, la más importante del sistema.

---

## 📊 PANTALLA 2: KPIs EJECUTIVOS - INTRODUCCIÓN

Esta es la pantalla de KPIs ejecutivos, la más importante del sistema.

Aquí se concentran las métricas principales de la operación diaria, permitiendo ver de un vistazo el estado general de la flota.

La pantalla se actualiza automáticamente cada vez que cambiamos los filtros, mostrando información en tiempo real.

Esta pantalla tiene varias pestañas en la parte superior, pero nos enfocaremos en las cinco principales: Estados & Tiempos, que es la que está por defecto, Puntos Negros, Velocidad, Claves Operacionales, y Sesiones y Recorridos.

---

## 📊 PANTALLA 2: KPIs EJECUTIVOS - FILTROS GLOBALES Y PRESETS

En la parte superior encontramos los filtros globales y botones de acceso rápido.

Primero tenemos los filtros principales: parque, vehículo y rango de fechas. Estos filtros afectan a todas las pantallas del sistema, asegurando que la información siempre esté sincronizada.

Si seleccionamos un vehículo específico aquí, automáticamente el resto de pantallas mostrarán la información solo de ese vehículo.

Del mismo modo, al cambiar el rango de fechas, todas las métricas se actualizan para mostrar solo los datos de ese período.

Además de los filtros manuales, tenemos botones de acceso rápido para períodos comunes: HOY, que establece el rango de fechas para solo el día actual; ESTA SEMANA, que establece el rango desde hace una semana hasta hoy; ESTE MES, que establece el rango desde hace un mes hasta hoy; y TODO, que elimina los filtros de fecha para ver todos los datos disponibles.

También tenemos un desplegable de Presets, que nos permite guardar y aplicar configuraciones de filtros personalizadas.

Podemos guardar cualquier combinación de filtros que usemos frecuentemente: por ejemplo, un preset para ver un vehículo específico en la última semana, o un preset para ver todos los vehículos de un parque en un mes específico.

Para guardar un preset, simplemente configuramos los filtros como queremos, hacemos clic en el botón "Guardar" junto al desplegable de presets, y le damos un nombre. A partir de ese momento, podemos seleccionar ese preset del desplegable para aplicar todos esos filtros de un solo clic.

Esto es muy útil cuando tenemos análisis recurrentes o reportes periódicos que requieren los mismos filtros cada vez.

---

## 📊 PANTALLA 2: KPIs EJECUTIVOS - COLUMNA 1: MÉTRICAS GENERALES

Debajo de los filtros tenemos tres columnas principales con las métricas más importantes.

En la primera columna están las métricas generales de la operación.

Vemos las horas de conducción, que indican cuánto tiempo total han estado los vehículos en movimiento durante el período seleccionado. El sistema calcula esto sumando todos los intervalos donde el vehículo tuvo velocidad mayor a cero, excluyendo los tiempos en que estaba parado. Se muestra en formato de días, horas y minutos, por ejemplo, cero días, una hora y once minutos.

Los kilómetros recorridos, calculados de forma muy precisa usando los datos GPS. El sistema usa las coordenadas GPS para calcular la distancia real entre puntos consecutivos, filtrando automáticamente saltos imposibles o coordenadas inválidas para asegurar precisión. Se muestra en kilómetros con un decimal, por ejemplo, 81.4 kilómetros.

Y la velocidad promedio, obtenida dividiendo los kilómetros totales por las horas de conducción. Esta métrica nos da una idea de qué tan rápido se movió la flota en promedio durante el período. Se muestra en kilómetros por hora con un decimal, por ejemplo, 68.4 kilómetros por hora.

---

## 📊 PANTALLA 2: KPIs EJECUTIVOS - COLUMNA 2: CLAVES OPERACIONALES

La segunda columna muestra las claves operacionales, fundamentales para entender en qué ha estado empleando su jornada cada vehículo.

Incluye la Clave 0, que es Taller, e indica cuánto tiempo los vehículos estuvieron en mantenimiento y no disponibles para servicio. Se muestra en formato de días, horas y minutos.

La Clave 1, que es Parque, e indica cuánto tiempo los vehículos estuvieron en la base, disponibles y listos para salir cuando hubiera una emergencia.

La Clave 2, que es Emergencia en movimiento, e indica cuánto tiempo los vehículos estuvieron yendo a emergencias, con el rotativo encendido. Esta es respuesta prioritaria en movimiento.

La Clave 3, que es Emergencia parado, e indica cuánto tiempo los vehículos estuvieron parados en el lugar de una emergencia, actuando y realizando su trabajo, con el rotativo encendido.

Y la Clave 5, que es Fuera de parque sin rotativo, e indica tiempo en servicios normales, no emergencias, fuera del parque pero sin rotativo encendido.

También vemos el porcentaje de tiempo con rotativo encendido, que nos muestra qué parte del tiempo total los vehículos estuvieron en emergencias reales, con el rotativo activo, versus servicios regulares sin rotativo. Se muestra como un porcentaje con un decimal, por ejemplo, 60.9 por ciento.

Esta información ayuda a comprender la disponibilidad de la flota, la carga de trabajo y la distribución real del tiempo durante el período seleccionado.

---

## 📊 PANTALLA 2: KPIs EJECUTIVOS - COLUMNA 3: INCIDENCIAS DE ESTABILIDAD

La tercera columna muestra las incidencias de estabilidad detectadas automáticamente por el sistema.

Aquí vemos el total de eventos de inestabilidad, que incluye todos los eventos detectados durante el período.

Y cuántos de ellos fueron graves, moderados o leves.

Los eventos graves son los más peligrosos, con índice de estabilidad menor a 0.20, es decir, SI menor a 0.20, y requieren atención inmediata. Al hacer clic en este valor, podemos ver el detalle de todos los eventos graves.

Los moderados tienen índice de estabilidad entre 0.20 y 0.35, es decir, SI entre 0.20 y 0.35, y deben monitorearse para evitar que se repitan. Al hacer clic en este valor, podemos ver el detalle de todos los eventos moderados.

Y los leves tienen índice de estabilidad entre 0.35 y 0.50, es decir, SI entre 0.35 y 0.50, y forman parte de la conducción normal, aunque se registran para tener un historial completo. Al hacer clic en este valor, podemos ver el detalle de todos los eventos leves.

El sistema detecta estos eventos analizando las aceleraciones, frenazos y giros bruscos de los vehículos usando sensores de estabilidad.

Estos valores nos ayudan a detectar riesgos en la conducción y tomar medidas preventivas antes de que se conviertan en situaciones críticas. Al hacer clic en cualquier categoría, podemos ver todos los eventos de esa severidad para analizarlos en detalle.

---

## 📊 PANTALLA 2: KPIs EJECUTIVOS - TABLA DE EVENTOS POR TIPO

Más abajo encontramos una tabla que detalla los tipos específicos de eventos detectados.

Esta tabla muestra cada tipo de evento, como frenazos bruscos, aceleraciones fuertes, giros cerrados, inclinaciones laterales, cambios de dirección bruscos, y así sucesivamente.

Para cada tipo vemos cuántos hubo y la frecuencia con la que aparecen.

La frecuencia se indica como Alta, Media o Baja. Si un tipo de evento tiene frecuencia alta, significa que hay más de diez eventos de ese tipo, lo que indica que existe un problema recurrente y que requiere atención.

Esta tabla es muy útil para identificar patrones específicos de problemas y tomar medidas correctivas dirigidas.

---

## 📊 PANTALLA 2: KPIs EJECUTIVOS - BOTÓN DE EXPORTAR

En la parte superior de la pantalla, junto a los botones de preset rápido, tenemos un botón que permite exportar todo el análisis en un informe PDF completo.

El botón dice "EXPORTAR REPORTE DETALLADO" y genera un documento profesional con todas las métricas, la tabla de eventos, gráficas del período seleccionado, y un análisis detallado.

El PDF es muy útil para reportes, reuniones de dirección, auditorías, o análisis histórico. Todo el proceso de exportación se hace en un solo clic, y el PDF se descarga automáticamente listo para compartir o archivar.

---

## 🗺️ PANTALLA 3: PUNTOS NEGROS - INTRODUCCIÓN

A continuación pasamos a la pantalla de Puntos Negros.

Para acceder, hacemos clic en la pestaña "Puntos Negros" en la parte superior del dashboard.

Esta pantalla nos ayuda a identificar las zonas geográficas más problemáticas de la ciudad, donde se concentran eventos de inestabilidad.

---

## 🗺️ PANTALLA 3: PUNTOS NEGROS - MAPA Y CLUSTERS

En el centro de la pantalla vemos un mapa interactivo con las zonas donde más eventos de inestabilidad se concentran.

Los puntos rojos representan eventos graves, los naranjas moderados y los amarillos leves.

Cuando varios eventos ocurren cerca unos de otros, el sistema los agrupa automáticamente en clusters, que son grupos de puntos cercanos.

El tamaño de cada cluster indica cuántos eventos hay en esa zona. Cuanto más grande el cluster, más problemática es la zona.

Al hacer clic en un cluster, podemos ver más detalles: cuántos eventos hay exactamente en ese grupo, y el desglose por severidad: cuántos graves, cuántos moderados, y cuántos leves.

El mapa es completamente interactivo: podemos hacer zoom con la rueda del ratón o los botones de zoom, arrastrar el mapa para explorar diferentes zonas, y hacer clic en cualquier elemento para ver más información.

---

## 🗺️ PANTALLA 3: PUNTOS NEGROS - FILTROS ESPECÍFICOS

Los filtros específicos de esta pantalla permiten ajustar qué vemos en el mapa.

Podemos ver solo eventos graves, moderados o leves, o todos sin filtrar.

Podemos diferenciar si ocurrieron con el rotativo encendido durante emergencias, o sin rotativo en servicios normales.

Podemos ajustar la frecuencia mínima, que define cuántos eventos mínimo debe tener un cluster para mostrarse en el mapa. Por defecto está en 2 eventos.

Y podemos definir el radio de agrupación de los puntos, que define qué tan cerca deben estar los puntos para agruparse. Por defecto está en 30 metros.

También podemos cambiar entre modo agrupado, que muestra los clusters, o modo individual, que muestra cada evento como un punto separado para más detalle.

Estos filtros se combinan entre sí, permitiéndonos crear visualizaciones muy específicas según lo que necesitemos analizar.

---

## 🗺️ PANTALLA 3: PUNTOS NEGROS - ESTADÍSTICAS Y RANKING

En la parte superior se muestran estadísticas rápidas del análisis: número de clusters, total de eventos y desglose por severidad.

A la derecha del mapa, o en la parte inferior dependiendo del tamaño de pantalla, aparece un ranking de zonas críticas, ordenadas por número de eventos.

Cada entrada del ranking muestra la ubicación, ya sea el nombre de la calle o las coordenadas, cuántos eventos totales hubo en esa zona, y el desglose por severidad: cuántos graves, cuántos moderados, y cuántos leves.

El número uno es la zona con más problemas, el número dos es la segunda más problemática, y así sucesivamente.

Al seleccionar cualquier elemento del ranking, el mapa se centra automáticamente en esa zona, facilitando la investigación de zonas conflictivas que requieren revisión o medidas correctivas.

Un ranking con muchos eventos graves indica una zona muy peligrosa que requiere medidas inmediatas, como revisión de infraestructura vial, señalización adicional, o formación específica para esa zona.

---

## 🚦 PANTALLA 4: VELOCIDAD - INTRODUCCIÓN

Pasamos ahora al módulo de Velocidad.

Para acceder, hacemos clic en la pestaña "Velocidad" en la parte superior del dashboard.

Esta pantalla nos permite controlar los excesos de velocidad detectados en la flota.

El sistema detecta automáticamente cuando un vehículo supera el límite de velocidad permitido, teniendo en cuenta el tipo de vía y si el rotativo estaba encendido durante una emergencia.

---

## 🚦 PANTALLA 4: VELOCIDAD - FILTROS Y ESTADÍSTICAS

Como en las otras pantallas, tenemos filtros específicos para esta pantalla.

Podemos ver solo excesos que ocurrieron durante emergencias, con rotativo encendido, solo en servicios normales, sin rotativo, o todos.

Podemos filtrar por clasificación: solo graves, que son más de 20 kilómetros por hora sobre el límite, solo moderados entre 10 y 20, solo leves entre 1 y 10, o todos.

Y podemos filtrar por tipo de vía: solo en autopistas, solo en carreteras convencionales, solo en vías urbanas, o todas.

En la parte superior vemos el total de excesos detectados, cuántos fueron graves, moderados o leves, cuántos ocurrieron con rotativo encendido y el exceso promedio.

El exceso promedio nos dice en promedio cuántos kilómetros por hora por encima del límite se fue en todos los excesos.

Un exceso promedio alto indica que hay problemas sistemáticos de velocidad, no solo excesos aislados, lo que requiere medidas correctivas más amplias.

Es importante entender que durante emergencias, la normativa permite límites más altos de velocidad, así que este filtro nos ayuda a distinguir entre excesos justificados en emergencias y excesos no justificados en servicios normales.

---

## 🚦 PANTALLA 4: VELOCIDAD - MAPA DE EXCESOS

En el mapa aparecen todos los puntos donde hubo excesos, clasificados por colores según su gravedad.

Los puntos rojos indican excesos graves, los naranjas moderados, y los amarillos leves.

Al hacer clic en un punto, podemos ver información detallada del exceso: qué vehículo cometió el exceso, la velocidad real que tenía en ese momento, el límite permitido en ese tramo específico, cuánto excedió el límite en kilómetros por hora, si el rotativo estaba encendido o no, el tipo de vía donde ocurrió, y la fecha y hora exacta del exceso.

Esta información detallada es muy útil para entender el contexto de cada exceso y tomar medidas apropiadas.

Si vemos muchos puntos concentrados en una zona, puede indicar que hay un problema específico en ese tramo: puede ser que el límite de velocidad sea demasiado bajo para las condiciones de la vía, o que los conductores no respeten los límites en esa zona específica.

---

## 🚦 PANTALLA 4: VELOCIDAD - RANKING DE TRAMOS

Debajo del mapa encontramos un ranking de los tramos de carretera donde más excesos se repiten.

Este ranking ordena los tramos por frecuencia de excesos, siendo el número uno el tramo con más problemas.

Cada entrada del ranking muestra la ubicación del tramo, cuántos excesos hubo en total en ese tramo, el exceso promedio en ese tramo específico, y el desglose por severidad: cuántos graves, cuántos moderados, y cuántos leves.

Al hacer clic en cualquier entrada del ranking, el mapa se centra automáticamente en ese tramo para que podamos verlo mejor.

Un tramo con muchos excesos graves puede indicar que requiere señalización adicional, revisión operativa, formación específica para esa zona, o revisión de los límites de velocidad establecidos.

Requiere análisis detallado para determinar si se necesitan medidas correctivas.

---

## 📍 PANTALLA 5: SESIONES Y RECORRIDOS - INTRODUCCIÓN

Finalmente, llegamos a la pantalla de Sesiones y Recorridos.

Para acceder, hacemos clic en la pestaña "Sesiones & Recorridos" en la parte superior del dashboard.

Esta pantalla permite ver el recorrido completo de un vehículo en un día específico, con todos los detalles de cada trayecto.

---

## 📍 PANTALLA 5: SESIONES Y RECORRIDOS - SELECCIÓN DE VEHÍCULO Y FECHA

Para ver el recorrido de un día, necesitamos seleccionar dos cosas usando los filtros globales en la parte superior.

Primero, el vehículo del que queremos ver el recorrido. Seleccionamos el vehículo de la lista desplegable.

Y segundo, la fecha que queremos analizar usando el calendario de fecha inicio. Podemos elegir cualquier fecha para la que haya datos disponibles.

Una vez seleccionados ambos, el sistema carga automáticamente el recorrido completo de ese día en el mapa.

El sistema agrupa automáticamente todas las sesiones de ese vehículo en ese día, mostrándonos un resumen completo de toda la jornada de trabajo.

---

## 📍 PANTALLA 5: SESIONES Y RECORRIDOS - MAPA DEL RECORRIDO

La línea azul en el mapa representa la ruta exacta seguida por el vehículo ese día, conectando todos los puntos GPS válidos en orden cronológico.

El marcador verde indica el inicio del día, la primera salida del día.

El marcador rojo indica el final del día, la última llegada del día.

Los puntos de colores representan eventos de inestabilidad detectados durante el trayecto: rojos para graves, naranjas para moderados y amarillos para leves.

Al hacer clic en un evento, vemos todos sus detalles: el tipo de evento, ya sea frenazo brusco, aceleración fuerte, giro cerrado, o cualquier otro tipo; la severidad, grave, moderada o leve; la hora exacta en que ocurrió; la ubicación exacta, ya sea la dirección o las coordenadas; la velocidad que tenía el vehículo en ese momento; y datos del vehículo y la sesión.

También podemos hacer clic en la línea de ruta para ver información del trayecto completo.

El mapa es completamente interactivo: podemos hacer zoom con la rueda del ratón o los botones de zoom, y arrastrar el mapa para explorar diferentes zonas del recorrido.

Esto nos permite ver tanto la vista general de todo el día como enfocarnos en áreas específicas donde ocurrieron eventos o donde hay interés particular.

---

## 📍 PANTALLA 5: SESIONES Y RECORRIDOS - RANKING DE DÍAS

A la derecha del mapa, o en la parte superior dependiendo del tamaño de pantalla, vemos un ranking de días completos del vehículo seleccionado.

Este ranking muestra días completos, no sesiones individuales, y podemos ordenarlo según diferentes criterios usando los botones en la parte superior del ranking: por número de eventos, por distancia recorrida, por duración, o por velocidad promedio.

Cada entrada del ranking muestra el número de posición, el nombre del vehículo, la fecha del día, y las métricas principales según el criterio seleccionado: si ordenamos por eventos, veremos el total de eventos; si ordenamos por distancia, veremos la distancia total; si ordenamos por duración, veremos la duración acumulada; y si ordenamos por velocidad, veremos la velocidad promedio.

También muestra el desglose de eventos por severidad: cuántos graves, cuántos moderados y cuántos leves, representados con colores.

Y al final de cada entrada vemos cuántas sesiones incluye ese día, porque un día puede tener múltiples salidas y regresos.

Al hacer clic en cualquier día del ranking, el sistema carga automáticamente el recorrido completo de ese día en el mapa, permitiéndonos comparar fácilmente diferentes jornadas de trabajo.

Esto permite identificar jornadas con más actividad o incidencias, días problemáticos o días con actividad inusualmente alta o baja.

---

## 📍 PANTALLA 5: SESIONES Y RECORRIDOS - INFORME DIARIO DETALLADO

En la parte inferior del mapa encontramos el informe diario detallado, que es una de las partes más importantes de esta pantalla.

Este informe muestra un desglose completo de todos los trayectos del día, trayecto por trayecto.

Cada trayecto muestra información clave: el número de trayecto, que indica el orden en que ocurrieron durante el día; el vehículo, para confirmar que estamos viendo el vehículo correcto; la hora de salida, que indica cuándo empezó ese trayecto específico; la hora de llegada, que indica cuándo terminó ese trayecto; la duración, que nos dice cuánto tiempo duró ese trayecto específico, desde la salida hasta la llegada; y la distancia, que indica cuántos kilómetros recorrió el vehículo en ese trayecto.

Cada trayecto puede tener una línea de tiempo que describe lo que ocurrió durante ese trayecto, y notas adicionales que proporcionan contexto sobre el servicio.

Si está disponible, el informe también muestra los diferentes segmentos de cada trayecto: por ejemplo, cuando el vehículo salió del parque, cuando llegó a una emergencia, cuando se trasladó a otra emergencia, cuando regresó al parque, y las paradas que hizo durante el trayecto.

Cada segmento muestra su tipo, la hora de inicio y fin, la duración, y las direcciones desde dónde y hacia dónde fue, si esta información está disponible a través del sistema de geocodificación.

Estos segmentos nos ayudan a entender mejor qué estaba haciendo el vehículo en cada momento del día, permitiéndonos ver el flujo completo de trabajo desde la salida hasta el regreso.

Esta información nos permite ver la distribución del trabajo durante el día: cuántos trayectos hizo el vehículo, cuánto duró cada uno, y cuánta distancia recorrió en cada salida.

---

## 📍 PANTALLA 5: SESIONES Y RECORRIDOS - ESTADÍSTICAS CONSOLIDADAS DEL DÍA

Al final del informe diario, después de todos los trayectos, hay una sección de estadísticas consolidadas de la ruta del día completo.

Estas estadísticas resumen toda la jornada de trabajo del vehículo en ese día específico.

Primero vemos los puntos GPS válidos encontrados, que nos indica la calidad de los datos GPS durante el día. Si hay muchos puntos válidos, significa que el GPS funcionó bien y tenemos información precisa. Si hay pocos puntos, puede indicar problemas con el GPS o con la cobertura.

Luego vemos la cantidad de eventos detectados, que nos indica cuántos eventos de inestabilidad hubo en total durante todo el día.

Si hay un resumen diario disponible, también vemos el día y la fecha, para confirmar que estamos viendo el día correcto.

Y el número de sesiones incluidas en el día, que nos indica cuántas salidas diferentes hizo el vehículo ese día.

Luego tenemos la distancia total recorrida durante todo el día, sumando todos los trayectos.

La duración acumulada, que suma todo el tiempo de conducción del día.

También vemos el nombre del vehículo y la fecha del día.

Si hubo saltos GPS filtrados, es decir, puntos GPS que fueron eliminados porque estaban demasiado lejos del punto anterior y probablemente eran errores, también se muestra esta información, junto con la distancia máxima entre puntos que se permitió antes de filtrar saltos.

Estas estadísticas consolidadas nos dan una vista completa del día, permitiéndonos ver rápidamente qué tan activo fue el vehículo, cuántos kilómetros recorrió, cuánto tiempo trabajó, y cómo fue la calidad de los datos GPS durante el día.

---

## 📍 PANTALLA 5: SESIONES Y RECORRIDOS - INTERPRETACIÓN DEL INFORME DIARIO

El informe diario es muy útil para diferentes análisis.

Un día con muchos trayectos indica alta actividad del vehículo, con múltiples salidas y servicios.

Trayectos largos pueden indicar emergencias lejanas o servicios extensos que requirieron más tiempo y distancia.

Muchos eventos en el mismo trayecto pueden indicar problemas en esa ruta específica, ya sea problemas de infraestructura vial, condiciones de tráfico difíciles, o problemas con el vehículo.

Distancias y tiempos largos pueden indicar jornadas intensas de trabajo, que pueden requerir revisión para evitar fatiga del conductor.

Los segmentos de cada trayecto nos permiten ver exactamente qué estaba haciendo el vehículo en cada momento: si estaba en emergencia, si estaba en siniestro, si estaba regresando al parque, o si estaba en servicio normal.

Y si hay muchos saltos GPS filtrados, puede indicar problemas con la señal GPS o con el dispositivo de telemetría, lo que requiere revisión técnica.

Todo este análisis nos ayuda a entender mejor cómo se está utilizando cada vehículo, identificar áreas de mejora, y tomar decisiones informadas sobre la operación de la flota.

---

## 📍 PANTALLA 5: SESIONES Y RECORRIDOS - BOTONES DE EXPORTAR

En la parte superior de esta pantalla, en la barra de filtros globales, tenemos dos botones de exportación.

El botón "EXPORTAR RECORRIDO" genera un PDF detallado del recorrido del día seleccionado.

El PDF incluye: una portada con información del vehículo y la fecha; el mapa completo del recorrido con todos los puntos GPS; los marcadores de eventos de inestabilidad; una tabla de eventos con todos los detalles, tipo, severidad, hora, y ubicación; las estadísticas del día, distancia, duración, velocidad, y eventos; un análisis de incidencias por tipo; gráficas de velocidad a lo largo del recorrido; y el informe diario completo con todos los trayectos y sus segmentos.

Este PDF es muy útil para documentar un día específico, analizar un incidente, o presentar información detallada en una reunión.

El botón "REPORTES MES" permite generar automáticamente un PDF por cada día del rango de fechas seleccionado en los filtros globales.

El sistema muestra progreso mientras genera los reportes, indicando qué día está procesando actualmente, cuántos días ha procesado y cuántos faltan.

Esto facilita los análisis mensuales o las auditorías internas, permitiendo generar reportes de múltiples días de un solo clic, documentación completa de la operación del vehículo durante todo un período, y comparación de días diferentes para identificar patrones o tendencias.

Los PDFs generados son profesionales y listos para compartir, con toda la información organizada de forma clara y fácil de entender.

---

## 🎬 CONCLUSIÓN

En resumen, DobackSoft ofrece una visión completa, clara y detallada del rendimiento de la flota.

Las pantallas se actualizan automáticamente con los mismos filtros globales, facilitando el análisis coordinado de diferentes aspectos de la operación.

Los mapas son totalmente interactivos, permitiéndonos explorar la información de forma dinámica.

Los presets de filtros nos permiten guardar y aplicar rápidamente configuraciones frecuentes.

Y los informes PDF permiten documentar la operación de forma profesional, con toda la información organizada y lista para compartir o archivar.

El sistema es sencillo de usar, intuitivo y muy potente en su capacidad de análisis.

Todo está diseñado para ayudar a los jefes de bomberos a tomar decisiones informadas, identificar problemas antes de que sean críticos y optimizar el uso de los recursos disponibles.

Es una herramienta que combina simplicidad de uso con poder de análisis, diseñada específicamente para las necesidades de los servicios de emergencia.

Gracias por ver esta demostración.

Si necesitan más detalles sobre alguna funcionalidad específica, como los presets, la exportación de PDFs, o cualquier otra característica, estaremos encantados de ayudarles a sacar el máximo provecho de DobackSoft.

---

## 📝 NOTAS ADICIONALES PARA EL GRABADOR

**Ritmo:**
- Habla pausado y claro, como si estuvieras explicándole a un compañero
- Haz pausas de 2-3 segundos entre secciones importantes
- Si algo tarda en cargar, espera sin hablar o di "estamos esperando a que cargue..."

**Señalamientos:**
- Usa el cursor del mouse para señalar elementos específicos
- Haz círculos alrededor de los elementos importantes
- Muévete de arriba hacia abajo y de izquierda a derecha de forma lógica

**Errores:**
- Si algo no funciona, no te preocupes, simplemente di "normalmente aquí veríamos..." y continúa
- Si te equivocas, pausa, di "perdón, déjenme volver..." y corrige

**Enfoque:**
- Mantén el enfoque en la funcionalidad y el valor para el usuario
- Explica qué significa cada cosa y cómo se usa, no cómo funciona técnicamente
- Usa ejemplos prácticos cuando sea posible

**Elementos importantes a mencionar:**
- Botones de preset rápido: HOY, ESTA SEMANA, ESTE MES, TODO
- Desplegable de presets con botón de guardar
- Botón "EXPORTAR REPORTE DETALLADO" en KPIs Ejecutivos
- Botones "EXPORTAR RECORRIDO" y "REPORTES MES" en Sesiones y Recorridos
- Estadísticas consolidadas del día en el informe diario
- Segmentos de trayecto si están disponibles

**Duración esperada:**
- Total del video: aproximadamente 15-20 minutos
- Login: 30-45 segundos
- KPIs Ejecutivos: 5-6 minutos (incluyendo presets y exportar)
- Puntos Negros: 2-3 minutos
- Velocidad: 3-4 minutos
- Sesiones y Recorridos: 4-5 minutos (con informe diario detallado)
- Conclusión: 1 minuto
