# 🎬 SCRIPT DE NARRACIÓN - REPRODUCCIÓN TEMPORAL

## 📋 INTRODUCCIÓN (0:00 - 0:30)

"Hola, bienvenido a esta demostración de la funcionalidad de Reproducción Temporal de DobackSoft. Esta herramienta permite reproducir un día completo de operaciones de un vehículo como si fuera un vídeo, con controles avanzados y visualización en tiempo real de todos los eventos y estados operativos."

"En esta demostración verás cómo navegar por el timeline, reproducir el día completo, investigar eventos específicos y entender el flujo operativo del vehículo."

---

## 🎯 SECCIÓN 1: ACCESO Y CONTEXTO (0:30 - 1:30)

"Primero, accedemos a la página de Análisis Diario desde el menú de Debug. Esta herramienta está disponible solo para administradores y permite analizar archivos sin guardar datos en la base de datos."

"Para usar la Reproducción Temporal, necesitamos subir los archivos del día: GPS, Estabilidad y Rotativo. Una vez subidos, ejecutamos el análisis."

"Cuando el análisis está completo, vemos dos pestañas: 'Análisis' y 'Reproducción Temporal'. La primera muestra métricas estáticas, tablas y gráficas. La segunda, que es la que vamos a explorar, permite reproducir el día completo de forma interactiva."

---

## 🎮 SECCIÓN 2: INTERFAZ PRINCIPAL (1:30 - 3:00)

"Al cambiar a la pestaña de Reproducción Temporal, vemos una interfaz dividida en dos columnas principales."

"En la columna izquierda, en la parte superior, tenemos el Timeline Scrubber: una barra de tiempo interactiva que muestra todo el día. Esta barra tiene varias características importantes."

"Primero, vemos bandas de colores que representan los diferentes segmentos operativos del día. Cada color corresponde a una clave operativa: azul para Taller, verde para Parque, rojo para Emergencia, naranja para Incendio y gris para Regreso."

"Además, hay pequeños ticks o marcadores verticales sobre la barra. Estos indican eventos importantes: amarillos y naranjas para incidencias de estabilidad, morados para excesos de velocidad, y verdes y rojos para entradas y salidas de geocercas."

"Podemos hacer clic directamente en estas bandas o ticks para saltar instantáneamente a ese momento del día."

"El slider principal nos permite arrastrar y navegar manualmente por cualquier momento del día. Al hacerlo, todo se actualiza en tiempo real: el mapa, el estado actual y los eventos."

---

## 📊 SECCIÓN 3: ESTADO ACTUAL Y TIEMPOS (3:00 - 4:30)

"Debajo del timeline, tenemos la tarjeta de Estado Actual. Esta muestra información clave del instante seleccionado: la clave operativa actual con su icono y color, el estado del rotativo - encendido o apagado -, la velocidad en kilómetros por hora, y si el vehículo está dentro o fuera de una geocerca."

"También vemos el segmento activo, es decir, en qué fase operativa se encuentra el vehículo en ese momento, y su duración."

"La siguiente tarjeta muestra los Tiempos Acumulados. Aquí vemos cuánto tiempo ha estado el vehículo en cada clave operativa hasta el momento actual. Por ejemplo, podemos ver que ha estado 2 horas en Parque, 45 minutos en Emergencia, y 1 hora 20 minutos en Incendio."

"Esta información es muy útil para entender la distribución del tiempo operativo a lo largo del día."

---

## 🔔 SECCIÓN 4: EVENTOS EN TIEMPO REAL (4:30 - 5:30)

"La última tarjeta de la columna izquierda muestra los Eventos en este Instante. Esta tarjeta solo aparece cuando hay eventos activos en el momento seleccionado."

"Puede mostrar tres tipos de eventos: incidencias de estabilidad con su severidad - grave, moderada o leve -, excesos de velocidad indicando cuántos kilómetros por hora se excedió el límite, y eventos de geocerca cuando el vehículo entra o sale de una zona delimitada."

"Cada evento es clickeable. Al hacer clic, se abre un modal con información detallada del evento, incluyendo coordenadas exactas, contexto temporal y otros datos relevantes."

---

## 🎮 SECCIÓN 5: CONTROLES DE REPRODUCCIÓN (5:30 - 7:30)

"Pasemos a la columna derecha. En la parte superior tenemos los Controles de Reproducción."

"Los botones principales son: Anterior, para retroceder un punto; Play y Pause, para iniciar o detener la reproducción; y Siguiente, para avanzar un punto."

"El selector de velocidad nos permite elegir entre diferentes velocidades de reproducción: desde 0.5x, que es más lenta que el tiempo real, hasta 30x, que es extremadamente rápida. Esto es útil para revisar rápidamente un día completo o analizar en detalle un momento específico."

"Tenemos dos modos de reproducción. El modo 'Por puntos' avanza punto por punto de forma más rápida, ideal para navegación rápida. El modo 'Tiempo real' sincroniza la reproducción con el tiempo real, multiplicado por la velocidad seleccionada. Este modo es más preciso y permite ver exactamente cómo transcurrió el día."

