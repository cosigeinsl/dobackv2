# DobackSoft (StabilSafe V3) — Informe definitivo

**Fecha:** 2026-03-08  
**Versión:** 1.0  
**Tipo:** Documento maestro de referencia

---

## 1. Resumen ejecutivo

DobackSoft (StabilSafe V3) es una plataforma multi-tenant de análisis de estabilidad y telemetría vehicular (CAN/GPS), con panel de control, eventos, alertas, geocercas, reportes y exportación PDF.

**Core vendible:** flota de vehículos por organización, ingesta y procesamiento de archivos (sesiones/eventos), KPIs operativos, estabilidad, telemetría CAN/GPS, geofences, reportes programados y exportación PDF en 1 clic. El resto (IA, diagnósticos, observabilidad) es valor añadido o interno.

---

## 2. Arquitectura y stack

| Capa | Tecnología |
|------|------------|
| Frontend | React, TypeScript, Vite, Tailwind, Material-UI |
| Backend | Node.js, Express, Prisma |
| Base de datos | PostgreSQL (PostGIS para geodatos) |
| Autenticación | JWT, cookies httpOnly |
| Inicio | `.\iniciar.ps1` (PowerShell) — puertos 9998 (backend), 5174 (frontend) |

---

## 3. Módulos oficiales (menú V3)

| Módulo | Ruta | Descripción |
|--------|------|-------------|
| Panel de Control | `/` | KPIs, modo TV Wall, gráficas |
| Estabilidad | `/estabilidad` | Análisis de estabilidad vehicular |
| Telemetría | `/telemetry` | Datos CAN/GPS, mapa, alarmas |
| IA | `/ai` | Inteligencia artificial |
| Geofences | `/geofences` | Geocercas y zonas |
| Operaciones | `/operations` | Eventos, alertas, mantenimiento |
| Reportes | `/reports` | Reportes programados |
| Administración | `/administration` | Gestión de parques, vehículos, usuarios (ADMIN) |
| Base de Conocimiento | `/knowledge-base` | Conocimiento interno (ADMIN) |
| Mi Cuenta | `/account` | Perfil de usuario |

---

## 4. Reglas StabilSafe V3

| Regla | Estado |
|-------|--------|
| Inicio único con `iniciar.ps1` | OK |
| URLs/API desde `frontend/src/config/api.ts` | OK |
| Logging con `logger` (no `console.log`) | Parcial |
| Puertos fijos 9998/5174 | OK |
| Menú oficial V3 inmutable | OK |
| Roles ADMIN / MANAGER; filtro por organización | OK |
| Auth: `authenticate` + `requireOrg` | Parcial |
| Handlers usan solo `req.orgId` | Parcial |
| Flujo Subida → Procesamiento → Visualización → Exportación PDF | OK |

---

## 5. Multi-tenant y seguridad

- **Handlers:** usar solo `req.orgId` (asignado por `requireOrg`).
- **ADMIN override:** el único lugar donde se permite leer `organizationId` de query/body es el middleware `requireOrg`.
- **Endpoints públicos:** `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/refresh-token`, `GET /health`, `GET /api/health`.
- **Rate limiting** en `/api/auth`.

---

## 6. Artificial World — integración

DobackSoft sirve como **primer caso emblemático** del spin-off Artificial World:

- Workspace funcional en `apps/artificial-world/`
- World Reveal como primera experiencia pública
- Snapshot local del repo con fuentes reales
- Comparación contra referencias internas y repos públicos
- Memoria persistente local para sesiones comparativas

**Claims permitidos:** DobackSoft es el primer caso real y auditable para validar Artificial World.

---

## 7. Auditoría y correcciones (2026-03-08)

### Correcciones aplicadas

- **mapRoutes:** `POST /static-route` — añadido `requireOrg` para aislamiento multi-tenant.
- **console.log → logger:** migrados scripts en `backend/src/scripts` y `scripts/`.
- **TrainingFireRescueSimulatorPage:** refactor modular (componentes <300 líneas).
- **logger para scripts:** creado `scripts/utils/logger.js`.

### Estado de build

| Ámbito | Resultado |
|--------|-----------|
| Backend `npm run build` | OK |
| Frontend `npm run build` | OK |
| apps/artificial-world | OK |

---

## 8. Comandos de proyecto

| Ámbito | Setup | Dev | Build |
|--------|------|-----|-------|
| Backend | `cd backend && npm install` | `npm run dev` | `npm run build` |
| Frontend | `cd frontend && npm install` | `npm run dev` | `npm run build` |
| Raíz | — | **`.\iniciar.ps1`** | — |

---

## 9. Definition of Done

Antes de cerrar un cambio/PR:

1. `tsc` sin errores en backend y/o frontend.
2. Grep de secretos: no commitear claves ni tokens.
3. Health: `curl -s -o Nul -w "%{http_code}" http://localhost:9998/health` → 200.
4. Migraciones: `npx prisma migrate status --schema=prisma/schema.prisma` limpio.

---

## 10. Referencias

- `AGENTS.md` — instrucciones para agentes de código
- `docs/CALIDAD/CORRECCIONES-AUDITORIA-2026-03-08.md` — auditoría detallada
- `docs/00-GENERAL/ARTIFICIAL-WORLD-SSOT.md` — estado Artificial World
- `docs/artificial-world/` — documentación del spin-off
