# Fase A — Auditoría y decisión técnica para nuevo sistema PDF paralelo

**Fecha:** 2026-02-18  
**Autor:** Codex  
**Alcance:** Investigación desde cero del stack PDF actual (frontend + backend), diagnóstico de causas raíz y diseño de una arquitectura nueva paralela e independiente.

---

## 1) Inventario completo del sistema PDF actual

## 1.1 Backend — endpoints y motores actuales

### A. Export de dashboard/eventos/velocidad/KPIs (`/api/pdf-export/*`)
- **Ruta:** `backend/src/routes/pdfExport.ts`
- **Endpoints:**
  - `POST /dashboard-pdf`
  - `POST /speed-analysis-pdf`
  - `POST /events-pdf`
  - `POST /kpis-pdf`
  - `GET /download/:filename`
- **Controller:** `backend/src/controllers/PDFExportController.ts`
- **Motor principal:** `backend/src/services/PDFExportService.ts`
- **Librerías/técnicas:** `pdfkit`, `node-fetch`, utilidades `staticMap`, QuickChart remoto (`https://quickchart.io/chart`), branding PDF propio.
- **Notas:** ruta se monta en `/api/pdf-export` desde `routes/index.ts`.

### B. Export de sesión telemetría (`/api/telemetry-v2/sessions/:id/export/pdf`)
- **Ruta:** `backend/src/routes/telemetry-v2.ts`
- **Controller:** `backend/src/controllers/TelemetryV2Controller.ts` (`exportToPDF`)
- **Motor real:** **no hay** motor PDF real, se devuelve un string como `application/pdf`.

### C. Export de puntos negros (`/api/stability/events/heatmap/export`)
- **Ruta:** `backend/src/routes/stability.ts`
- **Controller:** `backend/src/controllers/StabilityController.ts` (`exportHeatmapPDF`)
- **Motor real:** **no hay** motor PDF real, se serializa texto UTF-8 en buffer y se envía como `application/pdf`.

### D. Export histórico por cola/report jobs (`/api/reports/*`)
- **Ruta:** `backend/src/routes/reportRoutes.ts`
- **Controllers/services:** `reportController`, `reportService`, `utils/report/reportBuilder.ts`
- **Motor:** `pdfkit` + generadores de mapas/gráficas.
- **Situación:** algunas rutas críticas están en modo mock (telemetría/comparación).

### E. Export de sesión de estabilidad legado (`StabilityExportController`)
- **Archivo:** `backend/src/controllers/StabilityExportController.ts`
- **Motor:** `pdfkit`, utilidades `fetchStaticMap`, intento de gráfica speed/SI.
- **Situación:** aparentemente no está montado en rutas activas.

## 1.2 Frontend — puntos de disparo y servicios

### A. Servicio API PDF remoto
- **Archivo:** `frontend/src/services/pdfExport.ts`
- Llama a:
  - `/api/reports/dashboard-pdf`
  - `/api/reports/speed-analysis-pdf`
  - `/api/reports/events-pdf`
  - `/api/reports/kpis-pdf`
  - `/api/telemetry-v2/sessions/:id/export/pdf`
  - `/api/stability/export/:sessionId`

### B. Generación client-side con jsPDF/html2canvas
- **Hook:** `frontend/src/hooks/usePDFExport.ts`
- **Servicios:**
  - `frontend/src/services/pdfExportService.ts` (básico)
  - `frontend/src/services/enhancedPDFExportService.ts` (avanzado)
- **Uso típico:** exportar pestañas/dashboard por captura de DOM + render manual en jsPDF.

### C. Export de recorridos/sesiones desde mapa
- **Hook:** `frontend/src/hooks/useRouteExportFunction.ts`
- **Técnica:** captura de mapa Leaflet por selector DOM + geocodificación batch + export vía `enhancedPDFExportService`.

### D. Comparador (Formación)
- **Página:** `frontend/src/pages/formacion/ComparisonPage.tsx`
- **Técnica:** construye payload dual y llama a `enhancedPDFExportService.generateDualComparatorReport`.

