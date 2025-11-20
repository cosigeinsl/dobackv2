# 📱 Guía de Pantallas para Jefes de Bomberos
## DobackSoft - Sistema de Gestión de Flota de Emergencias

---

## 1. LOGIN (Inicio de Sesión)

### **¿Qué ve el usuario?**

La pantalla de inicio de sesión se divide en dos partes:

**Lado izquierdo:** Información sobre el sistema
- Título grande "Doback Soft V2" con iconos de bombero
- Descripción breve de lo que ofrece el sistema
- Lista de características principales del producto
- Lista de beneficios de usar el sistema

**Lado derecho:** Formulario de acceso
- Campo para escribir el email
- Campo para escribir la contraseña (con opción de verla u ocultarla)
- Casilla para recordar la sesión
- Botón grande azul "Iniciar Sesión"

### **¿Qué tiene que hacer el usuario?**

1. Escribir su email en el primer campo
2. Escribir su contraseña en el segundo campo
3. (Opcional) Marcar la casilla "Recordar sesión" si quiere que el sistema recuerde su email para próximas veces
4. Hacer clic en el botón "Iniciar Sesión"

### **¿Qué ocurre cuando entra correctamente?**

- El sistema valida las credenciales
- La pantalla desaparece y aparece automáticamente la pantalla principal (KPIs Ejecutivos)
- El usuario queda conectado y puede navegar por todas las pantallas del sistema

### **¿Qué ocurre si pone mal los datos?**

- Aparece un mensaje de error en color rojo que dice: "Credenciales incorrectas. Por favor, verifica tu email y contraseña."
- El sistema no deja entrar
- El usuario debe revisar que haya escrito bien el email y la contraseña e intentar de nuevo

---

## 2. KPIs EJECUTIVOS (Pantalla Principal)

### **¿Qué es esta pantalla?**

Es la pantalla principal del sistema donde se ve un resumen completo de cómo está funcionando la flota de vehículos.

### **¿Qué opciones puede seleccionar el usuario?**

En la parte superior de la pantalla hay una barra de filtros con estas opciones:

- **Presets:** Puede guardar y cargar combinaciones de filtros guardadas anteriormente
- **Parque:** Desplegable para elegir un parque específico (si hay varios) o "Todos los Parques"
- **Vehículos:** Desplegable para elegir uno o varios vehículos específicos o ver todos
- **Fecha Inicio:** Calendario para elegir desde qué fecha quiere ver los datos
- **Fecha Fin:** Calendario para elegir hasta qué fecha quiere ver los datos

**Botones rápidos de fechas:**
- **HOY:** Muestra solo los datos de hoy
- **ESTA SEMANA:** Muestra los datos de los últimos 7 días
- **ESTE MES:** Muestra los datos de los últimos 30 días
- **TODO:** Muestra todos los datos sin límite de fecha

**Botón de Exportar:**
- Botón para exportar un reporte detallado en PDF de lo que está viendo

### **¿Qué información aparece?**

La pantalla tiene varias pestañas que se ven como botones en la parte superior. La primera pestaña (llamada "Estados & Tiempos") muestra las métricas principales organizadas en tres columnas:

**Columna 1 - Métricas Generales:**
- **Horas de Conducción:** Cuántas horas totales han estado los vehículos en movimiento
- **Kilómetros Recorridos:** Distancia total que ha recorrido la flota
- **Velocidad Promedio:** Velocidad media a la que se ha movido la flota
- **% Rotativo Activo:** Qué porcentaje del tiempo el rotativo ha estado encendido (emergencias)
- **Índice de Estabilidad:** Una calificación que indica qué tan bien están conduciendo (similar a estrellas)

**Columna 2 - Claves Operacionales:**
- **Clave 0 (Taller):** Tiempo que los vehículos han estado en mantenimiento
- **Clave 1 (Parque):** Tiempo que los vehículos han estado en el parque, disponibles
- **Clave 2 (Emergencia):** Tiempo con rotativo encendido (situaciones prioritarias)
- **Clave 3 (Siniestro):** Tiempo que los vehículos han estado parados en emergencias
- **Clave 5 (Fuera Parque sin Rotativo):** Tiempo fuera del parque sin rotativo (servicios normales)
- **Tiempo Fuera Parque:** Tiempo total en servicio externo

