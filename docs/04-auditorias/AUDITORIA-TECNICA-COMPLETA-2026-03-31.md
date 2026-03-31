# AUDITORÍA TÉCNICA COMPLETA - DobackSoft V3

**Fecha**: 2026-03-31  
**Auditor**: Sistema de Auditoría Automatizado  
**Proyecto**: DobackSoft V3  
**Ruta**: `/Users/antoniohermoso/repos/dobackv2`

---

## 1. RESUMEN EJECUTIVO

| Área | Estado | Score |
|------|--------|-------|
| Arquitectura | ✅ Sólida | 9/10 |
| Backend (Express + TS + Prisma) | ✅ Maduro | 8/10 |
| Frontend (React + Vite + MUI) | ✅ Funcional | 8/10 |
| Base de Datos | ⚠️ Con deuda | 7/10 |
| Seguridad | ✅ Bien implementado | 8/10 |
| Testing | ⚠️ Cobertura baja | 5/10 |
| IA Integration | ✅ Implementado | 8/10 |
| Docker/MCP | ❌ MCP roto | 4/10 |

**Hallazgos Críticos**: 2  
**Hallazgos Altos**: 5  
**Hallazgos Medios**: 8  
**Score General**: 7.5/10

---

## 2. ARQUITECTURA DEL SISTEMA

### 2.1 Stack Tecnológico

| Capa | Tecnología |
|------|------------|
| **Backend** | Express + TypeScript + Node.js |
| **ORM** | Prisma 6.19.2 |
| **Base de Datos** | PostgreSQL (PostGIS + pgvector) |
| **Cache/Queue** | Redis 7-alpine + BullMQ |
| **Auth** | JWT (Bearer + httpOnly cookies) + Google OAuth |
| **Frontend** | React 18 + Vite + TypeScript |
| **UI** | MUI 5.x + Tailwind CSS 4 |
| **Estado** | Zustand + React Query |
| **Mapas** | Valhalla + TomTom + Google Maps + Leaflet |
| **Testing** | Jest + Vitest + Playwright |

### 2.2 Servicios Docker

| Servicio | Imagen | Puerto | Status |
|----------|--------|--------|--------|
| **db** | custom (pgvector:pg17 + PostGIS) | 5433/5434 | ✅ Activo |
| **redis** | redis:7-alpine | 6379 | ✅ Activo |
| **valhalla** | ghcr.io/nilsnolde/docker-valhalla | 8002 | ❌ No corriendo |
| **backend** | ghcr.io/hermoso92/dobacksoft-backend | 9998 | N/A (host) |
| **frontend** | ghcr.io/hermoso92/dobacksoft-frontend | 5174 | N/A (host) |

### 2.3 Estructura de Proyecto

```
dobackv2/
├── backend/           # Express API (~40 controllers, ~50 services)
├── frontend/         # React app (~40 pages, ~100 components)
├── prisma/           # Schema + Migrations
├── config/docker/    # PostgreSQL Dockerfile
├── scripts/          # Scripts de inicio y utilidad
├── .github/workflows/# CI/CD pipelines
└── docs/             # Documentación
```

---

## 3. SEGURIDAD

### 3.1 Autenticación

| Aspecto | Estado | Notas |
|---------|--------|-------|
| JWT | ✅ Implementado | Bearer + httpOnly cookies |
| Rate Limiting | ✅ Implementado | 20 intentos/15min en login |
| Google OAuth | ✅ Implementado | passport-google-oauth20 |
| Protección BF | ✅ Implementada | Training auth limiter |

### 3.2 Rutas

| Tipo | Cantidad | Ejemplos |
|------|----------|----------|
| **Públicas** | 13 | `/health`, `/api/auth/login`, `/api/auth/register`, `/api/training/*` |
| **Protegidas** | ~70+ | Todas las demás |

### 3.3 Multi-tenant

| Aspecto | Estado |
|---------|--------|
| Middleware `requireOrg` | ✅ Implementado |
| Filtrado por `req.orgId` | ✅ En todas las rutas |
| ADMIN override | ✅ Permitido |
| Auditoría de bloqueos | ✅ Logging activo |

