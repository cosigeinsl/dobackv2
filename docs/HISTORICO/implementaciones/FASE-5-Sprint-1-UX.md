# FASE 5 – SPRINT 1: USABILIDAD VISUAL Y UX PROFESIONAL

**Fecha:** 1 de Diciembre 2025  
**Estado:** ✅ ANÁLISIS COMPLETADO - Pendiente de implementación

---

## OBJETIVO

Limpiar, unificar y profesionalizar la experiencia visual del Manager sin cambiar la lógica de negocio.

---

## 1. ANÁLISIS DE TEXTOS VISIBLES

### 1.1. Dashboard (KPIsTab)

#### Títulos y Subtítulos Detectados:

**Títulos principales:**
- "Métricas Generales" (línea 873)
- "Claves Operacionales" (línea 989)
- "Incidencias" (línea ~1100)

**KPIs individuales:**
- "Horas de Conducción" (línea 920)
- "Kilómetros Recorridos" (línea 939)
- "Velocidad Promedio" (línea 959)
- "Rotativo activo" (línea 155) - **INCONSISTENCIA: minúscula**
- "Incidencias detectadas" (línea 163) - **INCONSISTENCIA: minúscula**
- "Tiempo fuera de parque" (línea 171) - **INCONSISTENCIA: minúscula**

**Subtítulos:**
- "Tiempo efectivo frente al volante" (línea 141)
- "Distancia consolidada" (línea 149)
- "Uso de prioridad" (línea 157)
- "SI < 0.50" (línea 165) - **TÉCNICO: no claro para usuario**
- "Claves 2 + 5" (línea 173) - **TÉCNICO: no claro para usuario**

**Leyendas de gráficos:**
- "Críticos", "Moderados", "Leves" (línea 506)
- "Número de Eventos" (línea 508)

**Etiquetas de claves operacionales:**
- "Clave 0 · Taller" (línea 28)
- "Clave 1 · Parque" (línea 33)
- "Clave 2 · Emergencia en movimiento" (línea 38)
- "Clave 3 · Emergencia detenida" (línea 43)
- "Clave 5 · Fuera de parque sin rotativo" (línea 48)

#### Problemas Detectados:

1. **Inconsistencia en mayúsculas/minúsculas:**
   - "Horas de Conducción" vs "Rotativo activo" vs "Incidencias detectadas"
   - Algunos títulos en mayúscula, otros en minúscula

2. **Textos demasiado técnicos:**
   - "SI < 0.50" - Usuario no sabe qué es SI
   - "Claves 2 + 5" - Usuario no sabe qué significan las claves
   - "Distribución por Clave Operacional" - Término técnico

3. **Textos repetidos:**
   - "Clave X" aparece múltiples veces con diferentes formatos

4. **Falta de contexto:**
   - "Tiempo fuera de parque" - No explica qué significa
   - "Uso de prioridad" - No explica qué es el rotativo

---

### 1.2. Estados & Tiempos (EstadosYTiemposTab)

#### Títulos y Subtítulos Detectados:

**Títulos principales:**
- "Distribución Completa por Estado" (línea 429)
- "Evolución Temporal de Estados" (línea 453)
- "Distribución por Estado" (línea 470)
- "Evolución Temporal" (línea 481)
- "Resumen Ejecutivo" (línea 494)
- "Distribución de Estados" (línea 499)

**Etiquetas de estados:**
- "Clave 1 (Parque)" (línea 214)
- "Clave 0 (Taller)" (línea 215)
- "Clave 2 (Emergencia)" (línea 216)
- "Clave 3 (Siniestro)" (línea 217)
- "Clave 5 (Fuera Parque sin Rotativo)" (línea 218)
- "Sin Datos" (línea 219)
- "Otro" (línea 220)

**Leyendas de gráficos:**
- "Parque" (línea 266)
- "Taller" (línea 271)
- "Emergencia" (línea 276)
- "Incendio" (línea 281)
- "Fuera Parque sin Rotativo" (línea 286)

**Tabs:**
- "Resumen Estados" (línea 642)
- "Timeline Detallado" (línea 643)

**Tarjetas de resumen:**
- "Emergencias Atendidas" (línea 380)
- "Tiempo Promedio en Incidencia" (línea 388)
- "Total de Sesiones" (línea 396)
- "Duración Total" (línea 404)

#### Problemas Detectados:

