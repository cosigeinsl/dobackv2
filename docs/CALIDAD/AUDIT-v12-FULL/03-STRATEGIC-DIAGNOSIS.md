# AUDIT-v12-FULL — Strategic Diagnosis

**Fecha:** 2026-04-12 | **Agentes:** S1 + S2 + S3

---

## S1: Product Maturity (Score por Subsistema)

| # | Subsistema | Score | Estado |
|---|-----------|:-----:|--------|
| 1 | Dashboard | 3/5 | 5+ variantes fragmentadas, KPI pipeline rico pero UX inconsistente |
| 2 | Ingestion/Upload | **4/5** | Pipeline sólido con dedup, quality metrics, missing file alerts |
| 3 | Stability Events | **4/5** | Detector completo con dedupeKey, PostGIS, Evidence chain, Lens versioning |
| 4 | KPIs | 3/5 | AdvancedVehicleKPI completo (40+ campos), pero calculationVersion hardcoded "1.0" |
| 5 | Geofences | **4/5** | PostGIS, enter/exit, WebSocket, rules. Falta multi-zone overlap |
| 6 | Alerts | 3/5 | Modelo completo pero notificationConfig es JSON blob sin typed routing |
| 7 | Reports/PDF | **2/5** | 5+ servicios fragmentados, sin test E2E, legacy Python stubs |
| 8 | AI/FleetMind | 3/5 | RAG pipeline REAL (GPT-4o, embeddings, citations) pero frontend muestra MOCK data |
| 9 | Command Center | 3/5 | WebSocket + Zustand + REST fallback, posiciones no en tiempo real |
| 10 | Speed Analysis | **4/5** | Valhalla + OSM + TomTom, severity buckets, bien estructurado |
| 11 | Lens/Thresholds | **4/5** | Versionado con parentLensId, EventSnapshot con config, buen diseño |
| 12 | Training Module | 3/5 | Auth separada, RFID kiosk, evaluaciones. Upload manual, no automatizado |
| 13 | Admin/Users | 3/5 | Roles, permisos, lockout. AuditLog solo en 7 call sites |

**Score promedio madurez: 3.3/5** — Producción funcional con deuda conocida. Core de datos sólido (ingesta, eventos, speed, geofences), presentación fragmentada (dashboard, PDF, AI).

---

## S2: Auditability (9/12)

| Dimensión | Score | Evidencia |
|-----------|:-----:|-----------|
| Event reconstruction | **2/2** | stability_events → Evidence → StabilityMeasurement por FK |
| Raw/calculated separation | **2/2** | Raw immutable en *Measurement tables, calculated en KPI/events |
| Rule versioning | **2/2** | Lens con version + parentLensId + EventSnapshot.lensConfigSnapshot |
| E2E traceability | **2/2** | IngestionJob → ArchivoSubido → Session → *Measurement → Events → Evidence |
| Config audit log | **1/2** | AuditLog cubre auth/sessions. NO cubre geofences, thresholds, roles |
| AI explainability | **0/2** | SugerenciaIA sin reasoning/citations. FleetMind citations en JSON no queryable |

**Score auditabilidad: 9/12** — Excelente en trazabilidad de datos (4 dimensiones perfectas). Gap en audit log de config y explicabilidad IA.

---

## S3: Risk & Value Assessment

### Top 3 Riesgos (30 días)

| # | Riesgo | Severidad | Impacto |
|---|--------|-----------|---------|
| 1 | **`eval()` en alarm_processor.py** | CRITICAL | RCE si admin escribe regla maliciosa o BD comprometida |
| 2 | **Sin backup automático** | CRITICAL | Pérdida total de 34M mediciones si falla disco |
| 3 | **Dual AI (mock vs real)** | HIGH | Usuarios reciben recomendaciones falsas en contexto bomberos = riesgo seguridad operativa |

### Top 3 Value Unlocks

| # | Oportunidad | Esfuerzo | Valor |
|---|------------|----------|-------|
| 1 | **Activar FleetMind en dashboard AI** | 1 semana | RAG pipeline LISTO, solo falta conectar frontend |
| 2 | **Unificar PDF reports** | 2 semanas | Reporte post-incidente único = entregable cliente |
| 3 | **Missing file alerts en dashboard** | 3 días | MissingFileAlert poblado, sin widget visible |

### Foco 30 Días (si solo pudieras hacer 3 cosas)

1. **Parchear `eval()` + backup automático** — Existencial. 1-2 días.
2. **Conectar FleetMind al dashboard AI** — Feature visible inmediata. 1 semana.
3. **Fix CRITICAL security (refresh token + path traversal)** — Obligatorio antes de presentar a clientes. 1 día.

---

## Score Global v12

### Técnico (ponderado)

| Área | Peso | Score | Ponderado |
|------|------|------:|----------:|
| Security | 3 | 4/10 | 12 |
| Architecture | 2 | 5/10 | 10 |
| Data Pipeline | 2 | 7/10 | 14 |
| Backend Code | 1 | 5/10 | 5 |
| Frontend | 1 | 4/10 | 4 |
| Testing/CI | 1 | 3/10 | 3 |
| Operations | 1 | 5/10 | 5 |
| AI/Integrations | 1 | 6/10 | 6 |
| **Total** | **12** | | **59/120 = 4.9/10** |

### Comparación vs v11

| Métrica | v11 (abr 5) | v12 (abr 12) | Delta |
|---------|:----------:|:----------:|:-----:|
| Score técnico | 4.2/10 | **4.9/10** | +0.7 |
| CRITICALs open | 2 | 7* | +5 |
| Madurez producto | ~3.0 | **3.3/5** | +0.3 |
| Auditabilidad | ~7/12 | **9/12** | +2 |
| CI/CD pipeline | ROTO | VERDE | FIXED |
| Deploy automático | ROTO | FUNCIONAL | FIXED |

*\*Los 5 CRITICALs nuevos son hallazgos que existían en v11 pero no fueron detectados al nivel L3 — no son regresiones.*
