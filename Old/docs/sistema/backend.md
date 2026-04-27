---
title: Backend
---

# DobackSoft V3 Backend

Express 4 + TypeScript 5.8 + Prisma 6 + PostgreSQL 17 + PostGIS + Redis 7 + BullMQ 5.

## Stack

| Capa | Tecnologia |
|------|-----------|
| Runtime | Node.js 20 |
| Framework | Express 4 |
| ORM | Prisma 6 (94+ modelos) |
| Base de datos | PostgreSQL 17 + PostGIS 3.5 |
| Cache/Queue | Redis 7 + BullMQ 5 |
| Auth | JWT (HS256) + Passport (OAuth2 Google) + bcrypt |
| Maps | Valhalla 3.5.1 (map matching, speed limits) |
| AI | OpenAI SDK (GPT-4o-mini) |
| PDF | Puppeteer |
| WebSocket | ws (command-center, alerts) |

## Middleware chain

```
Request → Helmet → CORS → Compression → Cookie Parser → Body Parser
  → Request Logging (Winston + AuditContext)
  → Passport → CSRF → Rate Limiting → Routes → Error Handler
```

## Seguridad

| Aspecto | Implementacion |
|---------|---------------|
| Auth | `authenticate` middleware (JWT Bearer + Cookie) |
| Multi-tenant | `requireOrg` v2.0 (orgId del token, NUNCA del request) |
| CSRF | csrf-csrf en todas las rutas state-changing |
| Rate limiting | authLimiter + apiLimiter + requestSizeLimiter (50MB) |
| WebSocket | JWT + API Key + tickets uso unico (10s TTL) |
| Secrets | Validados por Zod en arranque (rechaza debiles en prod) |

## Workers

| Worker | Queue | Concurrencia | Funcion |
|--------|-------|-------------|---------|
| reportWorker | reports | 3 | Generacion de PDF (Puppeteer) |
| fleetmindWorker | fleetmind | 1 | Indexacion vectorial RAG |

## Cron jobs

| Job | Intervalo | Funcion |
|-----|----------|---------|
| KPI sync | Diario | Recalculo de KPIs por vehiculo |
| Cleanup | Diario | Limpieza de datos temporales |
| Health | Continuo | Verificacion de servicios |

## Docker

```yaml
services:
  db:        postgis/postgis:17-3.5    # Puerto 5433 (solo localhost)
  redis:     redis:7-alpine            # Puerto 6379 (solo localhost) + requirepass
  valhalla:  valhalla:3.5.1            # Puerto 8002 (solo localhost)
  backend:   dobacksoft-backend        # Puerto 9998
  frontend:  dobacksoft-frontend       # Puerto 5174
```

Todos los servicios con health checks. TLS terminado en Nginx (host).
