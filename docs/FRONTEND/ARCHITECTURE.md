# Frontend — arquitectura y stack (SSOT)

**Fuente de verdad** para el stack del SPA (`frontend/`). Las reglas de negocio y agentes siguen en [AGENTS.md](../../AGENTS.md) (raíz) y [frontend/AGENTS.md](../../frontend/AGENTS.md).

---

## Stack

| Área | Elección en código |
|------|-------------------|
| Runtime | React 18 |
| Build | Vite 6, puerto **5174** (fijo) |
| Lenguaje | TypeScript 5.8 |
| Estilos | Tailwind CSS 4 (`@tailwindcss/vite`), MUI 5, Ant Design 5 |
| Datos servidor / caché | TanStack React Query 5 |
| Estado cliente | **Zustand 5** en stores puntuales (`alertStore`, `stabilityStore`, `telemetryStore` en `src/store/`) |
| Estado UI / sesión | **React Context** (auth, filtros, tema, modo app, formación, etc.) |
| HTTP | `src/config/api.ts` + `src/services/*` y `src/api/*` |
| Mapas | Leaflet, TomTom SDK |

**No hay Redux Toolkit ni store Redux global** en el código actual. Cualquier doc que cite “Redux” como estado activo está desactualizado.

---

## Punto de entrada

- `frontend/src/main.tsx` — providers (React Query, MUI, Auth, filtros).
- `frontend/src/config/api.ts` — URLs y endpoints (no hardcodear base URL).

---

## Onboarding

1. Variables: ver `frontend/.env.example`.
2. Arranque con backend: desde raíz, `.\iniciar.ps1` (Windows) o `./iniciar.sh` (macOS/Linux).
