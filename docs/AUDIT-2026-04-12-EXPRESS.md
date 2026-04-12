# Auditoría Express — DobackSoft V3
**Fecha**: 12 de abril de 2026  
**Tipo**: End-to-end, 4 ejes  
**Hallazgos**: 5 CRITICAL, 10 HIGH, 10 MEDIUM, 10 Frontend, 5 Feature gaps

---

## Resumen Ejecutivo

Auditoría forense rápida del ecosistema DobackSoft V3 cubriendo backend, frontend, infraestructura y pipeline de datos. 40 hallazgos totales — 5 críticos que requieren acción inmediata.

**Score global: 5.5/10** — Plataforma funcional con core de datos sólido, pero con deuda técnica significativa en seguridad, observabilidad y frontend.

---

## Contexto

- **Período de datos**: Sep 2025 – Abr 2026 (193 días)
- **Volumen**: 34.1M mediciones estabilidad, 3.2M GPS, 1,355 sesiones, 8 dispositivos
- **Stack**: Node.js + Express + Prisma + PostgreSQL/PostGIS + Redis + React + Vite
- **Infra**: VPS Hostinger (2GB RAM), Docker Compose, GitHub Actions CI/CD

---

## CRITICAL — Acción Inmediata

### C1: SQL Injection en TelemetryService
**Archivo**: `backend/src/services/TelemetryService.ts:21`  
**Problema**: `getSessionsRaw` acepta `whereClause: string` y lo interpola en `$queryRawUnsafe`. Cualquier caller que pase input sin sanitizar = inyección SQL completa.  
**Fix**: Reemplazar por Prisma query builder con parámetros posicionales.  
**Esfuerzo**: 4 horas, 2 archivos.

### C2: Rutas de Geocercas Sin Auth
**Archivo**: `backend/src/routes/geofences.ts:36-585`  
**Problema**: 11 handlers (GET/POST/PUT/DELETE) sin middleware `authenticate` a nivel de archivo. Si se monta directamente = bypass de auth.  
**Fix**: Añadir `router.use(authenticate, requireOrg)` al inicio del archivo.  
**Esfuerzo**: 30 minutos.

### C3: Puerto Backend Expuesto
**Archivo**: `docker-compose.yml:111`  
**Problema**: `"9998:9998"` bind a 0.0.0.0 — accesible directo por IP, saltando nginx/SSL.  
**Fix**: Cambiar a `"127.0.0.1:9998:9998"`.  
**Esfuerzo**: 5 minutos.

### C4: Sin Backup Automático
**Archivo**: `scripts/backup/backup-bbdd-en-vps.sh`  
**Problema**: Script manual, sin cron, sin offsite. Fallo de disco = pérdida total de 34M mediciones.  
**Fix**: Cron diario + pg_dump + copia a S3/GCS.  
**Esfuerzo**: 2 horas.

### C5: Doble Normalización del SI
**Archivos**: `RobustStabilityParser.ts:221`, `UnifiedMetricsService.ts:174-194`  
**Problema**: Parser normaliza SI a [0,1] en ingesta. `UnifiedMetricsService.normalizeSI()` re-normaliza en consulta con heurística incompatible — valores < 0.2 se multiplican por 100, inflando scores.  
**Fix**: Eliminar re-normalización en `UnifiedMetricsService` — los datos ya están normalizados.  
**Esfuerzo**: 2 horas, verificar KPIs después.

---

## HIGH — Plan a 2 Semanas