## 1.3 Dependencias y métodos detectados

- **PDF backend:** `pdfkit`.
- **PDF frontend:** `jsPDF` + `html2canvas`.
- **Mapas backend:** composición de tiles OSM/Carto con `sharp` (`tileStaticMap.ts`) y marcadores; mapas QuickChart externos para gráficas.
- **Mapas frontend:** captura de canvas/DOM Leaflet.
- **Geocoding frontend/backend:** endpoints `/api/geocoding/reverse` y `/api/geocoding/reverse-batch`.
- **Paginación/layout:** cálculo manual (`yPosition`, `checkPageBreak`) tanto en backend `pdfkit` como frontend jsPDF.

---

## 2) Diagnóstico técnico y causas raíz

## 2.1 Mapas incorrectos, vacíos o no coinciden con GPS

### Causa raíz 1 — endpoint de telemetría no genera PDF real
`TelemetryV2Controller.exportToPDF` no renderiza mapa ni PDF, devuelve texto plano como `application/pdf`.  
**Impacto:** "PDF" inválido, sin mapa ni secciones reales.

### Causa raíz 2 — puntos negros exportan texto, no PDF renderizado
`StabilityController.exportHeatmapPDF` construye string y lo manda como buffer `application/pdf`.  
**Impacto:** archivos corruptos o visualización inconsistente, sin mapa real.

### Causa raíz 3 — mapas backend centrados en un punto, no ruta
`fetchStaticMap` usa centro + marcadores; `generateRouteMap` calcula centro y añade marcadores, pero no dibuja polilínea de ruta.  
**Impacto:** mapa no representa trayecto real; "ruta no coincide".

### Causa raíz 4 — captura DOM frágil en frontend
`useRouteExportFunction` busca `.leaflet-container` por selectores genéricos; si hay múltiples mapas o estado parcial, puede capturar el contenedor equivocado o en blanco.  
**Impacto:** páginas con mapas incorrectos o vacíos.

## 2.2 Páginas vacías

### Causa raíz 1 — pipeline híbrido inconsistente
Coexisten varios sistemas (backend pdfkit, frontend jsPDF, endpoints mock). Dependiendo de pantalla, se invoca un camino distinto con distinta madurez.

### Causa raíz 2 — export por captura sin sincronización robusta
En frontend, html2canvas puede capturar antes de render completo (Leaflet/ChartJS), produciendo imágenes vacías o parciales.

### Causa raíz 3 — generación mock en backend
En telemetría/puntos negros se devuelve texto y no documento estructurado.

## 2.3 Cortes de tablas/gráficas (layout/paginación)

### Causa raíz 1 — límite duro de filas en tablas
`pdfExportService.ts` limita explícitamente filas a 20 (`maxRows = Math.min(table.rows.length, 20)`).  
**Impacto:** tablas incompletas.

### Causa raíz 2 — paginación manual simple sin reservar header/footer
`checkPageBreak` sólo valida altura restante y no aplica un layout engine robusto por bloques repetibles.  
**Impacto:** solapes/cortes en contenido complejo.

### Causa raíz 3 — export full dashboard incompleto
`generateFullDashboardPDF` deja comentario de implementación pendiente para contenido de pestañas (solo estructura básica/índice/títulos).

## 2.4 Comparador sin tablas completas / sólo títulos / velocidad ausente

### Causa raíz 1 — endpoints de comparación mock
`/api/reports/comparison/generate` en `reportRoutes.ts` devuelve metadata mock, sin generación PDF real.

### Causa raíz 2 — truncamientos por límites globales
`enhancedPDFExportService` aplica recortes de filas/eventos por límites (`PDF_TABLE_LIMITS`, `PDF_SPEED_VIOLATION_LIMITS`, etc.).

### Causa raíz 3 — rutas de reporte divergentes
Hay comparadores en flujos distintos (Formación vs reportes legacy), no estandarizados sobre un único contrato de datos.

