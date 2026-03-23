# Inventario de exportaciones PDF/Word — fuentes de datos

**Versión:** 1.1  
**Relacionado:** [MATRIZ-KPI-CONSUMIDORES-V3.md](MATRIZ-KPI-CONSUMIDORES-V3.md).

Montaje API: revisar `backend/src/routes/index.ts` para prefijos exactos (`/api/reports`, `/api/pdf-export`, `/api/word-export`, etc.).

---

## A. PDFExportController (exportación directa)

**Código:** [PDFExportController.ts](../../backend/src/controllers/PDFExportController.ts), [pdfExport.ts](../../backend/src/routes/pdfExport.ts).

| Ruta (handler) | Fuente principal | Coherencia con panel |
| -------------- | ----------------- | --------------------- |
| `POST .../dashboard-pdf` | **`kpiCalculator.calcularKPIsCompletos`** | Distinta de **`GET /api/kpis/summary`** (KPIsSummaryService). Misma familia que `kpis-pdf`. |
| `POST .../kpis-pdf` | **`kpiCalculator.calcularKPIsCompletos`** | Igual que dashboard-pdf; distinta de panel si summary usa precomputado o timeline distinto. |
| `POST .../speed-analysis-pdf` | **`speed_violations`** (`$queryRaw` filtrado por `organizationId`) | Alineado con módulo velocidad; no con KPI agregado del panel. |
| `POST .../events-pdf` | **`Session`** (filtro org) → **`stability_events`** por `session_id` | Lista de eventos crudos; no es el resumen numérico del panel. |
| `POST .../org-vehicles-incidents-pdf` | **`generateOrgVehiclesIncidentsReport`** (servicio dedicado) | Reporte org propio; revisar si reutiliza mismos conteos que dashboard ejecutivo. |
| `GET .../download/:filename` | Archivo en disco | — |

## Notas

- Todos los handlers usan **`req.orgId`** (o fallback `user.organizationId`) para acotar; coherente con multi-tenant.
- Para **unificar cifras** con el panel: valorar que `dashboard-pdf` / `kpis-pdf` consuman la misma capa que `/api/kpis/summary` o documentar en UI que el PDF es “vista calculadora legacy”.

## B. Word (.docx)

| Entrada | Fuente |
| ------- | ------ |
| `POST /api/word-export/generate` | **`gatherReportData`** (sesión + Prisma vía [wordExport.ts](../../backend/src/routes/wordExport.ts)) **o** **`gatherReportDataFromCustomData`**: datos que envía el **frontend** (`customData` por pestaña: Puntos negros, Velocidad, KPIs). |

**Riesgo:** Si `tabName` + `customData`, el Word refleja **snapshot de pantalla**, no necesariamente la misma agregación que `/api/kpis/summary`.

## C. Reportes programados (BullMQ)

| Componente | Fuente |
| ---------- | ------ |
| [reportWorker.ts](../../backend/src/workers/reportWorker.ts) | Job cola `reports`; carga `Report` en Prisma (`organizationId` del reporte). |
| [ReportsController.processReportAsync](../../backend/src/controllers/ReportsController.ts) → **`generatePDF`** | **Puppeteer** sobre HTML de **`generateReportHTML(module, template, params, options)`**. |

**Tabla módulo/plantilla → datos (revisión código):** [REPORTES-HTML-MODULOS-TEMPLATES-V3.md](REPORTES-HTML-MODULOS-TEMPLATES-V3.md).  
**Actualizado 2026-03-18:** `executive_dashboard` usa **KPIsSummaryService** (misma base que el panel).

## D. Informes profesionales (sesión)

| Entrada | Fuente |
| ------- | ------ |
| `/api/reports/professional/*` ([professionalReports.ts](../../backend/src/routes/professionalReports.ts)) | [ProfessionalReportService](../../backend/src/services/ProfessionalReportService.ts) (pdfkit): datos de **sesión** y mediciones asociadas. |

Coherencia: orientado a **una sesión**, no al panel multi-vehículo.

## E. Otros PDF en rutas `reports.ts`

| Entrada (indicativa) | Fuente |
| -------------------- | ------ |
| Ficha org vehículos / incidencias | [PDFExportService.generateOrgVehiclesFichaPDF](../../backend/src/services/PDFExportService.ts) + datos vía ruta en [reports.ts](../../backend/src/routes/reports.ts). |
| Plantillas genéricas `report_${templateId}` | Lógica en `reports.ts` / controlador según `templateId`. |

Revisar líneas ~146–350 de `reports.ts` al añadir filas finas.

## F. Formación (training)

| Entrada | Fuente |
| ------- | ------ |
| `POST .../training/instructor/sessions/:id/pdf` | [TrainingPDFService](../../backend/src/services/TrainingPDFService.ts) — sesión de formación. |

## G. Reportes ejecutivos automatizados (admin)

| Componente | Fuente |
| ---------- | ------ |
| [AutomatedReportsService](../../backend/src/services/AutomatedReportsService.ts) + [PDFService](../../backend/src/services/PDFService.ts) | **jspdf** / Puppeteer según método; datos `ReportData` construidos en el servicio de informes automáticos. |

## H. Webfleet / estilo Webfleet

| Componente | Fuente |
| ---------- | ------ |
| [WebfleetStyleReportService](../../backend/src/services/WebfleetStyleReportService.ts), métodos en ReportsController | pdfkit / Puppeteer según flujo; parámetros de reporte Webfleet. |

---

*Actualizar al añadir nuevo export. Para unificar KPI: priorizar una capa (p. ej. KPIsSummaryService) en PDF dashboard + Word “KPIs” + HTML de reportes `panel`.*

