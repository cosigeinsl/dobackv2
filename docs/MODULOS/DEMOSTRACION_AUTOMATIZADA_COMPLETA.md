# 🎬 Demostración Automatizada Completa - DobackSoft

## 📋 Descripción

Script de automatización que **navega, analiza y explica TODO** en las 5 pantallas principales del sistema, generando un análisis completo con explicaciones detalladas de cada elemento.

---

## 🎯 Qué Hace el Script Automáticamente

### **1. LOGIN**
- ✅ Navega a la pantalla de login
- ✅ Analiza y explica el panel informativo izquierdo
- ✅ Analiza y explica el formulario de acceso
- ✅ Realiza login automáticamente
- ✅ Genera explicaciones sobre qué ve el usuario y cómo funciona

### **2. KPIs EJECUTIVOS**
- ✅ Analiza **CADA KPI** visible en pantalla:
  - **Horas de Conducción:** Explica cómo se calcula (suma de intervalos GPS con velocidad >1 km/h usando Haversine)
  - **Kilómetros Recorridos:** Explica el cálculo (Haversine entre puntos GPS consecutivos, filtrado de saltos)
  - **Velocidad Promedio:** Explica cómo se calcula (km_total / horas_conducción)
  - **% Rotativo Activo:** Explica el cálculo (tiempo_rotativo / tiempo_fuera_parque * 100)
  - **Índice de Estabilidad:** Explica el SI (Stability Index) y calificaciones
  - **Claves Operacionales (0, 1, 2, 3, 5):** Explica qué significa cada clave y cómo se calcula
  - **Incidencias (Graves, Moderadas, Leves):** Explica cómo se clasifican por SI
- ✅ Analiza la **tabla de eventos por tipo** y explica cada tipo de evento
- ✅ Explica los **filtros globales** y cómo afectan a todos los módulos
- ✅ Explica el **botón de exportar PDF** y qué contiene el reporte

### **3. PUNTOS NEGROS**
- ✅ Analiza el **mapa de puntos negros**:
  - Explica qué representan los colores (rojo=grave, naranja=moderado, amarillo=leve)
  - Explica cómo se agrupan los puntos en clusters
  - Explica qué significa cada punto en el mapa
- ✅ Analiza los **filtros específicos** de puntos negros:
  - Gravedad, Rotativo, Frecuencia Mínima, Radio Cluster, Modo
  - Explica cómo cada filtro afecta lo que se muestra
- ✅ Analiza las **estadísticas** (Total Clusters, Total Eventos, Graves, Moderadas, Leves)
- ✅ Analiza el **ranking de zonas críticas**:
  - Explica cómo se ordena
  - Explica qué información muestra cada entrada
  - Explica cómo interpretar el ranking
- ✅ Explica **cómo se calculan los clusters** (clustering por proximidad geográfica)

### **4. VELOCIDAD**
- ✅ Analiza el **mapa de excesos de velocidad**:
  - Explica qué significan los colores (rojo=grave, naranja=moderado, amarillo=leve)
  - Explica qué información muestra cada punto al hacer clic
- ✅ Analiza las **estadísticas de velocidad**:
  - Total, Graves, Moderados, Leves
  - Con Rotativo, Exceso Promedio
  - Explica cómo se interpreta cada estadística
- ✅ Analiza los **filtros de velocidad**:
  - Rotativo, Clasificación, Tipo de Vía
  - Explica cómo cada filtro afecta los resultados
- ✅ Explica los **límites según normativa DGT**:
  - Límites por tipo de vía (urbana, interurbana, autopista)
  - Límites con/sin rotativo
  - Límites dentro del parque
- ✅ Explica **cómo se calcula el exceso**:
  - Exceso = Velocidad_Real - Límite_Permitido
  - Cómo se determina el límite según vía y estado del rotativo
- ✅ Analiza el **ranking de tramos con excesos**:
  - Explica qué información muestra
  - Explica cómo interpretar tramos problemáticos

### **5. SESIONES Y RECORRIDOS**
- ✅ Analiza el **mapa del recorrido diario**:
  - Explica qué representa la línea azul (ruta completa del día)
  - Explica los marcadores (verde=inicio, rojo=fin)
  - Explica los puntos de eventos (colores según severidad)
  - Explica cómo interactuar con el mapa
- ✅ Analiza el **resumen diario**:
  - **Distancia Total:** Explica cómo se suma de todas las sesiones usando Haversine
  - **Duración Total:** Explica cómo se suma de todas las sesiones
  - **Eventos Totales:** Explica cómo se cuentan de todas las sesiones
  - **Velocidad Promedio:** Explica cómo se calcula (distancia_total / (duración_total / 3600))
  - **Velocidad Máxima:** Explica que es el máximo de todas las sesiones
  - **Sesiones Incluidas:** Explica cuántas sesiones se agruparon
- ✅ Analiza el **informe diario**:
  - Explica qué muestra cada trayecto (salida, llegada, distancia, duración)
  - Explica los segmentos del trayecto (salida, llegada a emergencia, traslado, regreso, paradas)
  - Explica las estadísticas del día
- ✅ Analiza el **ranking de días completos**:
  - Explica los criterios de ordenación (eventos, distancia, duración, velocidad)
  - Explica cómo interpretar el ranking
  - Explica qué significa cada métrica en el ranking