1. **Inconsistencia en nombres de estados:**
   - "Clave 3 (Siniestro)" vs "Incendio" en leyendas
   - "Clave 5 (Fuera Parque sin Rotativo)" vs "Fuera Parque sin Rotativo" en leyendas

2. **Textos repetidos:**
   - "Distribución por Estado" aparece 2 veces con diferentes contextos
   - "Evolución Temporal" aparece 2 veces

3. **Términos técnicos:**
   - "Timeline Detallado" - Mejor: "Cronología Detallada"
   - "Tiempo Promedio en Incidencia" - Mejor: "Tiempo Promedio por Emergencia"

4. **Falta de claridad:**
   - "Sin Datos" - No explica por qué no hay datos
   - "Otro" - No explica qué incluye

---

### 1.3. Puntos Negros (BlackSpotsTab)

#### Títulos y Subtítulos Detectados:

**Títulos principales:**
- "Mapa de Calor - Puntos Negros" (línea 1306)
- "Ranking de Zonas Críticas" (línea 1368)
- "Incidencias {Graves/Moderadas/Leves}" (línea 1448)

**Etiquetas de filtros:**
- "Gravedad" (línea 1133)
- "Rotativo" (línea 1154)
- "Frec. Mín:" (línea 1175) - **ABREVIACIÓN: no clara**
- "Radio:" (línea 1191)
- "Modo" (línea 1208)
- "Clusters" (línea 1215)
- "Individuales" (línea 1221)

**Estadísticas:**
- "Total Eventos" (línea 1251)
- "Graves" (línea 1261)
- "Moderadas" (línea 1275)
- "Leves" (línea 1289)

**Leyendas de mapa:**
- "Graves" (línea 1313)
- "Moderadas" (línea 1317)
- "Leves" (línea 1321)

**Etiquetas de ranking:**
- "Total eventos:" (línea 1415)
- "Coordenadas:" (línea 1493)
- "Frecuencia:" (línea 1489)

**KPIs en PDF:**
- "Zonas Criticas Identificadas" (línea 608) - **ERROR: "Criticas" sin tilde**
- "Total de Eventos Registrados" (línea 614)
- "Zonas con Eventos Graves" (línea 620)
- "Promedio Eventos por Zona" (línea 626)

#### Problemas Detectados:

1. **Errores ortográficos:**
   - "Zonas Criticas Identificadas" → "Zonas Críticas Identificadas"
   - "Criticas" → "Críticas"

2. **Abreviaciones no claras:**
   - "Frec. Mín:" → "Frecuencia Mínima:"
   - "Radio:" → "Radio de Agrupación:"

3. **Inconsistencia en mayúsculas:**
   - "Total Eventos" vs "Total de Eventos Registrados"
   - "Graves" vs "Zonas con Eventos Graves"

4. **Términos técnicos:**
   - "Clusters" → "Agrupaciones"
   - "Individuales" → "Eventos Individuales"

5. **Falta de contexto:**
   - "Modo" - No explica qué hace cada modo
   - "Radio" - No explica qué es el radio de agrupación

---

### 1.4. Velocidad (SpeedAnalysisTab)

#### Títulos y Subtítulos Detectados:

**Títulos principales:**
- "Mapa de Velocidad - Clasificación DGT" (línea 1001)
- "Ranking de Tramos con Excesos" (línea 1087)

**Etiquetas de filtros:**
- "Rotativo" (línea 858)
- "Clasificación" (línea 879)
- "Tipo de Vía" (línea 900)

**Estadísticas:**
- "Total" (línea 922)
- "Graves" (línea 934)
- "Moderados" (línea 952) - **INCONSISTENCIA: "Moderados" vs "Moderadas"**
- "Leves" (línea 970)
- "Con Rotativo" (línea 981)
- "Exceso Promedio" (línea 987)

**Leyendas de mapa:**
- "Graves (exceso >20 km/h)" (línea 1008)
- "Leves (exceso 1-20 km/h)" (línea 1012)
- "Moderados" (línea 1016)

**Subtítulos de estadísticas:**
- "Exceso >20 km/h" (línea 941)
- "Exceso 10-20 km/h" (línea 959)
- "Exceso 1-10 km/h" (línea 977)
- "Emergencias" (línea 983)
- "km/h" (línea 989)

**KPIs en PDF:**
- "Total Excesos Detectados" (línea 528)
- "Excesos Graves (>20 km/h)" (línea 534)
- "Excesos Moderados (10-20 km/h)" (línea 540)
- "Excesos Leves (1-10 km/h)" (línea 546)
- "Exceso Promedio" (línea 552)
- "Excesos con Rotativo Encendido" (línea 559)

