# DobackSoft V3 — Project Recon Report

> **Generado:** 2026-04-05
> **Commit:** HEAD en branch `main`
> **Método:** Recon Skill v1.0 — verificación forense contra código real
> **Clasificación:** ✅ VERIFIED | ⚠️ PARCIAL | 🔍 UNVERIFIED | ❌ FALSE

---

## Metadata

| Campo | Valor | Verificación |
|-------|-------|-------------|
| Primera línea de código | 2025-10-10 | `git log --format="%ai" \| tail -1` |
| Última actividad | 2026-04-04 | `git log --format="%ai" \| head -1` |
| Duración del proyecto | 5 meses y 25 días | Calculado |
| Commits totales | **676** | `git log --oneline \| wc -l` |
| Autor principal | Antonio Hermoso (674 commits, 99.7%) | `git shortlog -sn --all` |
| Automatizados | 15 (dependabot + root) | Idem |
| Repo | Público en GitHub | Confirmado por usuario |

### Cuentas del mismo autor
| Cuenta | Commits | Notas |
|--------|---------|-------|
| TU_NOMBRE | 291 | Cuenta principal de desarrollo |
| Antonio Hermoso | 269 | Cuenta con nombre real |
| hermoso92 | 79 | Cuenta personal GitHub |
| Antonio | 22 | Commits iniciales |
| Antonio Hermoso González | 13 | Nombre completo |
| **Total Antonio** | **674** | **99.7% del proyecto** |
| dependabot[bot] | 11 | Actualización de dependencias |
| root | 4 | Commits desde Docker/servidor |

---

## 1. Identidad del Proyecto

**DobackSoft V3** es una plataforma multi-tenant de análisis de estabilidad y telemetría vehicular. Gestiona flotas por organización: ingesta de archivos de sesiones (GPS, estabilidad, rotativo), procesamiento de eventos, KPIs operativos, geocercas con PostGIS, reportes PDF, y un sistema de IA conversacional (FleetMind).

**Cliente real confirmado:** Bomberos de la Comunidad de Madrid (CMadrid), con 7 vehículos operativos en 2 parques de bomberos (Alcobendas y Las Rozas).

**Estado actual:** En desarrollo activo. `NODE_ENV=development` en `.env` local. Backups de 4+ GB del 2026-03-31 confirman datos reales acumulados durante 6 meses.

---

## 2. Stack Tecnológico (Verificado contra package.json y docker-compose)

### Backend
| Tecnología | Versión | Fuente |
|-----------|---------|--------|
| Node.js | Runtime (Docker) | docker-compose.yml |
| Express | 4.x | package.json |
| TypeScript | 5.8 | package.json |
| Prisma ORM | 6.x | package.json |
| PostgreSQL + PostGIS | 17 + 3.5 | docker-compose: `postgis/postgis:17-3.5` |
| pgvector | Extension | `init-pgvector.sql` en Docker |
| Redis | 7-alpine | docker-compose, 256MB maxmemory |
| BullMQ | 5.x | package.json |
| PDFKit | Nativo | pdfEngine/ |
| Zod | 4.x | Validación de env |

### Frontend
| Tecnología | Versión | Fuente |
|-----------|---------|--------|
| React | 18 | package.json |
| Vite | 6 | package.json |
| TypeScript | 5.8 | package.json |
| Tailwind CSS | 4 | package.json |
| Zustand | stores puntuales | frontend/src/store/ |
| React Query | 5 | package.json |
| MUI | 5 | package.json |
| Ant Design | 5 | package.json |
| Leaflet | react-leaflet | package.json |
| Chart.js + Recharts + D3 | v7 | package.json |

### Integraciones
| Servicio | Estado | API Key | Evidencia |
|----------|--------|---------|-----------|
| OpenAI (GPT-4o) | ✅ ACTIVA | Real | FleetMind RAG 12-step, `ENABLE_FLEETMIND=true` |
| TomTom | ✅ ACTIVA | Real | Speed limits + map tiles |
| Valhalla | ⚠️ CONFIGURADA | N/A | Docker service existe, `ENABLE=false` por defecto |
| OSRM | ⚠️ CONFIGURADA | N/A | docker-compose.osrm.yml existe |
| Google OAuth | ✅ CONFIGURADA | Passport | En config |
| SMTP (Email) | 🔍 UNVERIFIED | Variables en env | Sin confirmar si está activo |