### 3.4 Vulnerabilidades

| Tipo | Severidad | Estado |
|------|-----------|--------|
| SQL Injection | MEDIA | ⚠️ 34 `$queryRawUnsafe` sin validar |
| XSS | BAJA | ✅ helmet + escapeHtml |
| CSRF | MEDIA | ⚠️ No habilitado por defecto |
| Hardcoded Secrets | BAJA | ⚠️ 2 fallback values |

### 3.5 Findings de Seguridad

| # | Severidad | Finding | Impacto | Remedio |
|---|-----------|---------|---------|---------|
| 1 | MEDIA | CSRF deshabilitado por defecto | Vulnerabilidad CSRF en producción | Configurar `ENABLE_CSRF=true` |
| 2 | MEDIA | 34 `$queryRawUnsafe` usages | Potencial SQL injection | Auditar y migrar a `Prisma.sql` |
| 3 | BAJA | Fallback secrets hardcodeados | Seguridad debil en dev | Documentar requirement de env vars |

---

## 4. DATOS Y PERSISTENCIA

### 4.1 Modelos Prisma

| Categoría | Cantidad | Modelos Principales |
|-----------|----------|---------------------|
| Core | 4 | Organization, User, Vehicle, Session |
| Telemetría | 5 | GpsMeasurement, CanMeasurement, StabilityMeasurement |
| Eventos | 6 | Event, stability_events, GeofenceEvent |
| Geofences | 3 | Geofence, GeofenceRule, GeofenceVehicleState |
| KPIs | 4 | AdvancedVehicleKPI, ParkKPI, OperationalKey |
| Training | 8 | TrainingUser, TrainingSession, TrainingKiosk |
| **TOTAL** | **77** | — |

### 4.2 Extensiones PostgreSQL

| Extensión | Uso |
|-----------|-----|
| postgis | Queries geoespaciales |
| vector | Embeddings para FleetMind RAG |
| pgcrypto | Encriptación |
| postgis_topology | Topología |

### 4.3 Índices

| Tipo | Cantidad | Notable |
|------|----------|---------|
| Espaciales (GIST) | 5 | GPS, Geofences, Speed Limits |
| Regulares | ~200 | FK, timestamps, orgId |
| GIN | 2 | Training metadata, tags |

### 4.4 Findings de Datos

| # | Severidad | Finding | Impacto | Remedio |
|---|-----------|---------|---------|---------|
| 1 | ALTO | 334 `$queryRaw` sin tipos estrictos | Runtime errors, maintenance | Migrar a `Prisma.sql` o typed queries |
| 2 | MEDIO | Sin PgBouncer | Conexiones agotadas en producción | Agregar pooling |
| 3 | BAJO | N+1 potencial en PDFExportService | Performance en reportes | Auditar con include |

---

## 5. TESTING

### 5.1 Frameworks

| Tipo | Backend | Frontend |
|------|---------|----------|
| Unit | Jest (56 files) | Vitest (14 files) |
| E2E | — | Playwright (10 files) |
| Integration | Jest + Postgres (PLASMA) | — |

### 5.2 Cobertura

| Área | Aproximada | Threshold |
|------|------------|-----------|
| Backend | 20-30% | N/A |
| Frontend | 15-25% | 60% (NO SE CUMPLE) |

### 5.3 CI/CD

| Pipeline | Jobs | Status |
|----------|------|--------|
| CI Build | 8 jobs | ✅ Activo |
| Guardrails | 2 jobs | ✅ Activo |
| Deploy | — | ✅ Configurado |
| Docker Image | — | ✅ GHCR |

### 5.4 Findings de Testing

| # | Severidad | Finding | Impacto | Remedio |
|---|-----------|---------|---------|---------|
| 1 | ALTO | Coverage 60% threshold NO se cumple | Calidad en riesgo | Incrementar tests o ajustar threshold |
| 2 | ALTO | E2E no corre en CI | Bugs en producción | Automatizar Playwright en CI |
| 3 | MEDIO | Sin Page Objects | Tests frágiles | Implementar POM |
| 4 | MEDIO | Workers/Queues sin tests | Bugs en background jobs | Agregar tests BullMQ |