"Hay dos toggles importantes. 'Pausar en eventos' hace que la reproducción se detenga automáticamente cuando detecta un evento, permitiéndonos revisarlo antes de continuar. 'Solo eventos' hace que la reproducción salte directamente entre eventos relevantes, ignorando los puntos intermedios sin eventos."

"Un chip muestra el estado actual: si está reproduciendo y a qué velocidad, o si está pausado."

---

## 🗺️ SECCIÓN 6: MAPA INTERACTIVO (7:30 - 10:00)

"La parte inferior de la columna derecha muestra el Mapa Interactivo, que es una de las características más potentes de esta herramienta."

"El mapa muestra la ruta completa del vehículo. La línea azul representa el recorrido hasta el momento actual durante la reproducción. Los puntos GPS aparecen como pequeños círculos coloreados según la clave operativa o la velocidad."

"Hay un marcador azul grande que indica la posición actual del vehículo. Este marcador se actualiza automáticamente durante la reproducción y el mapa se centra automáticamente en él para mantenerlo siempre visible."

"Los eventos aparecen en el mapa con diferentes colores y tamaños. Los eventos de estabilidad se muestran como círculos: rojos para graves, naranjas para moderadas y amarillos para leves."

"Los excesos de velocidad aparecen en tonos morados, y los eventos de geocerca como círculos grandes: verdes para entradas y rojos para salidas."

"Las geocercas se muestran como polígonos semitransparentes, permitiéndonos ver exactamente dónde están las zonas delimitadas y cuándo el vehículo entra o sale de ellas."

"Todos los elementos del mapa son clickeables. Al hacer clic en un evento, el timeline salta instantáneamente a ese momento, y viceversa. Esta sincronización bidireccional hace que la navegación sea muy intuitiva."

"En la parte inferior del mapa hay una leyenda que explica todos los colores y símbolos utilizados."

---

## ⚡ SECCIÓN 7: FUNCIONALIDADES AVANZADAS (10:00 - 12:00)

"Ahora vamos a explorar algunas funcionalidades avanzadas."

"Primero, los atajos de teclado. Podemos usar la barra espaciadora para pausar o reanudar la reproducción. Las flechas izquierda y derecha para navegar punto por punto. Y los signos más y menos para aumentar o disminuir la velocidad de reproducción."

"Cuando activamos el modo 'Solo eventos', la reproducción se vuelve mucho más eficiente. Solo salta entre momentos relevantes: inicios de segmentos operativos, eventos de estabilidad moderados o graves, excesos de velocidad significativos, y entradas o salidas de geocercas."

"Esto es especialmente útil cuando queremos revisar rápidamente todos los eventos importantes de un día sin tener que pasar por miles de puntos intermedios."

"El modo de auto-pausa en eventos es perfecto para análisis detallado. Cuando está activado, cada vez que se detecta un evento durante la reproducción, se pausa automáticamente. Esto nos da tiempo para revisar el evento, ver su contexto en el mapa, y entender qué estaba pasando antes de continuar."

---

## 🔍 SECCIÓN 8: CASOS DE USO PRÁCTICOS (12:00 - 14:30)

"Veamos algunos casos de uso prácticos."

"Primer caso: Revisar un día completo. Subimos los archivos, ejecutamos el análisis, y vamos a Reproducción Temporal. Configuramos la velocidad a 10x o 30x, activamos el modo 'Tiempo real', y hacemos clic en Play. En pocos minutos podemos ver todo el día completo, observando cómo cambian las claves operativas, dónde ocurrieron los eventos, y cómo se movió el vehículo."

"Segundo caso: Investigar un evento específico. Supongamos que sabemos que hubo un exceso de velocidad a las 14:30. Podemos arrastrar el slider directamente a esa hora, o hacer clic en el tick morado correspondiente en el timeline. Inmediatamente, el mapa se centra en ese punto, vemos el estado del vehículo en ese momento, y podemos hacer clic en el evento para ver todos los detalles."

"Tercer caso: Analizar un segmento operativo. Si queremos entender qué pasó durante una intervención de incendio, podemos hacer clic en la banda naranja del timeline que corresponde a ese segmento. El sistema salta al inicio del segmento, y podemos reproducir solo esa parte a velocidad normal para ver exactamente qué ocurrió."

"Cuarto caso: Verificar sincronización. La herramienta es perfecta para verificar que los datos de GPS, rotativo y estabilidad están correctamente sincronizados. Durante la reproducción, podemos observar que cuando el rotativo se enciende, la clave operativa cambia, y los eventos de estabilidad aparecen en los momentos correctos."

"Quinto caso: Detectar anomalías. Reproduciendo el día completo, podemos identificar comportamientos inusuales: paradas prolongadas en lugares extraños, cambios bruscos de velocidad, o patrones de movimiento que no tienen sentido operativo."

---

## 🎯 SECCIÓN 9: NAVEGACIÓN Y EXPLORACIÓN (14:30 - 16:00)