#### Problemas Detectados:

1. **Inconsistencia en género:**
   - "Moderados" vs "Moderadas" (en otros tabs se usa "Moderadas")
   - "Graves" vs "Leves" (ambos plurales, pero "Moderados" es diferente)

2. **Inconsistencia en formato:**
   - "Exceso >20 km/h" vs "Exceso 10-20 km/h" vs "Exceso 1-10 km/h"
   - Algunos con ">", otros con rangos

3. **Textos repetidos:**
   - "Exceso" aparece múltiples veces con diferentes formatos
   - "Graves", "Moderados", "Leves" aparecen en múltiples lugares

4. **Falta de claridad:**
   - "Clasificación DGT" - No explica qué es DGT
   - "Tramos con Excesos" - No explica qué es un tramo

5. **Inconsistencia en unidades:**
   - Algunos lugares usan "km/h", otros solo "km/h" sin contexto

---

### 1.5. Sesiones y Recorridos (SessionsAndRoutesView)

#### Títulos y Subtítulos Detectados:

**Títulos principales:**
- "Trayecto {N} · {Vehículo}" (línea 1388)

**Etiquetas de segmentos:**
- "Salida" (línea 1351)
- "Llegada a emergencia" (línea 1353)
- "Traslado a otra emergencia" (línea 1355)
- "Regreso al parque" (línea 1357)
- "Parada" (línea 1359)
- "Segmento" (línea 1361)

**Etiquetas de información:**
- "Ubicación desconocida" (línea 1367)

#### Problemas Detectados:

1. **Falta de títulos principales:**
   - No hay título claro de la pestaña
   - Solo aparece "Trayecto" en cada elemento

2. **Inconsistencia en formato:**
   - "Trayecto {N} · {Vehículo}" - Formato poco estándar
   - Falta de separación visual clara

3. **Términos técnicos:**
   - "Segmento" - No explica qué es un segmento

---

## 2. PROPUESTA DE VERSIÓN ARMONIZADA

### 2.1. Títulos y Subtítulos por Pestaña

#### Dashboard (KPIsTab)

**Título principal:**
- "Panel de Control"

**Subtítulo:**
- "Métricas operativas y análisis de la flota"

**KPIs individuales (estandarizados):**
- "Horas de Conducción" → "Horas de Conducción"
- "Kilómetros Recorridos" → "Kilómetros Recorridos"
- "Velocidad Promedio" → "Velocidad Promedio"
- "Rotativo activo" → "Tiempo con Rotativo"
- "Incidencias detectadas" → "Incidencias Detectadas"
- "Tiempo fuera de parque" → "Tiempo Fuera de Parque"

**Subtítulos de KPIs (estandarizados):**
- "Tiempo efectivo frente al volante" → "Tiempo total de conducción"
- "Distancia consolidada" → "Distancia total recorrida"
- "Uso de prioridad" → "Porcentaje de tiempo con rotativo activo"
- "SI < 0.50" → "Eventos de inestabilidad detectados"
- "Claves 2 + 5" → "Tiempo en operaciones fuera de base"

**Secciones:**
- "Métricas Generales" → "Métricas Generales" ✅
- "Claves Operacionales" → "Estados Operacionales"
- "Incidencias" → "Análisis de Incidencias"

---

#### Estados & Tiempos (EstadosYTiemposTab)

**Título principal:**
- "Estados y Tiempos Operacionales"

**Subtítulo:**
- "Distribución temporal de estados operacionales de la flota"

**Tabs:**
- "Resumen Estados" → "Resumen de Estados"
- "Timeline Detallado" → "Cronología Detallada"

**Tarjetas de resumen:**
- "Emergencias Atendidas" → "Emergencias Atendidas" ✅
- "Tiempo Promedio en Incidencia" → "Tiempo Promedio por Emergencia"
- "Total de Sesiones" → "Total de Sesiones" ✅
- "Duración Total" → "Duración Total" ✅

**Gráficos:**
- "Distribución Completa por Estado" → "Distribución por Estado Operacional"
- "Evolución Temporal de Estados" → "Evolución Temporal de Estados" ✅

---

#### Puntos Negros (BlackSpotsTab)

**Título principal:**
- "Análisis de Puntos Negros"

