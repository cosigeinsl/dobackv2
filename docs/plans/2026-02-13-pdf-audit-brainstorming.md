# Brainstorming: Auditoría y Mejoras del Sistema de PDFs

**Fecha:** 2026-02-13  
**Objetivo:** Revisar todas las páginas y los PDFs que genera cada una para identificar deficiencias y mejoras.

---

## 1. ESTADO ACTUAL (Auditoría)

### 1.1 Páginas con PDF funcional

| Página | Ruta | Componente | Método PDF | Contenido típico |
|--------|------|------------|------------|------------------|
| Panel de Control | `/dashboard`, `/dashboard/panel` | KPIsTab | generateEnhancedTabPDF | KPIs, claves operacionales, incidencias, gráficas |
| Estados y Tiempos | `/dashboard/estados-tiempos` | EstadosYTiemposTab | generateEnhancedTabPDF | Distribución claves, gráficas temporales |
| Puntos Negros | `/dashboard/puntos-negros` | BlackSpotsTab | generateEnhancedTabPDF | Ranking clusters, estadísticas, gráficas pastel/barras |
| Velocidad | `/dashboard/velocidad` | SpeedAnalysisTab | generateEnhancedTabPDF | Violaciones, severidad, tablas geocodificadas |
| Visor Operativo | `/dashboard/visor-operativo`, `/formacion/visor*` | SessionsAndRoutesView | useRouteExportFunction → generateRouteReport | Mapa, eventos, ruta, análisis sesión/día |
| Comparador | `/formacion/comparador` | ComparisonPage | generateReport('comparison', ...) backend | Comparación sesión A vs B vía API |
| Casos de Estudio | `/formacion/casos` | CasosEstudioPage | generateEnhancedTabPDF | KPIs biblioteca, tabla casos, narrativa |
| Geocercas | *(vía useDashboardExport tab 6)* | GeofencesReportTab | generateEnhancedTabPDF | KPIs geocercas, eventos, mapas |

### 1.2 Páginas SIN PDF o con deficiencias (CORREGIDO 2026-02-13)

| Página | Ruta | Componente | Estado |
|--------|------|------------|--------|
| **Sesiones (vista simple)** | `/dashboard/sesiones` | SessionsSimpleView | ✅ PDF añadido (useRouteExportFunction) |
| **Tendencias** | `/dashboard/tendencias` | TrendsTab | ✅ PDF añadido (generateEnhancedTabPDF) |
| Documentación KPIs | `/dashboard/documentacion-kpis` | KPIDocumentationTab | No aparece en rutas actuales; tab 5 en modal es "Documentación KPIs" pero DASHBOARD_ROUTES usa tab 5 = visor-operativo |

### 1.3 Deficiencias transversales (de auditoría existente)

- **Geocodificación lenta:** Secuencial con delay; >50 items puede tardar minutos
- **Nomenclatura:** "MODERADOS" vs "MODERADAS" en algunos PDFs
- **Validación:** Algunos PDFs se generan vacíos o con datos incompletos sin aviso claro
- **Tamaño:** PDFs con muchas imágenes pueden superar 10 MB
- **QuickChart fallback:** Si QuickChart.io falla, no hay fallback visual
- **Mapas Leaflet:** html2canvas no captura bien Polylines SVG; se usan métodos alternativos

---

## 2. PREGUNTAS DE REFINAMIENTO (Brainstorming)

Para priorizar mejoras, necesito afinar el alcance. **Una pregunta a la vez:**

### Pregunta 1 (prioridad)

**¿Cuál es la prioridad principal de esta revisión?**

- **A)** Cubrir huecos: que Sesiones (simple) y Tendencias tengan PDF funcional
- **B)** Mejorar calidad: narrativa, gráficas completas, consistencia visual en los PDFs existentes
- **C)** Performance: geocodificación, tamaño de archivo, tiempos de generación
- **D)** Todas por igual, pero en fases ordenadas

*(Recomendación: D con fases: 1=Cubrir huecos, 2=Calidad, 3=Performance)*

---

## 3. IMPLEMENTACIÓN REALIZADA (2026-02-13)

**Fase 1 – Cubrir huecos (COMPLETADA):**
- SessionsSimpleView: Añadido `useRouteExportFunction` + `registerExportFunction`. Exporta sesión seleccionada con ruta y eventos. Mensaje claro si no hay sesión/ruta.
- TrendsTab: Añadido `generateEnhancedTabPDF` con KPIs (período, km total, tiempo medio, eventos), tabla serie temporal y narrativa ejecutiva.
- AdvancedPDFExportModal: Añadidas rutas `/dashboard/sesiones`, `/dashboard/visor-operativo`, `/dashboard/tendencias` y opciones por defecto.

**Fase 2 y 3 (diferidas):** La geocodificación ya usa batch + caché. Las mejoras de calidad (nomenclatura, QuickChart fallback) se pueden abordar en iteraciones posteriores.

---

## 4. PRÓXIMOS PASOS (OPCIONAL)

Tras responder la Pregunta 1, se propondrán:
- 2–3 enfoques con trade-offs
- Diseño por secciones (arquitectura, flujo, errores, tests)
- Documento de diseño validado en `docs/plans/`

---

**Documento generado:** 2026-02-13  
**Skill aplicada:** brainstorming