---

## 6. IA INTEGRATION

### 6.1 Features

| Feature | Status | Modelo |
|---------|--------|--------|
| FleetMind RAG Copilot | ✅ | GPT-5 |
| AI Stability Analysis | ✅ | GPT-4 (legacy) |
| Predictive Alerts | ✅ | GPT-5 + Rules |
| SugerenciaIA | ✅ | Mixed |

### 6.2 Vector Store

| Aspecto | Valor |
|---------|-------|
| Tipo | pgvector |
| Dimensiones | 1536 |
| Índice | IVFFlat (cosine) |
| Tablas | document_chunks, fleetmind_conversations |

### 6.3 Costos

| Aspecto | Estado |
|---------|--------|
| Token logging | ✅ tokensUsed en BD |
| Cost tracking | ❌ NO implementado |
| Budget por org | ❌ NO implementado |
| Respuesta cache | ❌ NO implementado |

### 6.4 Findings de IA

| # | Severidad | Finding | Impacto | Remedio |
|---|-----------|---------|---------|---------|
| 1 | ALTO | Sin cost tracking | Sin control de gastos | Implementar tracking + budget |
| 2 | MEDIO | Sin cache de respuestas | Costos elevados | Agregar Redis cache |
| 3 | BAJA | gpt-4 legacy | Costo innecesario | Migrar a gpt-5 |

---

## 7. DOCKER Y MCP

### 7.1 Docker Compose

| Archivo | Propósito |
|---------|-----------|
| `docker-compose.yml` | Producción (5 servicios) |
| `docker-compose.dev.yml` | Desarrollo (3 servicios + Valhalla optional) |

### 7.2 MCP Docker - PROBLEMA CRÍTICO

| Aspecto | Estado | Notas |
|---------|--------|-------|
| `.mcp.json` | ❌ ROTO | Command inválido |
| docker-mcp package | ❌ NO INSTALADO | No existe en npm |

**Error en `.mcp.json`:**
```json
{
  "command": "docker",
  "args": ["mcp", "gateway", "run"]
}
```

**Comando correcto debería ser:**
```bash
npm install -g @docker/mcp-server
```

### 7.3 Contenedores Activos

```
501cc1d6d477   redis:7-alpine        Up 4 hours   6379           dobacksoft-redis-dev
4b8db3aa19b3   dobacksoft-dev-db     Up 4 hours   5434           dobacksoft-db-dev
```

### 7.4 Findings de Docker/MCP

| # | Severidad | Finding | Impacto | Remedio |
|---|-----------|---------|---------|---------|
| 1 | CRÍTICO | MCP Docker no funciona | Sin gestión de contenedores por IA | Instalar `@docker/mcp-server` |
| 2 | CRÍTICO | Valhalla no corre | Sin map-matching | Levantar con `docker compose --profile valhalla` |
| 3 | MEDIO | Sin .env en repo | Empleados no pueden levantar | Documentar en AGENTS.md |

---

## 8. FRONTEND

### 8.1 Módulos del Menú V3

| Módulo | Path | Componente |
|--------|------|------------|
| Panel de Control | `/dashboard` | UnifiedDashboard |
| Estabilidad | `/stability` | UnifiedEstabilidad |
| Telemetría | `/telemetry` | UnifiedTelemetria |
| IA | `/ai` | UnifiedAI |
| Geofences | `/geofences` | UnifiedGeofences |
| Operaciones | `/operations` | UnifiedOperations |
| Reportes | `/reports` | ReportesUnificadosPage |
| Administración | `/administration` | ManagerAdministration |
| Config Sistema | `/admin` | UnifiedAdmin |

### 8.2 Estado

| Tipo | Librería |
|------|----------|
| Servidor | React Query |
| Cliente | Zustand (4 stores) |
| Context | Auth, Filtros |

### 8.3 Deuda Técnica (AGENTS.md)

| Problema | Estado | Notas |
|----------|--------|-------|
| console.log | ❌ ROTO | ~170 archivos |
| `: any` | ❌ ROTO | ~170 archivos |
| logger | ✅ OK | Usar en lugar de console.log |

---

