# Contexto para agentes — UI / Frontend

Subagentes que toquen pantallas, rutas, menú o permisos deben seguir estas convenciones. Ver también `frontend/AGENTS.md` y raíz `AGENTS.md`.

---

## Convenciones UI

- **Framework:** React + Vite + TypeScript. Estilos: Tailwind y MUI. Mapas: Leaflet + TomTom.
- **API:** Todas las URLs y endpoints desde `frontend/src/config/api.ts`. No hardcodear `localhost:9998` ni otras bases en componentes.
- **Logging:** No usar `console.log` en código de producto; usar el `logger` del proyecto si existe en frontend, o no dejar logs de debug en producción.
- **Prohibido:** `Math.random()` para datos o IDs que afecten persistencia o lógica; mocks en builds de producción.

---

## Rutas y menú

- **Menú oficial V3:** Panel de Control, Estabilidad, Telemetría (CAN/GPS), IA, Geofences, Operaciones, Reportes, Administración (ADMIN), Base de Conocimiento (ADMIN), Mi Cuenta. No añadir módulos fuera de esta lista.
- **Navegación principal:** `src/components/Navigation.tsx`. Menú ADMIN categorizado en 6 bloques (Vehículos, Geofences, Usuarios/Org, Ingesta, Diagnóstico, Reportes).
- **HIDE_MENU_PATHS:** Rutas que no se muestran en el menú: `['/admin', '/ai', '/alerts', '/maintenance', '/reports']`. No mostrar en menú rutas incluidas aquí sin acuerdo explícito.

---

## Permisos y roles

- **ADMIN:** ve todo el menú (incl. Administración, Base de Conocimiento, diagnósticos, observabilidad). Puede cambiar de organización en backend (vía middleware).
- **MANAGER:** solo su organización y flota; sin acceso a administración global. El menú se filtra por `allowedRoles` y `requiredPermission` en `Navigation.tsx`.

---

## Eliminación de mocks

- No servir datos mock en producción. Si hay flags o variables de entorno para "demo", deben estar documentados y no activarse por defecto en build de producción.
- Reemplazar mocks por llamadas a API real usando `config/api.ts` y headers con `organizationId` cuando el endpoint lo requiera.

---

## Pruebas manuales mínimas por pantalla

Antes de dar por cerrada una pantalla o flujo:

- Cargar la ruta sin errores de consola (404, 500, CORS).
- Con usuario MANAGER: comprobar que solo se ven datos de su organización y que no se muestran opciones de administración global.
- Con usuario ADMIN: comprobar que el menú incluye las opciones esperadas y que el cambio de organización (si existe) funciona.
- Comprobar que no aparecen IDs o datos generados con `Math.random()` en listas o detalles persistentes.