"La navegación en esta herramienta es muy flexible. Podemos usar el slider para saltar a cualquier momento, hacer clic en los ticks de eventos para ir directamente a eventos específicos, o hacer clic en las bandas de segmentos para saltar a diferentes fases operativas."

"Durante la reproducción, todo está sincronizado. El mapa se actualiza mostrando la ruta hasta el momento actual, el marcador se mueve, el estado actual cambia reflejando la clave operativa, la velocidad, y el estado del rotativo, y los tiempos acumulados se actualizan en tiempo real."

"Si hacemos clic en cualquier elemento - un evento del mapa, un tick del timeline, o un evento de la lista - todo se sincroniza. El timeline salta a ese momento, el mapa se centra, y vemos el estado completo en ese instante."

"Esta sincronización bidireccional hace que la herramienta sea muy intuitiva. No importa desde dónde iniciemos la navegación, todo se mantiene coherente y actualizado."

---

## 📱 SECCIÓN 10: MODAL DE DETALLE (16:00 - 17:00)

"Cuando hacemos clic en cualquier evento o punto del mapa, se abre un Modal de Detalle Operativo. Este modal muestra información completa del instante seleccionado."

"Incluye el timestamp exacto, las coordenadas GPS precisas, la clave operativa, el estado del rotativo, la velocidad, información de geocerca si aplica, y todos los eventos que ocurrieron en ese instante."

"También muestra contexto temporal, permitiéndonos ver qué pasó antes y después de ese momento. Esto es muy útil para entender la secuencia completa de eventos."

---

## 💡 SECCIÓN 11: CONSEJOS Y MEJORES PRÁCTICAS (17:00 - 18:30)

"Algunos consejos para aprovechar al máximo esta herramienta."

"Para una revisión rápida de un día completo, usa velocidad alta - 10x o 30x - con el modo 'Solo eventos' activado. Esto te mostrará todos los momentos importantes en muy poco tiempo."

"Para análisis detallado, usa velocidad normal - 1x o 2x - con 'Pausar en eventos' activado. Esto te permitirá revisar cada evento cuidadosamente."

"El modo 'Tiempo real' es mejor para entender el flujo temporal real, mientras que 'Por puntos' es más eficiente para navegación rápida."

"Usa los atajos de teclado para una navegación más fluida, especialmente cuando estás revisando muchos eventos seguidos."

"Recuerda que puedes hacer clic en cualquier elemento para obtener más información. Los eventos del mapa, los ticks del timeline, y los eventos de las listas son todos interactivos."

---

## 🎬 SECCIÓN 12: CONCLUSIÓN (18:30 - 19:00)

"La funcionalidad de Reproducción Temporal es una herramienta poderosa para analizar las operaciones diarias de los vehículos. Combina visualización en tiempo real, navegación flexible, y sincronización completa entre todos los componentes."

"Permite desde una revisión rápida de un día completo hasta un análisis detallado de eventos específicos, todo en una interfaz intuitiva y fácil de usar."

"Gracias por ver esta demostración. Esperamos que esta herramienta te sea útil para entender mejor las operaciones de tus vehículos."

---

## 📝 NOTAS PARA EL NARRADOR

### **Tono y Estilo**
- Tono profesional pero accesible
- Ritmo moderado, pausando en momentos importantes
- Énfasis en características clave
- Explicaciones claras sin tecnicismos excesivos

### **Timing Sugerido**
- Introducción: 30 segundos
- Cada sección: 1-2 minutos
- Total aproximado: 19 minutos
- Ajustar según velocidad de demostración

### **Puntos Clave a Destacar**
1. Sincronización bidireccional entre componentes
2. Múltiples formas de navegación (slider, ticks, bandas, clics)
3. Dos modos de reproducción con diferentes propósitos
4. Auto-pausa y modo solo eventos para eficiencia
5. Mapa interactivo con eventos clickeables
6. Información en tiempo real del estado actual

### **Transiciones**
- "Ahora vamos a ver..."
- "Pasemos a..."
- "Otra característica importante es..."
- "Veamos un ejemplo práctico..."

---

## 🎥 SUGERENCIAS PARA LA GRABACIÓN

### **Orden de Demostración Recomendado**
1. Mostrar acceso a la página
2. Subir archivos y ejecutar análisis
3. Cambiar a pestaña Reproducción Temporal
4. Explicar interfaz (timeline, controles, mapa)
5. Demostrar navegación manual (slider)
6. Demostrar reproducción automática
7. Mostrar diferentes velocidades
8. Activar modos especiales (solo eventos, pausar en eventos)
9. Hacer clic en eventos del mapa
10. Abrir modal de detalle
11. Usar atajos de teclado
12. Mostrar caso de uso completo

### **Capturas Importantes**
- Vista completa de la interfaz
- Timeline con bandas y ticks visibles
- Mapa con eventos marcados
- Controles de reproducción
- Modal de detalle abierto
- Diferentes velocidades de reproducción
- Modo solo eventos en acción

---

**Versión**: 1.0
**Duración estimada**: 19 minutos
**Fecha**: 2025-01-27