## 2.5 Geocercas mal clasificadas (como estabilidad)

### Causa raíz 1 — modelo de evento mezclado por tipo visual
El pipeline de export de ruta opera sobre estructura unificada de eventos con `eventType` y `type`, y en varias vistas se fuerza modo de visualización (`eventDisplayMode`) en lugar de categorizar por dominio fuerte.

### Causa raíz 2 — falta de contrato tipado único para export
No existe DTO único de export con categorías cerradas (`stability`, `speed`, `geofence`) end-to-end.

## 2.6 Métrica de rotativo en 0 aun con evidencia

### Causa raíz 1 — campo rotativo forzado a falso en backend
En `reportBuilder.ts`, al enriquecer eventos, `rotativo` se fija a `false` con comentario de no disponibilidad en BD.  
**Impacto:** KPI/tiempos de rotativo inconsistentes o siempre 0.

### Causa raíz 2 — múltiples fuentes de cálculo
En frontend comparador hay cálculo derivado de timeline; en backend report builder se usa fallback incompatible.

## 2.7 Geocodificación inconsistente (coords crudas / 0,0)

### Causa raíz 1 — fallback agresivo a coordenadas
Cuando falla batch geocoding, el frontend conserva `Coordenadas: lat,lng`.

### Causa raíz 2 — normalización parcial de eventos
En backend se rellenan lat/lon 0 con nearest GPS sólo en algunos flujos; en otros quedan 0/0.

## 2.8 Encoding roto (caracteres extraños)

### Causa raíz 1 — buffers de texto enviados como PDF
Generar "PDF" con `Buffer.from(texto utf8)` + header `application/pdf` produce archivos inválidos y problemas de decodificación.

### Causa raíz 2 — sin pipeline de saneamiento centralizado
Hay normalización puntual (`removeEmojis` en enhanced service) pero no contrato global para encoding/fuentes Unicode.

---

## 3) Alternativas de arquitectura para el sistema NUEVO paralelo

> Objetivo: sistema paralelo, independiente, con endpoints nuevos y botones nuevos, sin tocar motor viejo salvo wiring mínimo.

## Alternativa A — Backend-only con PDFKit (nuevo namespace)
**Descripción:** Nuevo módulo backend `pdfv2` que genera documentos por código (PDFKit), con mapas/gráficas pre-renderizadas.

**Pros**
- Control total de datos y seguridad server-side.
- Sin dependencia del estado visual del DOM del cliente.
- Fácil versionado por plantillas TS.

**Contras**
- Layout complejo de mantener (paginación manual).
- Calidad estética más costosa que HTML/CSS.
- Mayor riesgo de regresión visual al crecer plantillas.

**Riesgos**
- Repetir problemas actuales de cortes si no se implementa layout engine interno robusto.

## Alternativa B — Frontend-only con jsPDF/html2canvas v2
**Descripción:** Generación completa en cliente capturando componentes y tablas.

**Pros**
- Rápido de iterar visualmente.
- Aprovecha UI existente.

**Contras**
- No determinista (render timing, WebGL/canvas, scroll, ocultación).
- Difícil validar de forma automática en CI.
- Depende del navegador/dispositivo del usuario.

**Riesgos**
- Persistencia de páginas vacías y mapas incompletos.

## Alternativa C — Backend HTML→PDF con Playwright (recomendada)
**Descripción:** Nuevo motor backend que:
1. recolecta datos server-side,
2. renderiza HTML SSR con plantillas versionadas,
3. genera PDF con Chromium (Playwright) usando `page.pdf`.

**Pros**
- Alta calidad visual (CSS print).
- Paginación robusta (`break-before/after`, headers/footers repetibles).
- Determinismo alto en servidor.
- Fácil smoke testing automático (generar, extraer texto, validar secciones/imagenes).
- Permite mapa y gráficas como bloques HTML con fallback visible.

**Contras**
- Mayor peso de runtime (Chromium).
- Debe cuidarse performance y timeouts.