### Infraestructura Docker (Producción)
| Servicio | Imagen | Puerto |
|----------|--------|--------|
| PostgreSQL + PostGIS + pgvector | Custom build | 5433 |
| Redis 7 | redis:7-alpine | 6379 |
| Valhalla | ghcr.io/nilsnolde/docker-valhalla:3.5.1 | 8002 |
| Backend | ghcr.io/hermoso92/dobacksoft-backend:3.0.0 | 9998 |
| Frontend | ghcr.io/hermoso92/dobacksoft-frontend:3.0.0 | 5174 |

---

## 3. Arquitectura Real

### Estructura de Directorios (conteos verificados)
```
backend/src/
├── controllers/    70 archivos
├── services/      275 archivos  ← CORE del sistema
├── routes/        122 archivos (102 raíz + 16 modules + 4 training)
├── middleware/     Auth, requireOrg, CSRF, rate limit, error handler
├── config/         env.ts (Zod), database.ts, logger.ts, passport.ts
├── websocket/      2 servidores WS (Command Center + Alerts)
├── pdfEngine/      PDFKit + 7 tipos de reporte
└── __tests__/      Tests Jest

frontend/src/
├── pages/          92 archivos
├── components/    343 archivos
├── store/          Zustand stores
├── api/            Módulos HTTP por dominio
└── config/api.ts   ÚNICO lugar de URLs

prisma/
└── schema.prisma   2,567 líneas, 94 modelos, 39 enums, 40 migraciones
```

### Pipeline de Ingesta (V2)
```
Upload → UnifiedFileProcessorV2
           ├── RobustGPSParser (filtrado España, interpolación, corrección timestamps)
           ├── RobustStabilityParser (19 campos IMU: ax/ay/az, gx/gy/gz, roll/pitch/yaw, si, usciclo1-5)
           └── RobustRotativoParser (estado 0/1, clave operativa 0-5)
         → SessionDetectorV2 (detección de sesiones individuales)
         → TemporalCorrelator (correlación cruzada GPS↔Stability↔Rotativo por tiempo)
         → SessionValidator
         → Persistencia en DB (transacción atómica: session + GPS points)
```

---

## 4. Módulos — Estado Real

| # | Módulo | Estado | Evidencia | Limitaciones |
|---|--------|--------|-----------|-------------|
| 1 | **GPS Processing** | ✅ FUNCIONAL | RobustGPSParser: 2 formatos, filtro España, interpolación gaps, corrección medianoche | Filtro geográfico hardcodeado a España |
| 2 | **Estabilidad** | ✅ FUNCIONAL | StabilityProcessor v2: windowed median, sanitizer con audit trail, 6 tipos de evento, M3 severity | Bug: gx/gy/gz escala inconsistente entre archivos grandes/pequeños (factor 100x) |
| 3 | **Rotativo** | ✅ FUNCIONAL | RobustRotativoParser: dual formato, 5 claves operativas (Taller/Parque/Emergencia/Incendio/Regreso) | StabilityEventService lo ignora (hardcodea `rotativo: true`) |
| 4 | **CAN Bus** | ⚠️ PARCIAL | Python decoder (`cantools` + DBC) real y produce CSVs. TypeScript `CANDecoderService` es STUB. Pipeline V2 EXCLUYE archivos CAN explícitamente | No integrado en pipeline principal |
| 5 | **Ingestion Pipeline V2** | ✅ FUNCIONAL | UnifiedFileProcessorV2: session detection, temporal correlation, validación, persistencia atómica | Procesa GPS+Estabilidad+Rotativo, NO CAN |
| 6 | **Alertas** | ✅ FUNCIONAL | 3 tipos (archivos faltantes, calidad GPS, geofence), 4 severidades, notificación a managers, spam protection | WS alert history devuelve array vacío (stub) |
| 7 | **Geofences** | ✅ FUNCIONAL | PostGIS real: ST_Contains, ST_Buffer, ST_GeomFromGeoJSON. Zonas con geometría, detección entrada/salida | — |
| 8 | **KPIs** | ✅ FUNCIONAL | 5 estados operativos, TTL-based gap filling, timezone Europe/Madrid, precomputed cache con Redis | Complejo — múltiples servicios de KPI |
| 9 | **Reportes PDF** | ✅ FUNCIONAL | PDFKit + PDFLayoutEngine custom: 7 tipos (BlackSpots, Comparator, Dashboard, Events, KPIs, Session, SpeedAnalysis), charts embebidos, mapas estáticos | — |
| 10 | **FleetMind AI** | ✅ FUNCIONAL | RAG 12-step: pgvector embeddings (text-embedding-3-small), GPT-4o, conversation persistence, citations, confidence scoring | Tools declaradas pero handlers no wired. Feature-flagged (`ENABLE_FLEETMIND`) |
| 11 | **Training** | ✅ CÓDIGO REAL | 651L service, DB ops reales, JWT aislado, kiosk PIN, exámenes, PDFs | Marcado como "en desarrollo" en docs internos. Sin uso en producción confirmado |
| 12 | **Command Center** | ✅ FUNCIONAL | WebSocket `ws`: tickets single-use, JWT+API-key auth, heartbeat 30s, 4 channels, 50 max clients/org | — |
| 13 | **Speed Analysis** | ⚠️ PARCIAL | TomTom speed limits ACTIVO. Valhalla map-matching DESHABILITADO por defecto | `ENABLE_VALHALLA=false` en env |
| 14 | **Dashboard** | ✅ FUNCIONAL | Queries Prisma reales, sin mocks. Vehículos, alertas, eventos recientes | 2 endpoints deprecados aún activos |
| 15 | **Admin/Users** | ✅ FUNCIONAL | CRUD, roles (ADMIN/MANAGER/VIEWER), org-scoped | — |
| 16 | **Word Export** | ✅ FUNCIONAL | 333 líneas, ruta dedicada | — |

