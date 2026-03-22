# Arquitectura frontend — replanteo desde cero (DobackSoft V3)

Documento de **primera principles**: qué es el producto, qué stack hay, qué depende de qué, y qué es falsa correlación (ej. “hace falta Angular para mapas 3D de Google”). Actualizar cuando cambien decisiones de producto o versiones clave en `frontend/package.json`.

---

## 1. Qué problema resuelve el frontend

- SPA operativa: paneles, mapas 2D, telemetría, formación, admin multi-tenant.
- **No es** un juego 3D ni un visor BIM por defecto; **sí puede** incorporar vistas 3D si el negocio lo exige y el proveedor de mapas lo permite.

Toda decisión técnica debe responder: *¿reduce riesgo, coste o tiempo de entrega sin romper seguridad multi-tenant?*

---

## 2. Stack real (verificado en repo)

| Capa | Elección | Notas |
|------|----------|--------|
| Runtime UI | **React 18** | Ecosistema mapas, charts, PDF, formularios ya integrados |
| Build | **Vite 6** | ESM, proxy 9998, puerto 5174 fijo |
| TS | **5.8** | Deuda conocida en algunos servicios; no empeorar en código nuevo |
| Estilos | **Tailwind CSS 4** + **@tailwindcss/vite** | Migrado desde v3; tema en `tailwind.config.js` + `@config` en `src/index.css` |
| UI densa | MUI 5, Ant Design 5 | Conviven con utilidades Tailwind |
| Estado / server | Zustand (stores puntuales), React Query, Context | Por módulo; ver `docs/FRONTEND/ARCHITECTURE.md` |
| Mapas 2D principal | **Leaflet**, **TomTom SDK** | Reglas de producto (TomTom + OSM) |
| Google | **Routes, Geocoding, Roads, Places, etc.** | Ya en `src/services/googleMaps/`, `useGoogleMaps` — no sustituye todo el mapa salvo decisión explícita |

**Tailwind 4:** entrada CSS = `@import "tailwindcss";` + `@config "../tailwind.config.js"`. PostCSS ya **no** incluye el plugin antiguo de Tailwind (lo procesa Vite). Utilidades obsoletas v3→v4 (ej. `bg-opacity-*` en `@apply`) deben pasar a sintaxis moderna (`bg-black/50`).

---

## 3. Replanteo: “¿Si fuera Angular + 3D podríamos usar la funcionalidad 3D de Google Maps?”

**Conclusión directa: no.** El framework (Angular vs React) **no es el candado** de:

- Mapas **fotorealistas 3D**,
- **Rutas** renderizadas sobre vista 3D,
- ni experimentos WebGL del **Maps JavaScript API**.

Google expone capacidades vía **API, claves, facturación, SKUs y restricciones de región/dispositivo**. Cualquier framework que pueda cargar el JS del cliente (React, Angular, Vue, vanilla) puede **intentar** integrarlo. Angular no añade un “modo 3D exclusivo” que React no pueda replicar con el mismo loader/SDK.

Lo que **sí** condiciona un salto a “todo Google 3D”:

1. **Coste y contrato** Google Cloud vs TomTom/Leaflet actuales.  
2. **Paridad funcional**: geocercas, clusters, PDF, offline — rehacer o duplicar.  
3. **Riesgo de vendor lock-in** más fuerte en la capa visual.  
4. **Equipo**: hoy el código es React; reescribir en Angular sería **otro producto**, no un toggle.

**Interpretación útil del ejemplo 3D:** la pregunta correcta no es “¿Angular?” sino “¿Qué SKU/API de Google necesitamos, en qué pantallas, y qué abandonamos o duplicamos?”.

---

## 4. Cómo encajaría “rutas + vista 3D Google” en **este** repo (sin cambiar de framework)

Ruta hipotética **sin Angular**:

1. Habilitar en Google Cloud lo que exija el producto (p. ej. mapas avanzados / rutas según documentación vigente).  
2. Cargar el Maps JS API en React (ya tenéis patrones en `useGoogleMaps`, servicios).  
3. Nueva ruta React (`/ruta-3d-demo` o módulo formación) que monte el mapa 3D **solo donde aporte valor**.  
4. Backend: si hace falta proxy o claves server-side, sin exponer secretos al cliente.

Eso es **incremental**. Migrar a Angular sería **sustituir** el árbol de componentes entero — solo justificado por decisión de negocio, no por 3D.

---

## 5. Matriz rápida “desde cero”

| Pregunta | Respuesta corta |
|----------|------------------|
| ¿React o Angular para este código? | **React** (ya está; cambiar = reescritura). |
| ¿Tailwind 3 o 4? | **4** en repo (mejor pipeline con Vite, mantenimiento alineado con upstream). |
| ¿Framework para Google 3D? | **Cualquiera con JS**; aquí **React**. |
| ¿TomTom/Leaflet o solo Google? | **Decisión de producto**; técnica híbrida ya existe. |

---

## 6. Barra profesional (agentes y equipo)

1. **Multi-tenant y API:** `config/api.ts`, `req.orgId` en backend — no negociable.  
2. **Nuevas features mapas:** documentar proveedor (Google vs TomTom), coste, y pantallas afectadas **antes** de codificar.  
3. **No confundir** “stack molón” con “capacidad desbloqueada”; el segundo depende de **APIs y presupuesto**.  
4. Tras cambios en Tailwind, revisar `@apply` y clases deprecadas en CSS compartido.

---

## 7. Historial técnico reciente

- **2026-03:** Migración **Tailwind 3 → 4** (`tailwindcss@4`, `@tailwindcss/vite`, eliminado `@tailwindcss/aspect-ratio` del config — ratio nativo en v4). Ajuste `bg-opacity-*` → `/opacity` en `index.css`.

---

*Validar versiones con `frontend/package.json` y `npm ls tailwindcss`.*