**Columna 3 - Incidencias de Estabilidad:**
- **Total Incidencias:** Cantidad total de eventos de inestabilidad detectados
- **Graves (0-20%):** Incidencias de alta severidad que requieren atención
- **Moderadas (20-35%):** Incidencias de severidad media
- **Leves (35-50%):** Incidencias de baja severidad

También hay una tabla más abajo que muestra el desglose detallado de todos los tipos de eventos (frenazos, aceleraciones, giros, etc.).

### **¿Qué resumen ve el usuario?**

El usuario ve un panorama completo de:
- Cómo se está usando la flota (tiempo, distancia, velocidad)
- Dónde están los vehículos (en parque, en servicio, en taller)
- Cuántas emergencias hay (rotativo encendido)
- Qué problemas de conducción hay (incidencias de estabilidad)

### **¿Qué cosas puede pulsar?**

- Puede hacer clic en cualquier tarjeta KPI para ver más detalles (si está disponible)
- Puede cambiar los filtros en la parte superior para ver diferentes períodos o vehículos
- Puede hacer clic en el botón "EXPORTAR REPORTE DETALLADO" para generar un PDF completo
- Puede cambiar de pestaña para ver otras secciones del sistema

### **¿Qué utilidad real tiene la pantalla?**

Esta pantalla permite a los jefes:
- Ver rápidamente cómo está funcionando la flota sin tener que buscar información en diferentes lugares
- Identificar problemas de inmediato (muchas incidencias graves, mucho tiempo en taller, etc.)
- Tomar decisiones informadas sobre la operación de la flota
- Generar reportes para reuniones o auditorías

### **¿Cómo se interpreta todo lo que aparece?**

- **Horas de conducción altas** = Los vehículos están trabajando mucho
- **% Rotativo activo alto** = Hay muchas emergencias reales
- **Índice de estabilidad bajo** = Hay problemas de conducción que requieren atención
- **Muchas incidencias graves** = Necesita revisar la formación de conductores o el estado de los vehículos
- **Mucho tiempo en taller** = La flota tiene problemas de mantenimiento

---

## 3. PUNTOS NEGROS

### **¿Qué es esta pantalla?**

Esta pantalla muestra un mapa con las zonas donde más problemas de estabilidad han ocurrido. Ayuda a identificar lugares peligrosos en las rutas.

### **¿Qué se muestra en el mapa?**

El mapa muestra:
- **Puntos rojos:** Zonas con eventos graves de inestabilidad (muy peligrosas)
- **Puntos naranjas:** Zonas con eventos moderados (riesgo medio)
- **Puntos amarillos:** Zonas con eventos leves (riesgo bajo)

Cuando hay muchos puntos cerca, se agrupan en "clusters" (grupos) y muestra cuántos eventos hay en ese grupo.

### **¿Qué representa cada punto?**

Cada punto representa un lugar donde ocurrió un evento de inestabilidad:
- Un frenazo brusco
- Una aceleración brusca
- Un giro cerrado
- Cualquier movimiento que ponga en riesgo la estabilidad del vehículo

El color indica qué tan grave fue el evento en ese lugar.

### **¿Qué puede hacer el usuario?**

**Filtros disponibles:**
- **Gravedad:** Puede filtrar para ver solo graves, solo moderadas, solo leves, o todas
- **Rotativo:** Puede ver solo eventos con rotativo encendido, solo sin rotativo, o todos
- **Frecuencia Mínima:** Un deslizador para mostrar solo zonas con cierto número mínimo de eventos
- **Radio Cluster:** Un deslizador para ajustar qué tan cerca deben estar los puntos para agruparse
- **Modo:** Puede ver los eventos agrupados en clusters o individuales

**Interacciones con el mapa:**
- Puede hacer zoom con la rueda del ratón o los botones +/-
- Puede hacer clic en cualquier punto para ver detalles de ese evento o zona
- Puede arrastrar el mapa para moverlo
- Puede hacer clic en el botón de pantalla completa para ver el mapa más grande

### **¿Qué información ayuda a entender?**

En el lado derecho hay un **Ranking de Zonas Críticas** que muestra:
- El número de ranking (1, 2, 3, etc.)
- La ubicación (nombre de la calle o coordenadas)
- Total de eventos en esa zona
- Desglose por severidad (cuántos graves, moderados, leves)

Al hacer clic en cualquier entrada del ranking, el mapa se acerca automáticamente a esa zona.

### **¿Cómo se navega la pantalla?**