**Riesgos**
- Entornos sin dependencias de navegador (mitigable con contenedor/imagen preparada).

## Alternativa D — Servicio externo de reporting
**Descripción:** mover rendering a servicio externo (SaaS o microservicio dedicado).

**Pros:** desacople total.  
**Contras:** coste operativo, latencia, dependencia externa, seguridad multi-tenant más compleja.

---

## 4) Decisión final

## Arquitectura elegida: **Alternativa C (Backend HTML→PDF con Playwright) + módulo paralelo `pdfv2`**

### 4.1 Justificación
- Resuelve de raíz los problemas de paginación y consistencia visual.
- Evita fragilidad de captura de DOM cliente.
- Permite smoke tests automáticos y verificables (DoD exigido).
- Facilita coexistencia con sistema antiguo (namespace nuevo, rutas nuevas, botones nuevos).

### 4.2 Diseño modular propuesto (`backend/src/modules/pdfv2`)

1. **`routes/pdfv2.routes.ts`**
   - Prefijo: `/api/pdf-v2`
   - Middleware: `authenticate` + `requireOrg`

2. **`controllers/pdfv2.controller.ts`**
   - Validación de payload.
   - Selección de plantilla por reporte (`session`, `comparator`, `dashboard`, `speed`, `blackspots`, `visor`).

3. **`collectors/*`**
   - `session.collector.ts`
   - `comparator.collector.ts`
   - `dashboard.collector.ts`
   - `speed.collector.ts`
   - `blackspots.collector.ts`
   - Función: construir DTO limpio y tipado desde Prisma + servicios existentes.

4. **`normalizers/*`**
   - Normalización de categorías de eventos.
   - Enriquecimiento de rotativo.
   - Sanitización encoding/texto.

5. **`renderers/html/*`**
   - Plantillas HTML/CSS por módulo.
   - Componentes de layout compartidos (cover, header, footer, tabla, sección KPI).

6. **`renderers/assets/*`**
   - Render de mapas estáticos de ruta real (polyline + marcadores).
   - Render de gráficas server-side (Chart.js node-canvas o QuickChart con validación/fallback).

7. **`engine/playwrightPdfEngine.ts`**
   - Render HTML y `page.pdf` con márgenes controlados.
   - Header/footer template.

8. **`validators/pdfv2.validate.ts`**
   - Secciones obligatorias por tipo de reporte.
   - Validación de buffers de imagen.

9. **`smoke/pdfv2.smoke.ts`**
   - Genera PDFs de sesión y comparador como mínimo.
   - Verifica no páginas vacías, tablas, encoding, presencia de secciones y assets o fallback.

### 4.3 Diseño frontend paralelo (`frontend/src/modules/pdfv2`)

- Nuevo cliente API `pdfV2Api.ts`.
- Nuevo botón explícito **"Exportar PDF (Nuevo)"** junto al botón legacy.
- El botón legacy no se toca en comportamiento.
- Feature flag opcional para activar por módulo.

### 4.4 Contrato de endpoints nuevos (propuesta)

- `POST /api/pdf-v2/session/:sessionId`
- `POST /api/pdf-v2/comparator`
- `POST /api/pdf-v2/dashboard`
- `POST /api/pdf-v2/speed`
- `POST /api/pdf-v2/blackspots`
- `POST /api/pdf-v2/visor`

Todos devuelven `application/pdf` real + headers de descarga.

---

## 5) Estrategia de migración paralela (sin romper legado)

1. Crear módulo `pdfv2` sin tocar `pdfExport`, `reportBuilder`, `enhancedPDFExportService` legacy.
2. Añadir rutas nuevas con prefijo `/api/pdf-v2`.
3. Añadir botón nuevo por pantalla: `Exportar PDF (Nuevo)`.
4. Mantener botón antiguo como fallback temporal.
5. Activar progresivamente por módulo:
   - Fase B1: Sesión + Comparador.
   - Fase B2: Panel + Velocidad + Puntos negros.
   - Fase B3: Visor + hardening + observabilidad.
