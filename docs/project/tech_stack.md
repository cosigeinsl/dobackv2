# Tech stack — DobackSoft (StabilSafe V3)

**Propósito:** Metadatos para auditorías automatizadas (p. ej. ln-620-codebase-auditor). Resumen en [PROYECTO-REVISION-100.md](../00-GENERAL/PROYECTO-REVISION-100.md).

## Backend

- **Runtime:** Node.js
- **Framework:** Express
- **Lenguaje:** TypeScript (strict)
- **ORM / DB:** Prisma, PostgreSQL
- **Auth:** JWT (cookie httpOnly + Bearer), Passport (Google OAuth opcional)
- **Otros:** Redis (opcional), BullMQ (colas), rate limiting, CORS

## Frontend

- **Framework:** React 18
- **Build:** Vite
- **UI:** MUI (Material-UI), Tailwind CSS
- **Lenguaje:** TypeScript (strict)
- **Estado:** React state / contexto; sin Redux
- **Mapas:** Leaflet, TomTom (obligatorios por AGENTS.md)

## Infra y herramientas

- **Puertos fijos:** Backend 9998, Frontend 5174
- **Inicio único:** `.\iniciar.ps1` (PowerShell)
- **Tests:** Jest (backend), Vitest (frontend)
- **Linting:** ESLint

## Ubicación de manifests

- `backend/package.json`
- `frontend/package.json`
- `prisma/schema.prisma` (raíz)
