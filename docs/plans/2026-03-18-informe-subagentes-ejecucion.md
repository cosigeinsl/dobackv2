# Informe ejecución subagentes — StabilSafe V3 (2026-03-18)

**Metodología:** Siete exploraciones en solo lectura sobre el repo (Cursor subagentes).  
**Tanda 1 (4 en paralelo):** Subagentes 1–4. **Tanda 2 (3 en paralelo):** Subagentes 5–7.

---

## Revisión uno a uno

### Subagente 1 — Fase 0 (Docker / Python)

| Criterio | Valoración |
| -------- | ---------- |
| **Calidad** | Alta: Dockerfile.prod, spawn sites, compose, gap VPS documentado con claridad. |
| **Hallazgo clave** | Imagen **sí** incluye Python, `legacy-python`, cantools, psycopg2; el plan §3.5 está **desfasado** respecto al Dockerfile. |
| **Riesgo** | Health pasa aunque rutas Python fallen; sin smoke automático en CI. |
| **Siguiente paso** | (1) Smoke documentado post-build. (2) Actualizar PLAN §3.5 + checklist §7. (3) Opcional: job CI mínimo presencia scripts + import cantools. |

---

### Subagente 2 — Fase 1 (`any`)

| Criterio | Valoración |
| -------- | ---------- |
| **Calidad** | Alta: recuento ~165–170 archivos, ranking por archivo, alineación con §7. |
| **Hallazgo clave** | Picos: `DailyOperativeReportTab`, `IngestionDashboard` (19); lote recomendado coherente con operación. |
| **Riesgo** | `FiltersContext` y mapas tocan mucho; mejor en fases. |
| **Siguiente paso** | Lote 1: DailyOperative + IngestionDashboard; lote 2: MonthlyReportGenerator + sesiones; lote 3: `useUploadsData` + FileUploadManager. |

---

### Subagente 3 — Fase 2 (subida)

| Criterio | Valoración |
| -------- | ---------- |
| **Calidad** | Alta: mapa constantes vs consumidores, Zod por ruta, brecha DELETE sesión. |
| **Hallazgo clave** | Sin `/api/upload` hardcoded fuera de `api.ts`; **`SESION_DELETE_SESSION` y `SESION_UPLOAD` sin usos** en TSX; borrado real vía `/api/sessions`. |
| **Riesgo** | Dos vías de borrado sin decisión de producto. |
| **Siguiente paso** | Decidir canónico DELETE; Zod en params `DELETE /api/sesion`; plan retirada legacy C-Madrid; cablear o deprecar constantes muertas. |

---

### Subagente 4 — Fase 3 (KPI / BBDD)

| Criterio | Valoración |
| -------- | ---------- |
| **Calidad** | Alta: confirma sin escritor `daily_kpi`; dualidad ProcessingLog vs `processing_log`. |
| **Hallazgo clave** | Tendencias pueden quedar vacías; `AdvancedKPIService` sigue escribiendo `VehicleKPI` además de Advanced. |
| **Riesgo** | Confusión operativa entre tablas de log geoprocesado vs Prisma. |
| **Siguiente paso** | Elegir estrategia `daily_kpi`; documentar dos logs; ejecutar `ejecutar-auditoria-bbdd.ps1` + `maintenance:analyze-stale`. |

---

### Subagente 5 — Fase 4 (Obs / CI / Socket.IO)

| Criterio | Valoración |
| -------- | ---------- |
| **Calidad** | Alta: Sentry ausente; CI con `|| true` / continue-on-error bien localizado. |
| **Hallazgo clave** | **Socket.IO no montado** en arranque; `ws` sí en uso. Frontend sin `socket.io-client`. |
| **Riesgo** | Pipeline verde con tests/lint/build backend fallidos. |
| **Siguiente paso** | Endurecer `ci.yml`; ADR eliminar Socket.IO o conectarlo; valorar Sentry + correlación request-id. |

---

### Subagente 6 — UI §3.14

| Criterio | Valoración |
| -------- | ---------- |
| **Calidad** | Alta: distingue `errorDetails` en jobs vs `details` en respuestas upload. |
| **Hallazgo clave** | **`uploadApiErrorMessage.ts` no muestra `details`/`issues`** → G1; IngestionDashboard sí enriquece con `errorDetails`. |
| **Riesgo** | Usuario ve mensaje genérico pese a Zod flatten en backend. |
| **Siguiente paso** | Extender helper para `details.issues` (y opcionalmente colapsable); priorizar UploadData, MassUpload, SubidaManual, FileUploadManager. |

---

### Subagente 7 — Opcional 3.15 (worker Python)

| Criterio | Valoración |
| -------- | ---------- |
| **Calidad** | Alta: A/B/C alineado con estrategia; invocaciones concretas citadas. |
| **Hallazgo clave** | Hoy: archivos + exit code + regex stdout; worker JSON solo si volumen o fragilidad post–Fase 0. |
| **Riesgo** | Bajo si no se fuerza C antes de cerrar A. |
| **Siguiente paso** | Documentar decisión “A hasta fecha X”; revisitar C tras smoke Fase 0. |

---

## Resumen ejecutivo

| # | Estado exploración | Prioridad inmediata |
| --- | ------------------ | ------------------- |
| 1 | Hecho | Actualizar doc §3.5 + smoke VPS/CI |
| 2 | Hecho | Tipar 2 dashboards + sesiones/upload |
| 3 | Hecho | Política DELETE + Zod + legacy |
| 4 | Hecho | `daily_kpi` + auditoría BBDD |
| 5 | Hecho | CI estricto + decisión Socket.IO |
| 6 | Hecho | Mostrar `details` en errores de subida |
| 7 | Hecho | Mantener A; C opcional post–Fase 0 |

**Referencia briefs:** [2026-03-18-subagentes-fases-pendientes-v3.md](./2026-03-18-subagentes-fases-pendientes-v3.md).