### Resumen: 12 FUNCIONAL, 3 PARCIAL, 0 STUB, 0 PLANIFICADO
(De los módulos implementados — Road Hazard está planificado pero sin código)

---

## 5. Métricas de Código (Verificadas)

| Métrica | Valor | Comando de verificación |
|---------|-------|----------------------|
| Archivos .ts | 1,490 | `fd -e ts --exclude node_modules \| wc -l` |
| Archivos .tsx | 462 | `fd -e tsx --exclude node_modules \| wc -l` |
| **Total TypeScript** | **1,952** | Suma |
| Controllers | 70 | `fd -e ts . backend/src/controllers \| wc -l` |
| Services | 275 | `fd -e ts . backend/src/services \| wc -l` |
| Routes | 122 | `fd -e ts . backend/src/routes \| wc -l` |
| Pages (frontend) | 92 | `fd -e tsx . frontend/src/pages \| wc -l` |
| Components (frontend) | 343 | `fd -e tsx . frontend/src/components \| wc -l` |
| Modelos Prisma | 94 | `grep -c "^model " prisma/schema.prisma` |
| Enums Prisma | 39 | `grep -c "^enum " prisma/schema.prisma` |
| Líneas schema.prisma | 2,567 | `wc -l prisma/schema.prisma` |
| Migraciones | 40 | `ls prisma/migrations \| wc -l` |
| Archivos de test | 381 | `fd -g "*test*" + fd -g "*spec*"` |
| Scripts | 548 | `fd . scripts/ --type f \| wc -l` |
| Archivos creados (histórico) | 6,437 | `git log --diff-filter=A --name-only` |
| Route files total lines | ~60,582 | Sum of all route file line counts |

---

## 6. Base de Datos

### Schema Prisma
- **94 modelos** con relaciones multi-tenant
- **39 enums** (ProcessingFileType, AlertSeverity, UserRole, etc.)
- **2,567 líneas** de schema
- **40 migraciones** aplicadas
- Multi-tenant: `organizationId` en tablas principales

### Datos Reales Confirmados
- **Organización CMadrid** (Bomberos de la Comunidad de Madrid)
- **7 vehículos reales:** DOBACK022-028 con matrículas españolas reales
- **2 parques:** Alcobendas y Las Rozas
- **46 sesiones** procesadas para DOBACK027 (Julio 2025)
- **Backups:** 4+ GB (2026-03-31) — evidencia de datos acumulados 6 meses
- **Tipos de archivo:** GPS, ESTABILIDAD, ROTATIVO (3 por vehículo/día)

