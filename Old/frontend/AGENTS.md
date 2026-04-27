# Frontend — AGENTS.md

Instrucciones para agentes que trabajan en el frontend de DobackSoft V3. Ver también raíz `AGENTS.md` y `docs/FRONTEND-CATALOGO-PAGINAS.md`.

---

## Stack

- **UI:** React 18
- **Build:** Vite
- **Lenguaje:** TypeScript
- **Estilos:** Tailwind CSS 4 (`@tailwindcss/vite`), MUI (Material-UI)
- **Mapas:** Leaflet, TomTom (según reglas proyecto)
- **Estado:** React Query (servidor), Zustand (`alertStore`, `stabilityStore`, `telemetryStore`), Context (auth, filtros). **SSOT:** [docs/DOBACKSOFT-V3-DOCUMENTACION.md](../docs/DOBACKSOFT-V3-DOCUMENTACION.md).

---

## API y configuración

- **Cliente API:** toda la configuración de base URL, timeouts y endpoints en **`src/config/api.ts`**. No hardcodear URLs en componentes o servicios.
- **Headers:** usar `createAuthHeaders(token)` y `createOrgHeaders(token, organizationId)` para requests autenticados; incluir `X-Organization-ID` cuando el backend lo espere.
- **WebSockets:** si se usan, deben ser configurables (URL desde env o `api.ts`), no fijas en código.

---

## Reglas UI

- **Prohibido `Math.random()` en pantallas visibles** para datos o IDs que afecten persistencia o comportamiento; solo para efectos visuales inocuos (p. ej. animaciones) si se documenta.
- **Prohibido mocks en producción:** no servir datos mock en builds de producción; usar flags o entornos para desarrollo/demo si hace falta.

---

## Roles y menú

- **ADMIN:** acceso total; menú incluye Administración, Base de Conocimiento, diagnósticos, observabilidad, reportes, etc.
- **MANAGER:** solo su empresa y flota; sin acceso a administración global ni a otras organizaciones.

**Menú MVP (6 bloques para ADMIN en dropdown):** Vehículos, Geofences, Usuarios/Org (Administración), Ingesta (Subir archivos, Ingesta automática), Diagnóstico (Diagnósticos, Observabilidad, Estado del sistema), Reportes (Reportes, Analytics). Definido en `Navigation.tsx` (`adminMenuMvpCategories`).

- **HIDE_MENU_PATHS:** rutas que no se muestran en el menú (ej. rutas legacy o en revisión): `['/admin', '/ai', '/alerts', '/maintenance', '/reports']`. Definido en `src/components/Navigation.tsx`; no añadir rutas visibles al menú que estén en esta lista sin acuerdo.

---

## Variables de entorno requeridas

| Variable | Descripción |
|----------|-------------|
| `VITE_API_URL` | URL base del backend (default: `http://localhost:9998`) |
| `VITE_TOMTOM_API_KEY` | API key de TomTom para mapas y routing |
| `VITE_GOOGLE_MAPS_API_KEY` | API key de Google Maps (opcional) |
| `VITE_RADAR_API_KEY` | API key de Radar (opcional) |

**Nunca hardcodear API keys** — usar `import.meta.env.VITE_*`. Ver `.env.example` como referencia.

---

## Comandos

| Comando | Descripción |
|---------|-------------|
| `npm install` | Instalar dependencias |
| `npm run dev` | Servidor de desarrollo (Vite, puerto 5174) |
| `npm run build` | Build de producción |
| `npm run build:check` | `tsc` + build (verificación tipos) |
| `npm test` | Tests (configuración en package.json) |
| `npm run lint` | ESLint |

Usar **`.\iniciar.ps1`** desde la raíz del proyecto para levantar backend + frontend juntos (puertos 9998 y 5174).