**Subtítulo:**
- "Zonas críticas con alta concentración de eventos de inestabilidad"

**Filtros (estandarizados):**
- "Gravedad" → "Severidad"
- "Rotativo" → "Rotativo" ✅
- "Frec. Mín:" → "Frecuencia Mínima:"
- "Radio:" → "Radio de Agrupación:"
- "Modo" → "Modo de Visualización"
- "Clusters" → "Agrupaciones"
- "Individuales" → "Eventos Individuales"

**Estadísticas (estandarizadas):**
- "Total Eventos" → "Total de Eventos"
- "Graves" → "Graves" ✅
- "Moderadas" → "Moderadas" ✅
- "Leves" → "Leves" ✅

**Secciones:**
- "Mapa de Calor - Puntos Negros" → "Mapa de Puntos Negros"
- "Ranking de Zonas Críticas" → "Ranking de Zonas Críticas" ✅

---

#### Velocidad (SpeedAnalysisTab)

**Título principal:**
- "Análisis de Velocidad"

**Subtítulo:**
- "Excesos de velocidad y clasificación según normativa DGT"

**Filtros (estandarizados):**
- "Rotativo" → "Rotativo" ✅
- "Clasificación" → "Severidad"
- "Tipo de Vía" → "Tipo de Vía" ✅

**Estadísticas (estandarizadas):**
- "Total" → "Total de Excesos"
- "Graves" → "Graves" ✅
- "Moderados" → "Moderadas" (corregir género)
- "Leves" → "Leves" ✅
- "Con Rotativo" → "Con Rotativo" ✅
- "Exceso Promedio" → "Exceso Promedio" ✅

**Secciones:**
- "Mapa de Velocidad - Clasificación DGT" → "Mapa de Excesos de Velocidad"
- "Ranking de Tramos con Excesos" → "Ranking de Tramos Críticos"

---

#### Sesiones y Recorridos (SessionsAndRoutesView)

**Título principal:**
- "Sesiones y Recorridos"

**Subtítulo:**
- "Historial de sesiones y rutas de la flota"

**Etiquetas de segmentos (estandarizadas):**
- "Salida" → "Salida" ✅
- "Llegada a emergencia" → "Llegada a Emergencia"
- "Traslado a otra emergencia" → "Traslado a Otra Emergencia"
- "Regreso al parque" → "Regreso al Parque"
- "Parada" → "Parada" ✅
- "Segmento" → "Segmento de Ruta"

---

### 2.2. Formato Estándar para Severidad

**Estándar propuesto:**
- **Grave** (siempre con mayúscula inicial)
- **Moderada** (siempre con mayúscula inicial, género femenino)
- **Leve** (siempre con mayúscula inicial)

