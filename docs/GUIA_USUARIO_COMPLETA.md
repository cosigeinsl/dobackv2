# 📖 Guía de Usuario Completa - DobackSoft

**Fecha:** 2026-01-23  
**Versión:** 1.0  
**Objetivo:** Guía completa para usuarios finales de la aplicación

---

## 📋 Índice

1. [Panel de Control](#panel-de-control)
2. [Puntos Negros](#puntos-negros)
3. [Velocidad](#velocidad)
4. [Visor Operativo](#visor-operativo)
5. [Formación](#formación)
6. [Filtros Globales](#filtros-globales)
7. [Exportación de Reportes](#exportación-de-reportes)

---

## 🏠 Panel de Control

### ¿Qué es el Panel de Control?

El Panel de Control es la pantalla principal de DobackSoft. Muestra los KPIs (Indicadores Clave de Rendimiento) más importantes de tu flota en tiempo real.

### Elementos Principales

#### KPIs Estratégicos

Los KPIs principales que verás son:

1. **Disponibilidad de Flota**
   - Porcentaje de tiempo que los vehículos están operativos
   - Se calcula como: (Tiempo operativo / Tiempo total) × 100

2. **Tiempos de Operación**
   - Horas totales de conducción
   - Tiempo con rotativo encendido
   - Tiempo en diferentes estados (clave 0, 2, 5)

3. **Número de Incidencias**
   - Total de eventos de estabilidad
   - Clasificados por severidad: Grave, Moderada, Leve

4. **Kilómetros Recorridos**
   - Distancia total recorrida por la flota
   - En el período seleccionado

5. **Costes Operacionales**
   - Estimación de costes basada en uso

### Cómo Usar el Panel de Control

#### 1. Seleccionar Filtros

En la parte superior verás los filtros globales:

- **Vehículos:** Selecciona uno o varios vehículos
- **Rango de Fechas:** Selecciona el período a analizar
- **Presets Rápidos:** 
  - **HOY:** Datos del día actual
  - **ESTA SEMANA:** Últimos 7 días
  - **ESTE MES:** Últimos 30 días
  - **TODO:** Sin filtros de fecha

#### 2. Interpretar los KPIs

- **Verde:** Valores dentro del rango esperado
- **Amarillo:** Valores que requieren atención
- **Rojo:** Valores críticos que requieren acción inmediata

#### 3. Modo TV Wall

El Panel de Control tiene un modo especial para pantallas grandes:

- Se activa automáticamente en pantallas grandes
- KPIs se muestran en tamaño grande
- Sin menús ni distracciones
- Rotación automática de información

### Exportar Reporte

1. Haz clic en el botón **"Exportar PDF"** en la barra de filtros
2. Se generará un PDF con todos los KPIs y gráficas
3. El PDF se descargará automáticamente

---

## 📍 Puntos Negros

### ¿Qué son los Puntos Negros?

Los Puntos Negros son zonas geográficas donde se concentran eventos de inestabilidad. Te ayudan a identificar áreas problemáticas en las rutas.

### Elementos Principales

#### Mapa Interactivo

- **Clusters de Eventos:** Agrupaciones de eventos cercanos
- **Colores:**
  - 🔴 **Rojo:** Eventos graves
  - 🟠 **Naranja:** Eventos moderados
  - 🟡 **Amarillo:** Eventos leves

#### Ranking de Zonas Críticas

Lista ordenada de zonas con más eventos:

- **Total de Eventos:** Número total en la zona
- **Por Severidad:** Desglose grave/moderada/leve
- **Frecuencia:** Con qué frecuencia ocurren eventos

#### Estadísticas

- **Total de Clusters:** Número de zonas críticas identificadas
- **Total de Eventos:** Número total de eventos
- **Eventos por Severidad:** Desglose detallado

### Cómo Usar Puntos Negros

#### 1. Aplicar Filtros

**Filtros Globales:**
- Vehículos
- Rango de fechas

**Filtros Locales:**
- **Severidad:** Todos, Grave, Moderada, Leve
- **Rotativo:** Todos, ON, OFF
- **Dirección de Giro:** Todos, Derecha, Izquierda, Frontal
- **Tipo de Evento:** Todos, Curva, Frenada, Aceleración, Vuelco

#### 2. Explorar el Mapa

- **Hacer Zoom:** Usa la rueda del ratón o los controles
- **Click en Cluster:** Se expande para mostrar eventos individuales
- **Click en Ranking:** El mapa se centra en esa zona

#### 3. Ver Detalles de Eventos

- **Click en Cluster:** Ver lista de eventos
- **Click en Evento Individual:** Ver detalles completos
- **Popup en Mapa:** Información rápida

### Exportar Análisis

1. Haz clic en **"Exportar PDF"**
2. El PDF incluirá:
   - Mapa con clusters
   - Ranking de zonas
   - Estadísticas detalladas

---

## 🚗 Velocidad

### ¿Qué es el Análisis de Velocidad?

El Análisis de Velocidad te muestra todas las violaciones de límites de velocidad, clasificadas según la normativa DGT.

### Elementos Principales

#### Violaciones de Velocidad

Cada violación muestra:

- **Velocidad Registrada:** km/h
- **Límite de Velocidad:** km/h según tipo de vía
- **Exceso:** Diferencia en km/h
- **Clasificación DGT:**
  - 🔴 **Grave:** Exceso > 20 km/h
  - 🟠 **Moderada:** Exceso 10-20 km/h
  - 🟡 **Leve:** Exceso 1-10 km/h

#### Mapa con Trazas

- **Puntos Coloreados:** Cada violación en el mapa
- **Trazado de Ruta:** Ruta completa del vehículo
- **Colores según Severidad:** Rojo/Naranja/Amarillo

#### Ranking de Zonas Críticas

Tramos de carretera con mayor concentración de violaciones:

- **Total de Violaciones:** En ese tramo
- **Promedio de Exceso:** km/h promedio
- **Máximo Exceso:** km/h máximo

#### Estadísticas

- **Total de Violaciones:** Número total
- **Por Tipo:** Grave, Moderada, Leve
- **Con/Sin Rotativo:** Desglose
- **Velocidad Promedio:** km/h
- **Exceso Promedio:** km/h

### Cómo Usar Análisis de Velocidad

#### 1. Aplicar Filtros

**Filtros Globales:**
- Vehículos
- Rango de fechas

**Filtros Locales:**
- **Rotativo:** Todos, ON, OFF
- **Tipo de Violación:** Todos, Grave, Moderada, Leve
- **Tipo de Vía:** Todos, Autopista, Urbana, etc.

#### 2. Explorar Violaciones

- **Click en Punto del Mapa:** Ver detalles de violación
- **Click en Ranking:** Centrar mapa en zona crítica
- **Ver Popup:** Información rápida

#### 3. Interpretar Datos

- **Violaciones Graves:** Requieren atención inmediata
- **Zonas Críticas:** Tramos que requieren revisión
- **Con Rotativo:** Violaciones durante emergencias (pueden estar justificadas)

### Exportar Reporte

1. Haz clic en **"Exportar PDF"**
2. El PDF incluirá:
   - Mapa con violaciones
   - Ranking de zonas
   - Estadísticas detalladas
   - Análisis de tendencias

---

## 🗺️ Visor Operativo

### ¿Qué es el Visor Operativo?

El Visor Operativo te permite ver una sesión completa de un vehículo: su ruta GPS, eventos, y métricas operativas.

### Elementos Principales

#### Selector de Sesión

- **Vehículo:** Selecciona un vehículo
- **Fecha:** Selecciona el día
- **Sesión:** Selecciona la sesión del día

#### Mapa GPS

- **Ruta Completa:** Trazado de la ruta del vehículo
- **Eventos Marcados:** Eventos de estabilidad y velocidad
- **Marcadores:** Puntos importantes en la ruta

#### Timeline Interactivo

- **Navegación Temporal:** Desliza para ver diferentes momentos
- **Sincronización:** El mapa se actualiza según el tiempo seleccionado
- **Eventos Visibles:** Solo eventos en el tiempo seleccionado

#### Métricas Operativas

- **Duración Total:** Tiempo de la sesión
- **Distancia Recorrida:** km
- **Velocidad Promedio:** km/h
- **Velocidad Máxima:** km/h
- **Número de Eventos:** Total de eventos

### Cómo Usar el Visor Operativo

#### 1. Seleccionar Sesión

1. Selecciona un **vehículo** en el filtro
2. Selecciona una **fecha** en el filtro
3. Si hay múltiples sesiones, selecciona una de la lista

#### 2. Explorar la Ruta

- **Zoom en Mapa:** Para ver detalles
- **Click en Evento:** Ver detalles del evento
- **Navegar Timeline:** Desliza para ver diferentes momentos

#### 3. Interpretar Eventos

- **Eventos de Estabilidad:** Curvas, frenadas, aceleraciones
- **Violaciones de Velocidad:** Excesos de velocidad
- **Colores:** Según severidad (rojo/naranja/amarillo)

### Exportar Recorrido

1. Haz clic en **"Exportar Recorrido"**
2. El PDF incluirá:
   - Ruta completa en mapa
   - Eventos marcados
   - Métricas de sesión
   - Análisis de eventos

---

## 🎓 Formación

### Visor Operativo de Formación

El Visor Operativo de Formación es similar al del Dashboard, pero con funcionalidades adicionales para formación:

- **Reproducción Animada:** Ver la ruta en tiempo real
- **Controles de Velocidad:** Ajustar velocidad de reproducción
- **HUD 3D:** Visualización de estabilidad del vehículo
- **Timeline Avanzado:** Navegación más precisa

### Casos de Estudio

#### ¿Qué son los Casos de Estudio?

Los Casos de Estudio son sesiones guardadas para análisis y formación. Puedes categorizarlos como:

- **Buena Práctica:** Ejemplos de conducción correcta
- **Error Común:** Errores frecuentes a evitar
- **Caso Crítico:** Situaciones que requieren atención

#### Cómo Guardar un Caso

1. En el Visor Operativo, haz clic en **"Guardar como Caso de Estudio"**
2. Completa el formulario:
   - **Título:** Nombre del caso
   - **Descripción:** Explicación del caso
   - **Categoría:** Buena práctica / Error común / Caso crítico
   - **Tags:** Etiquetas para búsqueda
   - **Puntuación:** Calificación del caso
3. Haz clic en **"Guardar"**

#### Cómo Usar Casos

1. Ve a **"Casos de Estudio"**
2. Filtra por:
   - **Tipo:** Buena práctica / Error común / Caso crítico
   - **Tags:** Etiquetas específicas
   - **Favoritos:** Solo casos marcados
3. Haz clic en un caso para abrirlo en el visor

### Comparador de Sesiones

#### ¿Qué es el Comparador?

El Comparador te permite ver dos sesiones lado a lado para comparar:

- **Dos Mapas:** Uno para cada sesión
- **Comparación Estadística:** Tabla con diferencias
- **Sincronización Temporal:** Reproducir ambas al mismo tiempo

#### Cómo Usar el Comparador

1. Ve a **"Comparación"**
2. Selecciona **Sesión A:**
   - Vehículo
   - Fecha
   - Sesión
3. Selecciona **Sesión B:**
   - Vehículo
   - Fecha
   - Sesión
4. Haz clic en **"Comparar"**

#### Interpretar la Comparación

- **Diferencias Porcentuales:** Verde (mejor) / Rojo (peor)
- **Métricas Comparadas:** Duración, distancia, velocidad, eventos
- **Análisis Visual:** Ver ambas rutas en mapas separados

---

## 🎛️ Filtros Globales

### ¿Qué son los Filtros Globales?

Los Filtros Globales se aplican a todos los módulos. Cuando cambias un filtro, todos los módulos se actualizan automáticamente.

### Filtros Disponibles

#### Vehículos

- **Selección Múltiple:** Puedes seleccionar varios vehículos
- **Búsqueda:** Escribe para filtrar la lista
- **Todo:** Sin filtro de vehículos

#### Rango de Fechas

- **Fecha Inicio:** Primera fecha del rango
- **Fecha Fin:** Última fecha del rango
- **Presets Rápidos:**
  - **HOY:** Solo día actual
  - **ESTA SEMANA:** Últimos 7 días
  - **ESTE MES:** Últimos 30 días
  - **TODO:** Sin filtro de fecha

#### Otros Filtros

- **Rotativo:** Todos, ON, OFF
- **Severidad:** Grave, Moderada, Leve
- **Tipo de Vía:** Autopista, Urbana, etc.

### Plantillas Guardadas

Puedes guardar combinaciones de filtros como plantillas:

1. Configura los filtros como quieras
2. Haz clic en **"Guardar Plantilla"**
3. Dale un nombre
4. Úsala más tarde desde el menú de plantillas

---

## 📄 Exportación de Reportes

### Tipos de Reportes

#### Panel de Control

- **KPIs Ejecutivos:** Todos los KPIs principales
- **Gráficas de Tendencias:** Evolución temporal
- **Métricas Detalladas:** Desglose completo

#### Puntos Negros

- **Mapa de Clusters:** Visualización geográfica
- **Ranking de Zonas:** Lista ordenada
- **Estadísticas:** Análisis completo

#### Velocidad

- **Violaciones:** Lista completa
- **Mapa de Violaciones:** Visualización geográfica
- **Estadísticas:** Análisis detallado

#### Visor Operativo

- **Ruta Completa:** Mapa con ruta
- **Eventos:** Todos los eventos marcados
- **Métricas:** Estadísticas de sesión

#### Formación

- **Informe de Sesión:** Análisis completo
- **Comparación:** Comparación lado a lado
- **Caso de Estudio:** Documentación del caso

### Cómo Exportar

1. Navega al módulo que quieres exportar
2. Aplica los filtros deseados
3. Haz clic en **"Exportar PDF"**
4. Espera a que se genere el PDF
5. El PDF se descargará automáticamente

### Contenido de los PDFs

Todos los PDFs incluyen:

- **Portada:** Con título y fecha
- **Metadatos:** Información del reporte
- **Contenido Principal:** Datos y visualizaciones
- **Análisis:** Interpretación de datos
- **Recomendaciones:** Sugerencias basadas en datos

---

## 💡 Consejos y Mejores Prácticas

### Para Análisis Efectivo

1. **Usa Filtros Específicos:** Cuanto más específico, mejor el análisis
2. **Compara Períodos:** Usa diferentes rangos de fechas para ver tendencias
3. **Exporta Reportes:** Guarda PDFs para análisis posteriores
4. **Revisa Zonas Críticas:** Presta atención a Puntos Negros y Violaciones

### Para Formación

1. **Guarda Casos Interesantes:** No solo los negativos, también los positivos
2. **Usa Tags:** Organiza casos con etiquetas descriptivas
3. **Compara Sesiones:** Aprende de las diferencias entre buenas y malas prácticas
4. **Documenta:** Añade descripciones detalladas a los casos

---

## ❓ Preguntas Frecuentes

### ¿Por qué no veo datos?

- Verifica que los filtros estén correctamente configurados
- Asegúrate de que haya datos en el período seleccionado
- Comprueba que los vehículos seleccionados tengan sesiones

### ¿Cómo interpreto los colores?

- **Verde:** Valores normales o buenos
- **Amarillo:** Valores que requieren atención
- **Rojo:** Valores críticos

### ¿Puedo exportar múltiples módulos a la vez?

No, cada módulo se exporta por separado. Esto asegura que cada PDF tenga el contenido específico del módulo.

---

**Última actualización:** 2026-01-23