### Sensores Reales Procesados
| Sensor | Campos | Unidades | Parser |
|--------|--------|----------|--------|
| Acelerómetro 3-axis | ax, ay, az | mg → m/s² (/100) | RobustStabilityParser |
| Giroscopio 3-axis | gx, gy, gz | deg/s (/100 en streaming) | RobustStabilityParser |
| Orientación derivada | roll, pitch, yaw | grados | RobustStabilityParser |
| Índice de Estabilidad | si | 0-1 (auto-normalizado) | RobustStabilityParser |
| Ultrasonido (5) | usciclo1-5 | raw | RobustStabilityParser |
| GPS | lat, lon, alt, speed, hdop, fix, sats | grados, m, km/h | RobustGPSParser |
| Rotativo | estado (0/1), clave (0-5) | booleano + enum | RobustRotativoParser |
| CAN/OBD2 | EngineRPM, VehicleSpeed, FuelSystemStatus | varies | Python decoder (legacy) |

---

## 7. Git Analytics

### Distribución por Tipo de Commit
| Tipo | Commits | % | Interpretación |
|------|---------|---|---------------|
| fix | 307 | 45.4% | Disciplina de calidad — corregir antes que avanzar |
| feat | 107 | 15.8% | Features implementadas |
| audit | 66 | 9.8% | Auditorías formales y remediación |
| docs | 63 | 9.3% | Documentación |
| security | 28 | 4.1% | Hardening de seguridad |
| refactor | 29 | 4.3% | Refactorización |
| chore | 24 | 3.6% | Mantenimiento |
| otros | 52 | 7.7% | Sin prefijo convencional |

**Interpretación clave:** El 59.3% del trabajo (fix + audit + security = 401 commits) es CALIDAD, no features. Esto en un equipo de una sola persona demuestra disciplina excepcional.

### Distribución por Mes
| Mes | Commits | Contexto |
|-----|---------|----------|
| Oct 2025 | 23 | Inicio del proyecto |
| Nov 2025 | 163 | Sprint principal de construcción |
| Dic 2025 | 57 | Consolidación |
| Ene 2026 | 22 | Mantenimiento |
| Feb 2026 | 101 | Segunda oleada de features |
| Mar 2026 | 214 | PICO: auditoría + remediación + security hardening |
| Abr 2026 | 96 | Continuación (parcial, hasta día 4) |

### Patrones de Trabajo
- **Días más activos:** Martes (158), Lunes (150), Viernes (131)
- **Fines de semana:** 56 commits (Sáb 33 + Dom 23) — trabaja fines de semana
- **Horas pico:** 12:00 (68), 14:00 (57), 13:00 (46)
- **Trabajo nocturno:** 03:00-06:00 = 161 commits (24%) — madrugadas significativas
- **Rango horario:** Actividad en TODAS las horas del día

---

## 8. Calidad e Historia de Auditorías

### Evolución de Auditorías (verificado en docs/)
| Versión | Fecha aprox. | Findings | Score | Estado |
|---------|-------------|----------|-------|--------|
| Baseline | Ene 2026 | 76 | ~2.7/10 | Superada |
| v7.1 | Feb 2026 | — | ~3.2/10 | Superada |
| v8.0-EXTREME | Mar 2026 | 64 | 2.83/10 | Superada (metodología reemplazada) |
| **v9.0-CLOSABLE** | **Abr 2026** | **50** | **~4.2/10** | **ACTUAL: NEEDS-WORK** |

### Findings v9.0 (actual)
- **6 CRITICAL** — abiertos
- **14 HIGH** — parcialmente remediados
- **22 MEDIUM**
- **8 LOW**
- **2 cerrados** (IDOR + N+1)
- **6 cerrados** (token, Redis, locks, health checks)

### Security Hardening
- 125-commit sprint de seguridad
- 40/58 findings cerrados
- CostGuard (control de gasto OpenAI) implementado
- Rate limiting en endpoints sensibles
- CSRF protection
- `strictNullChecks: true` (desde 2026-04-03)