| # | Hallazgo | Archivo(s) | Esfuerzo |
|---|----------|-----------|----------|
| H1 | 20+ async handlers sin try/catch | routes/*.ts | 1 día |
| H2 | 10 god files (1,438-2,287 líneas) | services/*.ts | Roadmap |
| H3 | 169 `as any` destruyen type safety | Codebase | 3 días |
| H4 | 15 servicios huérfanos (dead code) | services/*.ts | 2 horas |
| H5 | .env con secrets débiles en repo | .env, .gitignore | 1 hora |
| H6 | Sin secret scanning en CI | .github/workflows/ | 1 hora |
| H7 | 180 relations Prisma, 0 onDelete | prisma/schema.prisma | 1 día |
| H8 | CORS hardcoded a localhost | middleware/cors.ts | 30 min |
| H9 | Speed violations sin orgId | OverspeedProcessorService.ts | 2 horas |
| H10 | SpeedLimitCorrection altera límites válidos | SpeedLimitCorrectionService.ts | 4 horas |

---

## MEDIUM — Plan a 1 Mes

| # | Hallazgo | Impacto |
|---|----------|---------|
| M1 | N+1 queries en IngestionProcessor | Performance en ingesta masiva |
| M2 | Error handler no atrapa Prisma errors | 500s genéricos sin contexto |
| M3 | 12.7% test coverage en services | Regresiones silenciosas |
| M4 | SSL manual sin monitoreo renovación | Sitio caído si expira cert |
| M5 | Sin APM/error tracking | Problemas prod invisibles |
| M6 | Tests integración + PLASMA deshabilitados CI | Sin red de seguridad |
| M7 | Timestamp interpolation drift en parser | Error acumulado en sesiones largas |
| M8 | Temporal Correlator: GPS compartido entre sesiones | Datos GPS duplicados/faltantes |
| M9 | Dos detectores de eventos activos | Posibles duplicados |
| M10 | Sin monitoring completitud pipeline | Fallos silenciosos |

---

## Frontend — Deuda Técnica

| # | Hallazgo | Impacto |
|---|----------|---------|
| F1 | SessionsAndRoutesView: 3,313 líneas | Imposible de mantener |
| F2 | Estado fragmentado (Zustand + 13 Context + RQ) | Bugs de sincronización |
| F3 | Dos configs API (api.ts + config.ts) | URLs inconsistentes |
| F4 | /debug-daily-analysis accesible sin restricción | Exposición de datos internos |
| F5 | i18n parcial — dos sistemas mezclados | UX inconsistente |
| F6 | Error boundaries en 2 de 15 páginas | Pantallas rotas sin recovery |
| F7 | 4 icon libs + 2 chart libs + 2 map libs + 2 form libs | Bundle inflado |
| F8 | Páginas legacy/stubs sin limpiar | Confusión en routing |
| F9 | Accesibilidad casi nula | Barrera para usuarios |
| F10 | Bundle potencialmente >2MB por duplicación | Carga lenta en móviles |

---

## Feature Gaps — Oportunidades de Valor

### 1. Mapa Live de Vehículos
**Estado**: WebSocket infrastructure existe, datos simulados con sinusoidales.  
**Valor**: Core para despacho y operaciones en tiempo real.  
**Esfuerzo**: 2-3 semanas (conectar WS real + Leaflet/TomTom).

### 2. Alertas Push en Tiempo Real
**Estado**: alertStore existe, solo muestra historial.  
**Valor**: Seguridad operativa — alertar al coordinador cuando SI < 0.20.  
**Esfuerzo**: 1 semana (WebSocket → toast/push notification).

### 3. Perfiles de Conductor
**Estado**: Solo en módulo de formación, no en fleet.  
**Valor**: Scoring por conductor, no solo por vehículo. Reducción de siniestralidad.  
**Esfuerzo**: 2 semanas (modelo conductor-vehículo-sesión + dashboard).

### 4. Reportes Programados
**Estado**: Página existe pero ruta deshabilitada.  
**Valor**: Entrega automática semanal/mensual al cliente sin intervención.  
**Esfuerzo**: 1 semana (cron + email con PDF adjunto).

### 5. Consumo y Costes
**Estado**: No existe.  
**Valor**: Estándar en fleet management. ROI tangible para el cliente.  
**Esfuerzo**: 3-4 semanas (modelo de datos + integración con CAN/odómetro).

---

## Prioridad de Acción Recomendada

### Sprint 1 (esta semana)
- [ ] C1: SQL injection TelemetryService
- [ ] C2: Auth en geofences.ts
- [ ] C3: Puerto 127.0.0.1 en docker-compose
- [ ] C5: Eliminar doble normalización SI
- [ ] H5: Rotar secrets, limpiar .env del repo

### Sprint 2 (próxima semana)
- [ ] C4: Backup automático con cron
- [ ] H1: asyncHandler en todas las rutas
- [ ] H6: Secret scanning en CI
- [ ] H8: CORS dinámico por entorno
- [ ] H9: orgId en speed violations

### Roadmap (mes siguiente)
- [ ] H4: Eliminar 15 servicios muertos
- [ ] H7: onDelete en Prisma schema
- [ ] M3: Subir test coverage a 30%+
- [ ] M5: Integrar Sentry o similar
- [ ] Feature: Mapa live de vehículos

---

## Metodología

Auditoría ejecutada con 4 agentes especializados en paralelo:
1. **Backend**: Arquitectura, code quality, type safety, dead code
2. **Frontend**: Componentes, estado, UX, bundle, accesibilidad
3. **Infraestructura**: Docker, CI/CD, seguridad, backups, SSL
4. **Data Pipeline**: Parsers, algoritmos, correctness, multi-tenant

Cada hallazgo verificado contra código real con path y línea.  
Baseline: commit `714316ea` (main, 2026-04-12).