- ✅ Explica los **botones de exportar**:
  - **EXPORTAR RECORRIDO:** Explica qué contiene el PDF (mapa, eventos, estadísticas, informe)
  - **REPORTES MES:** Explica cómo genera PDFs para todos los días del mes

---

## 📊 Explicaciones Generadas

Para cada elemento, el script genera explicaciones que incluyen:

### **Para Cada KPI:**
- ✅ **Qué es** (descripción clara y simple)
- ✅ **Cómo se calcula** (fórmula y método)
- ✅ **Qué significa** (interpretación práctica)
- ✅ **Valor actual** (lo que se ve en pantalla)
- ✅ **Unidad** (horas, km, %, etc.)

### **Para Cada Visualización:**
- ✅ **Qué se muestra** (descripción de lo visible)
- ✅ **Qué significan los colores/símbolos** (leyenda visual)
- ✅ **Cómo se interactúa** (clic, zoom, scroll)
- ✅ **Qué información aparece** (popups, ventanas, detalles)

### **Para Cada Reporte:**
- ✅ **Qué contiene** (todos los elementos del PDF)
- ✅ **Cómo se genera** (proceso automatizado)
- ✅ **Para qué sirve** (usos prácticos)

### **Para Cada Funcionalidad:**
- ✅ **Qué hace** (función principal)
- ✅ **Cómo se usa** (pasos del usuario)
- ✅ **Qué resultados da** (qué se ve después)

---

## 📁 Archivos Generados

### **1. Screenshots:**
```
temp/demo-screenshots/
├── 01-login-inicial.png
├── 01-login-panel-izquierdo.png
├── 01-login-formulario.png
├── 02-kpis-inicial.png
├── 02-kpis-columna-1.png
├── 02-kpis-columna-2.png
├── 02-kpis-columna-3.png
├── 02-kpis-tabla-eventos.png
├── 03-puntos-negros-mapa.png
├── 03-puntos-negros-ranking.png
├── 04-velocidad-mapa.png
├── 05-sesiones-mapa.png
└── ... (más screenshots)
```

### **2. Análisis Completo (Markdown):**
```
temp/demo-analysis/
└── analisis-completo-YYYY-MM-DD-HH-MM-SS.md
```

Este archivo contiene:
- ✅ Análisis completo de Login
- ✅ Análisis detallado de CADA KPI con cálculo y significado
- ✅ Análisis de Puntos Negros (mapa, filtros, ranking)
- ✅ Análisis de Velocidad (excesos, límites DGT, ranking)
- ✅ Análisis de Sesiones y Recorridos (resumen diario, visualización, informe)
- ✅ Resumen general del sistema

---

## 🚀 Uso

```bash
cd scripts/demo
npm install
node automated-demo-with-analysis.js
```

El script:
1. ✅ Abre el navegador automáticamente
2. ✅ Navega por cada pantalla
3. ✅ Analiza cada elemento visible
4. ✅ Genera explicaciones detalladas
5. ✅ Toma screenshots en cada paso
6. ✅ Guarda todo el análisis en un archivo Markdown

---

## 💡 Ejemplo de Explicación Generada

El script genera explicaciones como esta para cada KPI:

```markdown
### Horas de Conducción

**Valor:** 08:30:00

**Descripción:** 
Tiempo total que los vehículos han estado en movimiento durante el período seleccionado. Incluye tiempo en emergencias y servicios regulares.

**Cálculo:** 
Se calcula sumando todos los intervalos GPS donde la velocidad > 1 km/h y la distancia entre puntos es válida (usando fórmula Haversine). Solo se cuenta tiempo en movimiento real, no cuando el vehículo está parado. Se filtran saltos imposibles (>160 km/h o >10 km entre puntos consecutivos).

**Fecha de análisis:** 10/01/2025 14:30:00
```

---

## ✅ Checklist de Funcionalidades

El script analiza y explica:

### **Login:**
- [x] Panel informativo
- [x] Formulario de acceso
- [x] Proceso de login
- [x] Validación de credenciales

### **KPIs Ejecutivos:**
- [x] Filtros globales
- [x] Métricas Generales (5 KPIs)
- [x] Claves Operacionales (6 KPIs)
- [x] Incidencias de Estabilidad (4 KPIs)
- [x] Tabla de eventos por tipo
- [x] Botón de exportar PDF

### **Puntos Negros:**
- [x] Filtros específicos
- [x] Estadísticas (5 tarjetas)
- [x] Mapa de puntos negros
- [x] Clustering de eventos
- [x] Ranking de zonas críticas
- [x] Gráficas de distribución

### **Velocidad:**
- [x] Filtros de velocidad
- [x] Estadísticas de excesos (6 tarjetas)
- [x] Mapa de excesos
- [x] Clasificación según DGT
- [x] Límites por tipo de vía
- [x] Ranking de tramos

### **Sesiones y Recorridos:**
- [x] Filtros de sesiones
- [x] Ranking de días completos
- [x] Visualización del recorrido
- [x] Resumen diario (cálculo y significado)
- [x] Informe diario con trayectos
- [x] Estadísticas de la ruta
- [x] Botones de exportar

---

## 📚 Documentación Relacionada

- [Guía de Pantallas para Usuario](../MODULOS/GUIA_PANTALLAS_USUARIO.md)
- [Script de Demostración Manual](../MODULOS/SCRIPT_DEMOSTRACION_PANTALLAS.md)
- [README del Script](../scripts/demo/README.md)

---

**Última actualización:** $(date)