6. Finalmente, medir adopción y decidir deprecación del legacy.

---

## 6) Roadmap por fases

## B1 (primer PR funcional)
- Infraestructura `pdfv2` (engine + layout base + collector base).
- Endpoint sesión y comparador.
- Botón nuevo en vistas objetivo (sin quitar el viejo).
- Smoke test automático para sesión/comparador.

## B2
- Endpoint panel, velocidad, puntos negros.
- Mapas de ruta/geofences mejorados + fallbacks visibles.
- Tablas multi-página robustas.

## B3
- Endpoint visor y consolidación visual.
- Métricas de generación (tiempo, peso, error rate).
- Endurecimiento de encoding y geocoding.

---

## 7) Checklist de validación (DoD de la migración)

- [ ] Endpoints nuevos bajo `/api/pdf-v2/*`.
- [ ] Botones nuevos "Exportar PDF (Nuevo)" por módulo.
- [ ] Sistema legacy sigue funcionando sin cambios funcionales.
- [ ] Smoke test genera PDFs de sesión y comparador.
- [ ] Smoke detecta: no páginas vacías.
- [ ] Smoke valida títulos/secciones obligatorias.
- [ ] Smoke valida que mapas/gráficas sean imagen válida o fallback visible.
- [ ] Smoke valida tablas con filas cuando existan eventos.
- [ ] Smoke detecta caracteres corruptos (`�`, `Â`, `Ã`).
- [ ] Comparador incluye estabilidad + velocidad para sesión A y B con tabla.

---

## 8) Riesgos y mitigaciones

- **Riesgo:** Dependencia de Chromium en backend.  
  **Mitigación:** usar Playwright empaquetado y healthcheck de engine.

- **Riesgo:** Tiempo de generación alto en reportes masivos.  
  **Mitigación:** límites configurables, compresión de imágenes, cola async opcional.

- **Riesgo:** Datos inconsistentes de rotativo/geocoding entre módulos.  
  **Mitigación:** normalizadores únicos en `pdfv2` y contrato DTO tipado.

---

## 9) Conclusión de Fase A

El estado actual presenta **múltiples pipelines heterogéneos**, incluyendo endpoints que **no generan PDF real** y flujos client-side frágiles por captura DOM. La decisión recomendada para el sistema nuevo paralelo es un motor **backend HTML→PDF con Playwright** en namespace independiente (`pdfv2`), iniciado con sesión/comparador y validación automatizada obligatoria.

---

## 10) Addendum B0 (base técnica aprobada para iniciar B1)

Este addendum fija el alcance mínimo técnico previo a reportes reales.

### 10.1 Cómo garantizo determinismo en mapas y gráficas (B1)

**Estrategia elegida:** assets server-side deterministas + fallback visible.

1. **No depender del estado visual del DOM del cliente.**
2. **Mapas:** render server-side desde el mismo set de puntos usado para métricas (misma colección de coordenadas).  
   - Si falla render de mapa: bloque explícito "Mapa no disponible" en PDF (nunca página en blanco).
3. **Gráficas:** render server-side y embebido como PNG/SVG validado.  
   - Si falla render: bloque explícito "Gráfica no disponible".
4. **Si se usa JS en plantilla HTML para un componente puntual:**
   - `window.__PDFV2_READY__ = true` como señal obligatoria.
   - timeout controlado y fallback visible en HTML antes de generar PDF.

### 10.2 Condición de producción Playwright/Chromium

Se define un baseline de operatividad antes de reportes complejos:

- Endpoint backend protegido: `GET /api/pdf-v2/hello/download`.
- Healthcheck backend protegido: `GET /api/pdf-v2/health`.
- Script CLI: `npm run pdfv2:hello` (genera PDF trivial en `reports/pdfv2/`).
- Smoke técnico: `npm run pdfv2:smoke`.
- Validación de `package.json`: `npm run check:package-json` para asegurar JSON válido antes de merge.