1. El usuario selecciona los filtros que quiere (vehículo, fecha, gravedad, etc.)
2. El mapa se actualiza automáticamente mostrando solo los puntos que cumplen esos filtros
3. El usuario puede hacer zoom y explorar el mapa
4. Puede hacer clic en puntos o en el ranking para ver más detalles
5. Puede exportar un PDF con toda la información

### **¿Qué pasa cuando no hay datos?**

Si no hay puntos negros para los filtros seleccionados, aparece un mensaje azul que dice:
"No se encontraron clusters. Elige un vehículo y un rango de fechas para ver datos."

### **Estadísticas en la parte superior:**

Hay cinco tarjetas que muestran:
- **Total Clusters:** Cuántas zonas problemáticas se identificaron
- **Total Eventos:** Cuántos eventos de inestabilidad hay en total
- **Graves:** Cuántas zonas tienen eventos graves
- **Moderadas:** Cuántas zonas tienen eventos moderados
- **Leves:** Cuántas zonas tienen eventos leves

Al hacer clic en las tarjetas de graves, moderadas o leves, se abre un listado detallado de todas esas incidencias.

---

## 4. VELOCIDAD

### **¿Qué es esta pantalla?**

Esta pantalla muestra un análisis de los excesos de velocidad de la flota, clasificados según la normativa de la DGT (Dirección General de Tráfico).

### **¿Qué información aparece sobre la velocidad?**

En la parte superior hay tarjetas con estadísticas:

- **Total:** Cantidad total de excesos de velocidad detectados
- **Graves:** Excesos superiores a 20 km/h sobre el límite (muy graves)
- **Moderados:** Excesos entre 10-20 km/h sobre el límite
- **Leves:** Excesos entre 1-10 km/h sobre el límite
- **Con Rotativo:** Cuántos excesos ocurrieron con el rotativo encendido (durante emergencias)
- **Exceso Promedio:** Promedio de cuántos km/h por encima del límite se fue

### **¿Qué puede elegir el usuario?**

**Filtros de análisis:**
- **Rotativo:** Ver solo excesos con rotativo encendido, solo sin rotativo, o todos
- **Clasificación:** Ver solo graves, solo moderados, solo leves, o todos
- **Tipo de Vía:** Ver solo excesos en autopistas, carreteras convencionales, vías urbanas, etc.

**Filtros globales (en la parte superior):**
- Vehículo específico
- Rango de fechas

### **¿Qué significan los colores o indicaciones?**

En el mapa:
- **Puntos rojos:** Excesos graves (>20 km/h sobre el límite)
- **Puntos naranjas:** Excesos moderados (10-20 km/h)
- **Puntos amarillos:** Excesos leves (1-10 km/h)

### **¿Qué utilidad tiene esta pantalla?**

Esta pantalla permite:
- Controlar si los conductores están respetando los límites de velocidad
- Identificar tramos problemáticos donde hay más excesos
- Diferenciar entre excesos durante emergencias (con rotativo) y excesos en servicios normales
- Cumplir con normativas de seguridad y generar informes para auditorías

### **¿Qué se ve en el mapa?**

El mapa muestra todos los lugares donde se detectaron excesos de velocidad, con colores diferentes según la gravedad. Al hacer clic en cualquier punto, aparece una ventana con:
- Qué vehículo fue
- Qué velocidad llevaba
- Cuál era el límite en ese lugar
- Cuánto excedió el límite
- Si el rotativo estaba encendido o no
- Qué tipo de vía era (autopista, urbana, etc.)
- La fecha y hora exacta

### **Ranking de Tramos con Excesos:**

En el lado derecho hay un ranking que muestra los tramos con más excesos de velocidad, ordenados por frecuencia. Al hacer clic en cualquier entrada, el mapa se acerca a esa zona.

### **Información sobre límites DGT:**

En la parte inferior hay una caja informativa que explica:
- **Límites en vía urbana:** 50 km/h (vehículos de emergencia), 20 km/h (dentro del parque)
- **Límites en vía interurbana:** 90 km/h (sin rotativo), 120 km/h (con rotativo)
- **Límites en autopista:** 120 km/h (sin rotativo), 140 km/h (con rotativo)
- **Clasificación:** Leve (1-20 km/h de exceso), Grave (más de 20 km/h de exceso)

### **¿Qué pasa cuando no hay datos?**

Si no hay excesos de velocidad para los filtros seleccionados, el mapa aparecerá vacío y las estadísticas mostrarán ceros.

---

## 5. SESIONES Y RECORRIDOS

### **¿Qué es esta pantalla?**