## 9. SERVICIOS EXTERNOS

| Servicio | Propósito | Status |
|----------|-----------|--------|
| Valhalla | Map-matching, límites velocidad | ⚠️ No corriendo |
| OSRM | Enrutamiento | ✅ Configurado |
| TomTom | Mapas, speed limits | ✅ API key |
| Google Maps | Geocoding, elevation | ✅ API key |
| OpenAI | IA Generativa | ✅ API key |

---

## 10. PLAN DE ACCIÓN

### PRIORIDAD CRÍTICA (Esta semana)

| # | Acción | Esfuerzo | Responsable |
|---|--------|----------|-------------|
| 1 | Arreglar MCP Docker (`npm install -g @docker/mcp-server`) | 1h | DevOps |
| 2 | Levantar Valhalla para map-matching | 2h | DevOps |
| 3 | Habilitar CSRF en producción | 1h | Backend |

### PRIORIDAD ALTA (Sprint actual)

| # | Acción | Esfuerzo | Responsable |
|---|--------|----------|-------------|
| 4 | Implementar cost tracking de IA | 4h | Backend |
| 5 | Auditar 34 `$queryRawUnsafe` | 8h | Backend |
| 6 | Automatizar E2E en CI | 8h | Frontend |
| 7 | Implementar PgBouncer | 4h | DevOps |

### PRIORIDAD MEDIA (Próximo sprint)

| # | Acción | Esfuerzo |
|---|--------|----------|
| 8 | Incrementar coverage a 60% | 40h |
| 9 | Agregar tests a workers/BullMQ | 16h |
| 10 | Implementar Page Objects | 8h |

### PRIORIDAD BAJA (Backlog)

| # | Acción | Esfuerzo |
|---|--------|----------|
| 11 | Migrar a Prisma.sql typed queries | 40h |
| 12 | Agregar cache Redis para OpenAI | 8h |
| 13 | Eliminar console.logs (~170 archivos) | 24h |

---

## 11. RECOMENDACIONES PARA EMPLEADOS

### Para levantar el sistema

```bash
# 1. Clonar repo
git clone dobackv2

# 2. Instalar dependencias
cd backend && npm install
cd ../frontend && npm install

# 3. Copiar .env
cp .env.example .env
# ⚠️ EDITAR: JWT_SECRET, DATABASE_URL, REDIS_PASSWORD, OPENAI_API_KEY

# 4. Levantar Docker
docker compose -f docker-compose.dev.yml up -d

# 5. Generar Prisma
cd backend && npm run prisma:generate
npm run prisma:migrate

# 6. Iniciar aplicación
# Mac/Linux: ./iniciar.sh
# Windows: .\iniciar.ps1
```

### Puertos usados

| Servicio | Puerto |
|----------|--------|
| Backend | 9998 |
| Frontend | 5174 |
| PostgreSQL | 5434 |
| Redis | 6379 |
| Valhalla | 8002 (opcional) |

---

## 12. MÉTRICAS CALCULADAS

| Métrica | Valor |
|---------|-------|
| % TypeScript | ~95% |
| Coverage Backend | ~25% |
| Coverage Frontend | ~20% |
| API Endpoints | ~80+ |
| Modelos Prisma | 77 |
| Servicios Backend | ~50 |
| Componentes Frontend | ~100 |
| Debt ratio (`: any`) | ~8% archivos |
| Security Score | 8/10 |

---

## APÉNDICE A: Scripts de Inicio

| Script | Plataforma | Funcionalidad |
|--------|------------|---------------|
| `iniciar.sh` | Mac/Linux | Full startup (520 líneas) |
| `iniciar.ps1` | Windows | Full startup (633 líneas) |
| `iniciar-simple.ps1` | Windows | Startup básico |

---

## APÉNDICE B: Pipeline CI

```
.github/workflows/
├── ci.yml           # Build + Tests
├── guardrails.yml   # Fitness functions
├── deploy.yml       # Deploy
├── docker-image.yml # GHCR
└── pr-validation.yml
```

---

**Documento generado automáticamente**  
**Skill**: audit-dobacksoft v4.0  
**Fecha**: 2026-03-31