### 10.2.1 Cambio de engine y justificación (Playwright → Puppeteer)

**Cambio aplicado en B0:** el engine implementado usa **Puppeteer** en lugar de Playwright.

**Motivos técnicos:**
- El backend ya tenía Puppeteer declarado y usado en partes del código (menor fricción de integración inmediata).
- Para el baseline B0 (hello pdf + health + smoke), Puppeteer cubre los mismos requisitos funcionales.

**Impacto en runtime/infra:**
- Se mantienen requisitos de librerías de sistema para Chromium (`libatk`, `libnss3`, `libx11-xcb1`, etc.).
- En entornos sin dichas librerías, el motor entra en fallback controlado `pdfkit-fallback` (sin romper endpoint/smoke).
- Política de salud: `healthy` (Puppeteer), `degraded` (fallback activo), `unhealthy` (fallo total).
- Estrategia de render estable en B0: `domcontentloaded` + `window.__PDFV2_READY__` con timeout duro y continuidad controlada (sin depender de `networkidle0`).

**Nota de producción:**
- `puppeteer` está declarado en `backend/package.json` (`dependencies`).
- En Docker/VPS debe instalarse el set de librerías de Chromium o usar imagen base compatible.
- Si hay restricciones de sandbox, el lanzamiento actual usa `--no-sandbox --disable-setuid-sandbox`.

### 10.3 Contrato único de datos (base B1)

Se establece DTO único `pdfv2` para sesión/comparador con:
- eventos tipados (`stability | speed | geofence`),
- métricas unificadas (incluye estrategia de rotativo),
- geocoding con fallback estándar: **"Ubicación no disponible"**.

### 10.4 Criterio mínimo para avanzar a reportes reales

No se implementan reportes de sesión/comparador en B1 real hasta que:
1. `pdfv2:smoke` pase de forma estable.
2. `GET /api/pdf-v2/health` sea 200 en entorno objetivo.
3. `GET /api/pdf-v2/hello/download` devuelva PDF válido descargable.

---

## 11) B1 implementado (sesión + comparador PDFV2)

### 11.1 Endpoints nuevos activos
- `POST /api/pdf-v2/session/:sessionId`
- `POST /api/pdf-v2/comparator` (`{ sessionAId, sessionBId }`)

### 11.2 Contrato DTO usado de verdad
- `PdfV2SessionReportDTO` y `PdfV2ComparatorReportDTO` se pueblan desde collectors.
- Eventos normalizados por categoría: `stability | speed | geofence`.
- Rotativo normalizado con evidencia: `rotativo_measurement | operational_key | none`.
- Geocoding normalizado: si no hay dirección utilizable, se fuerza `"Ubicación no disponible"`.

### 11.3 Reporte de sesión (mínimos)
- Resumen con métricas y rotativo con evidencia.
- Mapa determinista (SVG esquemático) o fallback visible (`MAP_FALLBACK`).
- Tabla de estabilidad, velocidad y geocercas (siempre presentes; si no hay filas, mensaje `0 eventos`).

### 11.4 Comparador dual (mínimos)
- Secciones siempre presentes para A/B:
  - `SECTION_STABILITY_A` / `SECTION_STABILITY_B`
  - `SECTION_SPEED_A` / `SECTION_SPEED_B`
  - `SECTION_GEOFENCE_A` / `SECTION_GEOFENCE_B`
- Rotativo A/B con evidencia y nota cuando la fuente es `none`.

### 11.5 Smoke test B1 (1 comando)
- Script: `npm run pdfv2:smoke:b1`
- Valida PDF sesión + comparador (modo real con `PDFV2_SMOKE_SESSION_ID`, o mock determinista si no hay DB):
  - `%PDF`
  - páginas >= 1
  - no páginas vacías (heurística)
  - secciones/tokens obligatorios
  - tablas presentes (tokens A/B)
  - anti-encoding corrupto (`�`, `Â`, `Ã`)
  - mapa o placeholder visible (`MAP_AVAILABLE` / `MAP_FALLBACK`)