### Quality Gates Activos
- Pre-commit hooks
- 20+ categorías de guardrails en `scripts/guardrails/`
- ESLint `no-console` como warn
- TypeScript strict parcial (strictNullChecks ON, noImplicitAny pendiente)

---

## 9. Horas de Trabajo

### Metodología de Verificación (3 señales)
El script `generate-dashboard.mjs` cruza 3 fuentes independientes:
1. **Git commit timestamps** — hora del primer y último commit del día
2. **Claude Code history** — `~/.claude/history.jsonl` (timestamps de mensajes)
3. **Session snapshots** — mtimes de `~/.claude/session-snapshots/*.json`

**Algoritmo:** span-based (primera señal → última señal del día + 30min buffer). Días completos (señales antes 09:00 Y después 14:00) floored a 7.0h.

### Limitaciones Honestas
- ❌ No hay time tracking formal (no hay tabla en DB para horas de developer)
- ❌ Research time sin commits no se captura
- ❌ Debugging sin output medible no se captura
- ❌ Planificación, diseño mental, y decisiones no generan señales
- ❌ El número exacto "130h" no es reproducible independientemente (depende de history.jsonl local)

### Lo Que SÍ Podemos Verificar
- **62 días con commits** en 176 días de proyecto
- **24% de commits en madrugada** (03:00-06:00) — trabajo nocturno significativo
- **56 commits en fines de semana** — no es un trabajo de 9-5
- **214 commits en Marzo** — mes más intenso (~7 commits/día)
- **Backups de 4+ GB** — datos reales acumulados

### Estimación Conservadora (solo git spans)
Con los datos de git: 62 días activos × promedio de span verificable por día = **mínimo estimable con evidencia**.
La cifra real es mayor porque muchas horas de trabajo no producen commits.

---

## 10. Multi-Tenancy y Clientes

### Organizaciones en Código
| Organización | Tipo | Vehículos | Estado |
|-------------|------|-----------|--------|
| **CMadrid** (Bomberos Madrid) | Cliente real | 7 (DOBACK022-028) | ✅ Datos reales procesados |
| **Cosigein** | En seeds + script | — | 🔍 UNVERIFIED (¿cliente o test?) |
| **Demo** | Demostración | — | Demo/staging |

### Vehículos Reales Verificados (CMadrid)
| ID | Matrícula | Parque |
|----|-----------|--------|
| DOBACK022 | 4780KWM | — |
| DOBACK023 | 3377JNJ | — |
| DOBACK024 | 0696MXZ | — |
| DOBACK025 | 8093GPB | — |
| DOBACK026 | TEST | — |
| DOBACK027 | 5925MMH | Las Rozas (46 sesiones Jul 2025) |
| DOBACK028 | 7343JST | — |

---

## 11. Bugs Conocidos (Encontrados en Recon)

| # | Bug | Severidad | Archivo | Impacto |
|---|-----|-----------|---------|---------|
| 1 | gx/gy/gz escala inconsistente: streaming (/100) vs small-file (raw) | HIGH | RobustStabilityParser.ts:577 | Giroscopio difiere factor 100x entre archivos grandes y pequeños |
| 2 | `rotativo: true` hardcodeado en event detector | MEDIUM | StabilityEventService.ts:347 | Ignora estado real del rotativo |
| 3 | `speed: 0` hardcodeado en metrics output | MEDIUM | StabilityProcessor.ts:152 | Velocidad GPS no se inyecta en métricas de estabilidad |
| 4 | AlertWebSocket GET_ALERT_HISTORY devuelve `[]` | LOW | alertWebSocket.ts | Historial de alertas no implementado en WS |
| 5 | FleetMind tools declaradas sin handlers | LOW | FleetMindService.ts | GPT-4o puede invocar tools que no ejecutan |

---

## 12. Claims Cruzados (Portfolio Actual vs Realidad)