Esta pantalla muestra todas las sesiones de trabajo de los vehículos y permite ver el recorrido completo de cada día en un mapa.

### **¿Qué lista aparece?**

En el lado derecho hay un **Ranking de Días completos** que muestra todas las jornadas de trabajo de los vehículos, ordenadas según diferentes criterios:
- Por número de eventos
- Por distancia recorrida
- Por duración
- Por velocidad promedio

Cada entrada muestra:
- El número de ranking
- El nombre del vehículo
- La fecha
- El total de eventos del día
- La distancia recorrida
- La duración
- Un desglose por severidad (cuántos eventos graves, moderados y leves)

### **¿Cómo se abre una sesión?**

1. El usuario selecciona un vehículo en los filtros superiores
2. Selecciona una fecha (o el sistema muestra automáticamente la más reciente)
3. El mapa del lado izquierdo se carga automáticamente mostrando todo el recorrido de ese día

También puede hacer clic directamente en cualquier día del ranking para cargarlo en el mapa.

### **¿Qué se ve dentro del recorrido?**

**En el mapa:**
- Una línea que muestra toda la ruta que siguió el vehículo ese día
- Puntos rojos, naranjas o amarillos que indican dónde ocurrieron eventos (incidencias de estabilidad)
- Un marcador verde al inicio del trayecto
- Un marcador rojo al final del trayecto

**Al hacer clic en un punto de evento:**
Aparece una ventana con información sobre ese evento específico:
- Qué tipo de evento fue (frenazo brusco, aceleración, etc.)
- Qué severidad tiene (grave, moderada, leve)
- La hora exacta en que ocurrió
- La ubicación exacta (dirección o coordenadas)

**En la parte inferior del mapa:**
Hay un **Informe diario** que muestra:
- Un resumen de todos los trayectos del día
- Hora de salida y llegada de cada trayecto
- Distancia y duración de cada trayecto
- Notas sobre lo que pasó en cada trayecto (si están disponibles)

### **¿Cómo se interpreta?**

- **Línea larga y compleja** = El vehículo hizo muchos trayectos durante el día
- **Muchos puntos rojos** = Hubo muchas incidencias graves ese día
- **Línea que sale del parque y vuelve** = El vehículo salió a una emergencia o servicio y regresó
- **Zonas con muchos puntos concentrados** = Son "puntos negros" donde ocurren problemas frecuentemente

### **¿Qué botones existen?**

- **Botón "EXPORTAR RECORRIDO":** Genera un PDF detallado del recorrido del día con mapa, eventos y estadísticas
- **Botón "Reportes Mes":** Genera automáticamente PDFs para todos los días del mes seleccionado (útil para generar reportes mensuales de un solo clic)

### **¿Qué acciones tiene el usuario?**

1. **Navegar por días:** Puede cambiar la fecha en los filtros para ver diferentes días
2. **Cambiar de vehículo:** Puede seleccionar otro vehículo para ver sus recorridos
3. **Explorar el mapa:** Puede hacer zoom, arrastrar y hacer clic en eventos para ver detalles
4. **Ordenar el ranking:** Puede cambiar el criterio de ordenación (eventos, distancia, duración, velocidad)
5. **Exportar reportes:** Puede generar PDFs individuales o masivos de reportes

### **Estadísticas del recorrido:**

Cuando hay un recorrido cargado, en la parte inferior se muestran estadísticas como:
- Puntos GPS válidos encontrados
- Cantidad de eventos detectados
- Sesiones incluidas en el día
- Distancia total recorrida
- Duración acumulada
- Vehículo y fecha

### **¿Qué pasa cuando no hay datos?**

Si no hay datos GPS para el día seleccionado, aparece un mensaje que dice:
"No hay datos GPS para este día"

Esto puede ocurrir si:
- El vehículo no tenía GPS activo ese día
- No había sesiones registradas para esa fecha
- El vehículo no salió ese día

---

## Resumen General

Todas estas pantallas trabajan juntas para dar una visión completa de cómo está funcionando la flota:

1. **Login:** Acceso seguro al sistema
2. **KPIs Ejecutivos:** Vista general de toda la operación
3. **Puntos Negros:** Identificación de zonas problemáticas en el mapa
4. **Velocidad:** Control de excesos de velocidad
5. **Sesiones y Recorridos:** Visualización detallada de cada jornada de trabajo

El sistema permite filtrar por vehículo y fecha en todas las pantallas, y exportar reportes en PDF para documentación y análisis posterior.