**Colores estándar:**
- Grave: Rojo (#EF4444 / red-500)
- Moderada: Naranja (#F97316 / orange-500)
- Leve: Verde (#22C55E / green-500)

**Badges estándar:**
- Formato: `{Severidad}` (ej: "Grave", "Moderada", "Leve")
- Siempre con mayúscula inicial
- Sin emojis en badges (solo en leyendas opcionales)

---

### 2.3. Formato Estándar para Estados Operacionales

**Estándar propuesto:**
- **Clave 0: Taller**
- **Clave 1: Parque**
- **Clave 2: Emergencia en Movimiento**
- **Clave 3: Emergencia Detenida**
- **Clave 5: Fuera de Parque sin Rotativo**

**Formato corto (para gráficos):**
- "Taller"
- "Parque"
- "Emergencia"
- "Siniestro" (para Clave 3)
- "Fuera Parque"

---

### 2.4. Formato Estándar para Etiquetas de Métricas

**Tiempo:**
- Formato: `HH:MM:SS` (ej: "01:35:00")
- Formato corto: `Xh Ym` (ej: "1h 35m")
- Siempre con unidad visible

**Distancia:**
- Formato: `X.XX km` si >= 1000 m
- Formato: `XXX m` si < 1000 m
- Siempre con unidad visible

**Porcentaje:**
- Formato: `XX.X %` (ej: "74.5 %")
- Siempre con espacio antes del símbolo %
- Un decimal por defecto

**Velocidad:**
- Formato: `XXX km/h` (ej: "85 km/h")
- Siempre con unidad visible

**Exceso de velocidad:**
- Formato: `+XX km/h` (ej: "+15 km/h")
- Siempre con signo "+" para excesos

---

## 3. ANÁLISIS DE LAYOUT

### 3.1. Dashboard (KPIsTab)

#### Problemas Detectados:

1. **Padding inconsistente:**
   - Grid principal: `padding: ${theme.spacing(2)} ${theme.spacing(2)} 0 ${theme.spacing(2)}` (línea 854)
   - Cards internas: `p-4` (línea 877)
   - Headers de secciones: `px-4 py-3` (línea 865)

2. **Espaciado entre secciones:**
   - Gap del grid: `theme.spacing(2.5)` (línea 854)
   - No hay separación visual clara entre columnas

3. **Bordes inconsistentes:**
   - Cards principales: `border: '1px solid rgba(14, 165, 233, 0.3)'` (línea 861)
   - No hay bordes en KPICard individuales

4. **Altura de gráficos:**
   - No se especifica altura fija para gráficos
   - Pueden variar según contenido

5. **Títulos de gráficos:**
   - Algunos gráficos no tienen título visible
   - Solo aparecen en tooltips

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`

**Líneas problemáticas:**
- Línea 854: Padding inconsistente
- Línea 861: Borde con opacidad (poco visible)
- Línea 877: Padding interno de cards
- Línea 865: Header sin borde inferior

---

### 3.2. Estados & Tiempos (EstadosYTiemposTab)

#### Problemas Detectados:

1. **Cards sin padding consistente:**
   - Cards de gráficos: `CardContent` sin padding explícito (línea 602)
   - Cards de resumen: `CardContent` con padding por defecto (línea 660)

2. **Altura fija de gráficos:**
   - Gráfico de pastel: `height: 400` (línea 602)
   - Gráfico de barras: `height: 400` (línea 616)
   - Box interno: `height: 340` (línea 621)
   - Puede causar scroll innecesario

3. **Tabs sin borde:**
   - Tabs container: `Card` sin borde visible (línea 640)
   - No hay separación visual clara entre tabs

4. **Espaciado entre cards:**
   - Grid: `spacing={2}` (línea 650)
   - Puede ser insuficiente en pantallas grandes

5. **Timeline sin padding:**
   - TabPanel: `height: 400, overflow: 'auto'` (línea 691)
   - No hay padding interno

**Archivo:** `frontend/src/components/Dashboard/EstadosYTiemposTab.tsx`

**Líneas problemáticas:**
- Línea 602: Card sin padding explícito
- Línea 640: Card sin borde visible
- Línea 691: TabPanel sin padding
- Línea 650: Espaciado insuficiente

---

### 3.3. Puntos Negros (BlackSpotsTab)

#### Problemas Detectados:

1. **Padding inconsistente:**
   - Contenedor principal: `padding: '24px 0'` (línea 1126)
   - Filtros: `p-2` (línea 1128)
   - Cards de estadísticas: `p-4` (línea 1250)
   - Mapa: `p-4` (línea 1302)
   - Ranking: `p-4` (línea 1366)

2. **Bordes inconsistentes:**
   - Filtros: `border border-blue-300` (línea 1128)
   - Cards de estadísticas: `border-2 border-{color}-300` (línea 1250)
   - Mapa: `border border-slate-200` (línea 1302)
   - Ranking: `border border-slate-200` (línea 1366)

3. **Headers sin separación:**
   - Headers de secciones: `padding: '12px'` (línea 1303)
   - No hay borde inferior para separar del contenido

4. **Espaciado entre elementos:**
   - Grid de estadísticas: `gap-4` (línea 1249)
   - Grid de mapa/ranking: `gap-4` (línea 1298)
   - Puede ser insuficiente

5. **Altura de mapa:**
   - Mapa: `h-[500px]` (línea 1327)
   - Puede ser demasiado pequeño en pantallas grandes

**Archivo:** `frontend/src/components/stability/BlackSpotsTab.tsx`

**Líneas problemáticas:**
- Línea 1126: Padding inconsistente
- Línea 1303: Header sin borde inferior
- Línea 1327: Altura de mapa fija
- Línea 1249: Espaciado insuficiente

---

### 3.4. Velocidad (SpeedAnalysisTab)

#### Problemas Detectados:

1. **Padding inconsistente:**
   - Contenedor principal: `padding: '24px 0'` (línea 847)
   - Filtros: `p-2` (línea 853)
   - Cards de estadísticas: `p-4` (línea 920)
   - Mapa: `p-6` (línea 997)
   - Ranking: `p-4` (línea 1085)

2. **Bordes inconsistentes:**
   - Filtros: `border border-blue-300` (línea 853)
   - Cards de estadísticas: `border-2 border-{color}-300` (línea 920)
   - Mapa: `border border-slate-200` (línea 997)
   - Ranking: `border border-slate-200` (línea 1085)

3. **Headers sin separación:**
   - Headers de secciones: `padding: '12px'` (línea 998)
   - No hay borde inferior para separar del contenido

4. **Espaciado entre elementos:**
   - Grid de estadísticas: `gap-4` (línea 920)
   - Grid de mapa/ranking: `gap-6` (línea 994)
   - Inconsistente entre secciones

5. **Altura de mapa:**
   - Mapa: `h-[600px]` (línea 1022)
   - Diferente a Puntos Negros (500px)

**Archivo:** `frontend/src/components/speed/SpeedAnalysisTab.tsx`

**Líneas problemáticas:**
- Línea 847: Padding inconsistente
- Línea 998: Header sin borde inferior
- Línea 1022: Altura de mapa diferente a otros tabs
- Línea 994: Espaciado inconsistente

---

## 4. PROPUESTAS DE AJUSTES VISUALES

### 4.1. Reducción de Ruido Visual

#### Propuestas:

1. **Unificar colores de fondo:**
   - Todas las cards: `#ffffff` (blanco)
   - Headers de secciones: `#1e3a8a` (azul oscuro) - Ya implementado ✅
   - Fondo principal: `#ffffff` (blanco) - Ya implementado ✅

2. **Eliminar bordes innecesarios:**
   - Mantener solo bordes en cards principales
   - Eliminar bordes en elementos internos (KPICard, etc.)

3. **Simplificar sombras:**
   - Cards principales: `shadow-md` (ya implementado ✅)
   - Eliminar sombras en elementos internos

4. **Unificar opacidades:**
   - Bordes: `rgba(14, 165, 233, 0.3)` → `rgba(14, 165, 233, 0.2)` (más sutil)
   - Fondos de cards: Eliminar opacidades, usar colores sólidos

---

### 4.2. Mejor Separación de Secciones

#### Propuestas:

1. **Usar Stack/Divider de MUI:**
   ```tsx
   <Stack spacing={3}>
     <Divider />
     <Section1 />
     <Divider />
     <Section2 />
   </Stack>
   ```

2. **Añadir separadores visuales:**
   - Entre secciones principales: `border-t border-slate-200` con `mt-4 pt-4`
   - Entre subsecciones: `border-t border-slate-100` con `mt-2 pt-2`

3. **Espaciado consistente:**
   - Entre secciones principales: `24px` (1.5rem)
   - Entre subsecciones: `16px` (1rem)
   - Entre elementos: `8px` (0.5rem)

---

### 4.3. Mejor Uso de Cards

#### Propuestas:

1. **Estandarizar padding de cards:**
   - Cards principales: `p-6` (24px)
   - Cards secundarias: `p-4` (16px)
   - Cards pequeñas: `p-3` (12px)

2. **Estandarizar bordes:**
   - Cards principales: `border border-slate-200`
   - Cards con énfasis: `border-2 border-blue-300`
   - Cards de estadísticas: `border-2 border-{color}-300`

3. **Estandarizar sombras:**
   - Cards principales: `shadow-md`
   - Cards hover: `shadow-lg` (en hover)
   - Cards de estadísticas: `shadow-sm`

4. **Headers de cards:**
   - Padding: `px-6 py-4` (24px horizontal, 16px vertical)
   - Borde inferior: `border-b border-slate-200`
   - Fondo: `#1e3a8a` (azul oscuro) con texto blanco

---

### 4.4. Mejor Uso de Badges

#### Propuestas:

1. **Estandarizar badges de severidad:**
   ```tsx
   <Chip 
     label="Grave" 
     color="error" 
     size="small"
     sx={{ fontWeight: 600 }}
   />
   ```

2. **Estandarizar badges de estados:**
   ```tsx
   <Chip 
     label="Clave 2: Emergencia" 
     color="info" 
     size="small"
   />
   ```

3. **Eliminar emojis de badges:**
   - Usar solo texto y colores
   - Emojis solo en leyendas opcionales

---

### 4.5. Mejor Orden de KPIs

#### Propuestas:

1. **Orden lógico:**
   - Primero: Métricas de actividad (horas, km, velocidad)
   - Segundo: Métricas operacionales (rotativo, estados)
   - Tercero: Métricas de incidencias (eventos, severidad)

2. **Agrupación visual:**
   - Usar Cards con headers para agrupar KPIs relacionados
   - Separar con Divider entre grupos

3. **Priorización visual:**
   - KPIs más importantes: Cards más grandes
   - KPIs secundarios: Cards más pequeñas

---

### 4.6. Mejor Consistencia en Tooltips

#### Propuestas:

1. **Estandarizar tooltips:**
   - Formato: `{Métrica}: {Valor} {Unidad}`
   - Ejemplo: "Horas de Conducción: 01:35:00"
   - Ejemplo: "Kilómetros Recorridos: 125.5 km"

2. **Tooltips en gráficos:**
   - Formato: `{Label}: {Value} {Unit}`
   - Ejemplo: "Parque: 2.5 horas"
   - Ejemplo: "Graves: 15 eventos"

3. **Tooltips en mapas:**
   - Formato: `{Ubicación}\n{Detalles}`
   - Ejemplo: "Calle Mayor, 123\n15 eventos graves"

---

## 5. RESUMEN DE PROBLEMAS POR ARCHIVO

### 5.1. `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`

**Problemas de texto:**
- Línea 155: "Rotativo activo" → "Tiempo con Rotativo"
- Línea 163: "Incidencias detectadas" → "Incidencias Detectadas"
- Línea 165: "SI < 0.50" → "Eventos de inestabilidad detectados"
- Línea 173: "Claves 2 + 5" → "Tiempo en operaciones fuera de base"

**Problemas de layout:**
- Línea 854: Padding inconsistente
- Línea 861: Borde con opacidad (poco visible)
- Línea 877: Padding interno de cards
- Línea 865: Header sin borde inferior

---

### 5.2. `frontend/src/components/Dashboard/EstadosYTiemposTab.tsx`

**Problemas de texto:**
- Línea 643: "Timeline Detallado" → "Cronología Detallada"
- Línea 388: "Tiempo Promedio en Incidencia" → "Tiempo Promedio por Emergencia"
- Línea 217: "Clave 3 (Siniestro)" → "Clave 3: Emergencia Detenida"

**Problemas de layout:**
- Línea 602: Card sin padding explícito
- Línea 640: Card sin borde visible
- Línea 691: TabPanel sin padding
- Línea 650: Espaciado insuficiente

---

### 5.3. `frontend/src/components/stability/BlackSpotsTab.tsx`

**Problemas de texto:**
- Línea 608: "Zonas Criticas Identificadas" → "Zonas Críticas Identificadas" (error ortográfico)
- Línea 1175: "Frec. Mín:" → "Frecuencia Mínima:"
- Línea 1191: "Radio:" → "Radio de Agrupación:"
- Línea 1215: "Clusters" → "Agrupaciones"
- Línea 1221: "Individuales" → "Eventos Individuales"

**Problemas de layout:**
- Línea 1126: Padding inconsistente
- Línea 1303: Header sin borde inferior
- Línea 1327: Altura de mapa fija
- Línea 1249: Espaciado insuficiente

---

### 5.4. `frontend/src/components/speed/SpeedAnalysisTab.tsx`

**Problemas de texto:**
- Línea 952: "Moderados" → "Moderadas" (corregir género)
- Línea 1001: "Mapa de Velocidad - Clasificación DGT" → "Mapa de Excesos de Velocidad"
- Línea 1008: "Leves (exceso 1-20 km/h)" → "Leves (exceso 1-10 km/h)" (error en rango)
- Línea 1016: "Moderados" → "Moderadas" (corregir género)

**Problemas de layout:**
- Línea 847: Padding inconsistente
- Línea 998: Header sin borde inferior
- Línea 1022: Altura de mapa diferente a otros tabs
- Línea 994: Espaciado inconsistente

---

### 5.5. `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

**Problemas de texto:**
- Línea 1388: "Trayecto {N} · {Vehículo}" → "Trayecto {N}: {Vehículo}"
- Línea 1353: "Llegada a emergencia" → "Llegada a Emergencia"
- Línea 1355: "Traslado a otra emergencia" → "Traslado a Otra Emergencia"
- Línea 1357: "Regreso al parque" → "Regreso al Parque"
- Línea 1361: "Segmento" → "Segmento de Ruta"

**Problemas de layout:**
- Falta título principal de la pestaña
- Falta separación visual entre trayectos
- Falta padding consistente en cards de trayectos

---

## 6. LISTA DE PROPUESTAS DE MEJORA POR ARCHIVO

### 6.1. `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`

**Propuestas de texto:**
1. Estandarizar títulos de KPIs a mayúscula inicial
2. Reemplazar "SI < 0.50" por texto descriptivo
3. Reemplazar "Claves 2 + 5" por texto descriptivo
4. Unificar formato de subtítulos

**Propuestas de layout:**
1. Estandarizar padding a `p-6` en cards principales
2. Añadir borde inferior en headers de secciones
3. Unificar espaciado entre elementos a `gap-4`
4. Añadir títulos visibles a gráficos

---

### 6.2. `frontend/src/components/Dashboard/EstadosYTiemposTab.tsx`

**Propuestas de texto:**
1. Cambiar "Timeline Detallado" a "Cronología Detallada"
2. Cambiar "Tiempo Promedio en Incidencia" a "Tiempo Promedio por Emergencia"
3. Estandarizar nombres de estados operacionales

**Propuestas de layout:**
1. Añadir padding explícito a cards de gráficos
2. Añadir borde visible a Card de tabs
3. Añadir padding a TabPanel
4. Aumentar espaciado entre cards a `spacing={3}`

---

### 6.3. `frontend/src/components/stability/BlackSpotsTab.tsx`

**Propuestas de texto:**
1. Corregir "Criticas" → "Críticas"
2. Cambiar "Frec. Mín:" a "Frecuencia Mínima:"
3. Cambiar "Radio:" a "Radio de Agrupación:"
4. Cambiar "Clusters" a "Agrupaciones"
5. Cambiar "Individuales" a "Eventos Individuales"

**Propuestas de layout:**
1. Estandarizar padding a `p-6` en cards principales
2. Añadir borde inferior en headers de secciones
3. Hacer altura de mapa responsive (min-height: 500px)
4. Aumentar espaciado entre elementos a `gap-6`

---

### 6.4. `frontend/src/components/speed/SpeedAnalysisTab.tsx`

**Propuestas de texto:**
1. Corregir "Moderados" → "Moderadas" (género)
2. Cambiar "Mapa de Velocidad - Clasificación DGT" a "Mapa de Excesos de Velocidad"
3. Corregir rango "Leves (exceso 1-20 km/h)" a "Leves (exceso 1-10 km/h)"

**Propuestas de layout:**
1. Estandarizar padding a `p-6` en cards principales
2. Añadir borde inferior en headers de secciones
3. Unificar altura de mapa a `min-height: 500px` (responsive)
4. Unificar espaciado entre elementos a `gap-6`

---

### 6.5. `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

**Propuestas de texto:**
1. Añadir título principal "Sesiones y Recorridos"
2. Cambiar formato "Trayecto {N} · {Vehículo}" a "Trayecto {N}: {Vehículo}"
3. Estandarizar mayúsculas en etiquetas de segmentos

**Propuestas de layout:**
1. Añadir padding consistente en cards de trayectos
2. Añadir separación visual entre trayectos (Divider)
3. Añadir borde y sombra a cards de trayectos

---

## 7. ESTADO FINAL

✅ **ANÁLISIS COMPLETADO**

- ✅ Todos los textos visibles analizados
- ✅ Problemas de consistencia identificados
- ✅ Propuestas de mejora documentadas
- ✅ Problemas de layout identificados
- ✅ Propuestas de ajustes visuales documentadas

**Próximo paso:** Implementación de mejoras (FASE 5 - Sprint 2)

---

## 8. NOTAS ADICIONALES

### 8.1. Consideraciones de Accesibilidad

- Todos los títulos deben tener `aria-label` apropiado
- Tooltips deben ser accesibles por teclado
- Colores de severidad deben tener contraste suficiente (WCAG AA)

### 8.2. Consideraciones de Responsive

- Padding debe adaptarse a pantallas pequeñas
- Grids deben colapsar a una columna en móviles
- Mapas deben tener altura mínima pero ser responsive

### 8.3. Consideraciones de Performance

- Gráficos deben tener `maintainAspectRatio: false` para evitar re-renders
- Mapas deben usar lazy loading cuando sea posible
- Tooltips deben renderizarse solo al hover

---

**Documento generado:** 1 de Diciembre 2025  
**Autor:** Análisis automatizado FASE 5 - Sprint 1