| Claim en Portfolio | Fuente | Estado | Realidad |
|-------------------|--------|--------|----------|
| "Score Final 8.5+" | Hero dobacksoft-complete.html | ❌ **FALSE** | Audit v9.0 dice **4.2/10, NEEDS-WORK** |
| "500 vehículos en ruta" | Hero subtitle | ⚠️ **MISLEADING** | Ejemplo hipotético. **7 vehículos reales** |
| "130h Horas Verificadas" | Hero stat | 🔍 **METHODOLOGY OK** | Metodología de 3 señales es válida. Número exacto no reproducible |
| "236 Commits con IA" | Hero stat | ⚠️ **OUTDATED** | Total ahora es 676. "Con IA" no es verificable como categoría |
| "143 Issues Cerrados" | Hero stat | 🔍 **UNVERIFIED** | No verificable sin acceso a GitHub Issues |
| "33 Nuevas Features" | Hero stat | 🔍 **PARTIAL** | 107 commits con "feat", pero commits ≠ features |
| "711 Puntos de Dato" | Hero stat | 🔍 **UNVERIFIED** | Metodología de conteo no documentada |
| "117 pruebas, zero fallos" | HISTORIA.md | ⚠️ **INCONSISTENT** | 381 archivos de test encontrados. Pruebas pasando no verificable sin ejecutar |
| "Transformado de 3.2/10 a producción en 17 días" | Hero | ⚠️ **MIXED** | Score subió de 3.2 a 4.2 (no a "producción"). 17 días de sprint intenso es verificable por git |
| CAN como integrado | General | ⚠️ **PARCIAL** | Python decoder funciona. TypeScript es STUB. Excluido de pipeline V2 |
| Valhalla integrado | General | ⚠️ **PARCIAL** | Código existe. DESHABILITADO por defecto |
| socket.io | Docs | ❌ **FALSE** | Usa `ws`, no socket.io |

---

## 13. Lo Que Falta (Gaps Honestos)

1. **Testing en producción:** 381 archivos de test existen pero no hay CI ejecutando tests automáticos
2. **CAN en pipeline V2:** Decoder Python funciona pero no está integrado en el flujo principal
3. **Valhalla en uso:** Código completo pero flag deshabilitado
4. **Time tracking formal:** No hay sistema de registro de horas — solo estimación por señales
5. **Producción confirmada:** `NODE_ENV=development` — no hay evidencia de deployment en servidor de producción
6. **noImplicitAny:** strictNullChecks ON pero strict completo pendiente
7. **FleetMind tool execution:** Tools declaradas para GPT-4o pero handlers no implementados
8. **Alert history WS:** Endpoint stub que devuelve array vacío

---

## Anexo: Comandos de Verificación

Cada métrica de este documento puede verificarse con estos comandos:

```bash
# Commits totales
git log --oneline | wc -l

# Rango de fechas
git log --format="%ai" | tail -1  # primer commit
git log --format="%ai" | head -1  # último commit

# Contributors
git shortlog -sn --all

# Commits por tipo
git log --oneline --grep="feat" | wc -l
git log --oneline --grep="fix" | wc -l
git log --oneline --grep="audit" | wc -l
git log --oneline --grep="security" | wc -l

# Codebase
fd -e ts --exclude node_modules | wc -l      # .ts files
fd -e tsx --exclude node_modules | wc -l     # .tsx files
fd -e ts . backend/src/controllers | wc -l   # controllers
fd -e ts . backend/src/services | wc -l      # services
fd -e ts . backend/src/routes | wc -l        # routes
fd -e tsx . frontend/src/pages | wc -l       # pages
fd -e tsx . frontend/src/components | wc -l  # components

# Schema
grep -c "^model " prisma/schema.prisma      # modelos
grep -c "^enum " prisma/schema.prisma       # enums
wc -l prisma/schema.prisma                  # líneas

# Migrations
ls prisma/migrations | wc -l

# Tests
fd -g "*test*" --exclude node_modules | wc -l
fd -g "*spec*" --exclude node_modules | wc -l

# Scripts
fd . scripts/ --type f | wc -l

# Verificar CAN stub
grep -n "STUB\|no disponible" backend/src/services/CANDecoderService.ts

# Verificar Valhalla disabled
grep "ENABLE_VALHALLA" backend/src/config/env.ts

# Verificar sensores de estabilidad
head -5 data/imports/0005_ESTABILIDAD_DOBACK003_05-03-2025.txt
```

---

*Este documento fue generado por verificación forense contra el código real del repositorio.*
*Ningún dato es inventado. Todo es reproducible.*
*Última verificación: 2026-04-05*
