# AGENTS.md — DobackSoft V3

Formato abierto [agents.md](https://agents.md/). README para agentes de código: contexto e instrucciones para trabajar en el proyecto.

---

## Qué es DobackSoft V3 es una plataforma multi-tenant de análisis de estabilidad y telemetría vehicular (CAN/GPS), con panel de control, eventos, alertas, geocercas, reportes y exportación PDF. **Core vendible:** flota de vehículos por organización, ingesta y procesamiento de archivos (sesiones/eventos), KPIs operativos, estabilidad, telemetría CAN/GPS, geofences, reportes programados y exportación PDF en 1 clic. El resto (IA, diagnósticos, observabilidad) es valor añadido o interno.

---

## Reglas DobackSoft V3 (estado en repo)

| Regla | Estado | Notas |
|-------|--------|--------|
| Inicio único: `iniciar.ps1` (Windows) o `./iniciar.sh` (Mac/Linux); no arrancar a mano | **OK** | Misma lógica; puertos 9998/5174 |
| URLs/API desde `frontend/src/config/api.ts` (nunca hardcodear) | **OK** | API_BASE_URL, endpoints, timeouts centralizados |
| Logging con `logger` (nunca `console.log` en código de producto) | **OK** | Código limpio (~3 archivos); scripts excluye |
| TypeScript estricto (no `any` sin justificación) | **PARCIAL** | Deuda real (v15-KARPATHY 2026-04-17): 36 archivos / 137 ocurrencias `: any` en `backend/src` (excluye tests + .d.ts). `strictNullChecks` ON, `noImplicitAny` pendiente. No agregar nuevas sin justificación. |
| Rutas sin autenticación | **OK** | Vulnerabilidad en notificaciones.ts corregida (2026-03-31) |
| Puertos fijos: backend 9998, frontend 5174 | **OK** | No cambiar |
| Menú oficial V3 (módulos fijos; no añadir módulos fuera) | **OK** | Panel, Estabilidad, Telemetría, IA, Geofences, Operaciones, Reportes, Admin, Base Conocimiento, Mi Cuenta |
| Roles ADMIN / MANAGER; filtro por organización | **OK** | MANAGER solo su org; ADMIN acceso total |
| Auth: usar `authenticate` + `requireOrg` (no `requireAuth` legacy) | **OK** | Rutas usan `authenticate`+`requireOrg` |
| Handlers usan solo `req.orgId`; prohibido `req.query.organizationId` en handlers | **OK** | Todo usa `req.orgId` |
| Flujo Subida → Procesamiento → Visualización → Comparación → Exportación PDF | **OK** | — |

Si algo no consta en repo o en esta tabla: **DESCONOCIDO**.

---

## Documentación: fuentes reales

| Necesidad | Archivo |
|-----------|---------|
| Reglas de agentes, DoD, multi-tenant | Este **AGENTS.md** (raíz) |
| Stack, inicio, módulos | [docs/DOBACKSOFT-V3-DOCUMENTACION.md](docs/DOBACKSOFT-V3-DOCUMENTACION.md) |
| Rutas y páginas frontend vigentes | [docs/FRONTEND-CATALOGO-PAGINAS.md](docs/FRONTEND-CATALOGO-PAGINAS.md) |
| Índice de documentación viva | [docs/README.md](docs/README.md) |
| README principal | [README.md](README.md) |

- Si una ruta documental no existe en el repo, tratarla como **estructura objetivo** o referencia histórica, no como SSOT actual.
- Antes de citar una ruta como fuente de verdad para otro agente, verificar que exista.

---

## Multi-tenant

- **Handlers:** usar **solo** `req.orgId` (asignado por el middleware `requireOrg`). Prohibido leer `req.query.organizationId` o `req.body.organizationId` en lógica de negocio salvo que exista un **ADMIN override** explícito y documentado en middleware.
- **ADMIN override:** el único lugar donde se permite leer `organizationId` de query/body es el middleware `requireOrg` (`backend/src/middleware/requireOrg.ts`), que para usuarios ADMIN puede fijar `req.orgId` desde `req.query.organizationId` o `req.body.organizationId`. Cualquier otro uso de query/body para organización en handlers se considera prohibido.

---

## Auth

- Usar **`authenticate`** (JWT/cookie) y **`requireOrg`** (asigna `req.orgId`) en rutas protegidas. No usar el legacy **`requireAuth`** en rutas nuevas; migrar las que aún lo usan a `authenticate` + `requireOrg`.
- Orden en rutas: `router.use(authenticate); router.use(requireOrg);` (o por ruta: `authenticate, requireOrg`).

---

## Seguridad

- **Endpoints públicos permitidos (sin auth):** `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/refresh-token` (o equivalente refresh), `GET /health`, `GET /api/health`, `GET /api/training/health`, `POST /api/training/auth/start`, `POST /api/training/auth/rfid` (y opcionalmente `POST /api/training/auth/dev-login` si `TRAINING_DEV_LOGIN=true`), `GET /api/system/maintenance-mode` (solo devuelve `{ enabled: boolean }`, sin datos de org). Todo lo demás debe estar detrás de autenticación.
- Rate limiting en `/api/auth` (login y register). Resto de `/api` con límite general.

---

## Administración y Sistema

Rutas y componentes del área "Administración y Sistema" (menú y Directorio):

| Ítem en UI | Ruta | Componente | Permiso |
|------------|------|------------|---------|
| Administración | `/administration` | ManagerAdministration | ADMIN |
| Config. Sistema | `/admin` | UnifiedAdmin | ADMIN (menú) |
| Observabilidad | `/observability` | ObservabilityPage | ADMIN (ruta y menú) |
| Base de Conocimiento | `/knowledge-base` | KnowledgeBase | ADMIN (permiso KNOWLEDGE_BASE_VIEW) |

- **Administración** (`/administration`): gestión de parques, vehículos, geocercas, zonas, usuarios MANAGER de la org y notificaciones. Una sola página con pestañas.
- **Config. Sistema** (`/admin`): panel con datos reales de usuarios y organizaciones (vía AdminAPI) y reportes automatizados.
- **Backend:** usuarios en `GET/POST/PUT/DELETE /api/users`; organizaciones en `GET/POST/PUT/DELETE /api/organizations`. AdminAPI en frontend usa `/api/users` y `/api/organizations` (no `/api/admin/users` ni `/api/admin/organizations`).
- **Batch servidor / scripts (ADMIN o MANAGER):** `POST /api/admin/process-all-cmadrid`, `POST /api/admin/regenerate-all-events` — implementación en `backend/src/routes/uploadOps.ts`, montadas desde `backend/src/routes/admin.ts` (`authenticate` + `requireOrg` + rol). **No** hay rutas batch bajo `/api/upload` (prefijo retirado para estos handlers en 2026-03).

---

## Convención de trabajo

- **PRs atómicos:** un objetivo claro por PR; cambios agrupados por archivo en un solo diff cuando sea posible.
- **Checklist de verificación:** antes de merge, pasar checklist del proyecto (modularidad, menú V3, `config/api.ts`, `logger`, `organizationId`, scripts de inicio oficiales). Ver también `.cursor/skills/dobacksoft/` y `reference.md`.
- **Documentación:** no documentar hasta cierre de fase; un documento final por fase (ver `docs/README.md`).

---

## Comandos de proyecto

| Ámbito | Setup | Dev | Build | Test |
|--------|--------|-----|-------|------|
| **Backend** | `cd backend && npm install` | `npm run dev` (o script de inicio desde raíz) | `npm run build` (tsc) | `npm test` |
| **Frontend** | `cd frontend && npm install` | `npm run dev` (o script de inicio desde raíz) | `npm run build` | `npm test` |
| **Raíz** | — | **`.\iniciar.ps1`** (Windows) o **`./iniciar.sh`** (Mac/Linux) | — | — |

---

## Prisma / migraciones

- **Nunca** cerrar un PR con migración pendiente (schema o migraciones sin aplicar/revisar).
- Comandos desde **raíz** (schema en `prisma/schema.prisma`):  
  - Generar cliente: `cd backend && npm run prisma:generate` (o `npx prisma generate --schema=../prisma/schema.prisma`).  
  - Estado: `npx prisma migrate status --schema=prisma/schema.prisma`.  
  - Aplicar en dev: `cd backend && npm run prisma:migrate` (o equivalente `prisma migrate dev` apuntando al schema).

---

## Auditoría BBDD (pre-producción, subida masiva)

- **Skill usada:** `supabase-postgres-best-practices` (`.agents/skills/`) para FKs sin índice, VACUUM/ANALYZE, índices.
- **Ejecutar todo:** `.\scripts\ejecutar-auditoria-bbdd.ps1`
- **ANALYZE tablas con stats antiguas:** `npm run maintenance:analyze-stale` (tras subida masiva o cuando la auditoría lo indique)
- **Comandos individuales** (desde `backend`): `audit:bbdd-completa`, `audit:schema-consistency`, `audit:case-studies-org`
- **Tras subida masiva:** `npm run validate:post-upload`
- **Auditoría BBDD:** ver documentación en [docs/DOBACKSOFT-V3-DOCUMENTACION.md](docs/DOBACKSOFT-V3-DOCUMENTACION.md)

---

## Docker y MCP

### Docker Compose

| Archivo | Propósito | Servicios |
|---------|-----------|-----------|
| `docker-compose.yml` | Producción | db, redis, valhalla, backend, frontend |
| `docker-compose.dev.yml` | Desarrollo | db (5434), redis (6379), valhalla (opcional) |

**Comandos útiles:**
```bash
# Levantar todo (dev)
docker compose -f docker-compose.dev.yml up -d

# Con Valhalla (map-matching)
docker compose -f docker-compose.dev.yml --profile valhalla up -d

# Ver contenedores
docker ps

# Ver logs
docker logs dobacksoft-db-dev
docker logs dobacksoft-redis-dev
docker logs dobacksoft-valhalla-dev

# Detener todo
docker compose -f docker-compose.dev.yml down
```

### MCP Docker (para agentes IA)

El proyecto incluye configuración MCP para Docker en `.mcp.json`. Permite a agentes IA gestionar contenedores.

**Requisito:** Tener `@0xshariq/docker-mcp-server` disponible via npx.

**Verificar:**
```bash
npx -y @0xshariq/docker-mcp-server --version
```

---

## Puertos y servicios

| Servicio | Puerto | Docker Compose | Notas |
|----------|--------|---------------|-------|
| Backend | 9998 | host | Health: `GET /health`, `GET /api/health` |
| Frontend | 5174 | host | Vite dev server |
| PostgreSQL | 5434 | docker-compose.dev.yml | Con PostGIS + pgvector |
| Redis | 6379 | docker-compose.dev.yml | 256MB, allkeys-lru |
| Valhalla | 8002 | `--profile valhalla` | Map-matching, límites de velocidad |

### Inicio rápido (empleados)

```bash
# 1. Clonar y entrar
git clone git@github.com:hermoso92/dobackv2.git
cd dobackv2

# 2. Copiar y configurar variables
cp .env.example .env
# ⚠️ EDITAR .env: JWT_SECRET, DATABASE_URL, REDIS_PASSWORD, OPENAI_API_KEY

# 3. Levantar infraestructura (DB + Redis)
docker compose -f docker-compose.dev.yml up -d

# 4. Levantar Valhalla (map-matching, límites de velocidad)
docker compose -f docker-compose.dev.yml --profile valhalla up -d

# 5. Instalar dependencias
cd backend && npm install
cd ../frontend && npm install

# 6. Generar Prisma y aplicar migraciones
cd backend && npm run prisma:generate && npm run prisma:migrate

# 7. Iniciar aplicación
# Mac/Linux:
./iniciar.sh
# Windows:
.\iniciar.ps1
```

**Scripts de inicio:**
- `iniciar.sh` (Mac/Linux) - Full startup automático
- `iniciar.ps1` (Windows) - Full startup automático
- `iniciar-simple.ps1` - Startup básico (sin verificación)

---

## DoD universal (Definition of Done)

Antes de dar por cerrado un cambio/PR:

1. **`tsc`** sin errores en backend y/o frontend según lo tocado.
2. **Grep de secretos:** no commitear claves, tokens ni URLs sensibles hardcodeadas.
3. **Health:** `curl -s -o Nul -w "%{http_code}" http://localhost:9998/health` → 200 (o 503 solo si backend está unhealthy por diseño).
4. **Migraciones:** `npx prisma migrate status --schema=prisma/schema.prisma` limpio (sin migraciones pendientes sin aplicar, salvo que el PR sea precisamente para añadir/aplicar una).

---

## Cómo usar estos agentes

- **Frontend (UI, rutas, menú, permisos):** leer `frontend/AGENTS.md` y `docs/FRONTEND-CATALOGO-PAGINAS.md`.
- **Auth, tenant, roles, endpoints públicos:** leer `docs/DOBACKSOFT-V3-DOCUMENTACION.md` y, si tocas auth backend, `backend/AGENTS.md`.
- **Pipeline (ingesta, procesamiento, jobs):** leer `docs/DOBACKSOFT-V3-DOCUMENTACION.md` y `backend/AGENTS.md`.
- **API Express, rutas, DTOs, errores:** leer `backend/AGENTS.md` y `docs/DOBACKSOFT-V3-DOCUMENTACION.md`.
- **Base de datos, Prisma, migraciones:** leer `backend/AGENTS.md` y `prisma/schema.prisma`.
- **Análisis de datos crudos (GPS, Estabilidad, Rotativo, CAN):** usar skill `vehicle-raw-data-analysis` en `.agents/skills/`.

**Prioridad:** el archivo AGENTS.md **más cercano** al archivo que se está editando gana sobre los demás; las instrucciones del usuario en el chat prevalecen sobre todo.
