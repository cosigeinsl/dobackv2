# 🤖 AI_CONTEXT.md

Instrucciones obligatorias para cualquier IA (Cursor, Copilot, etc.) que trabaje en este proyecto.

**Si eres IA, lee esto primero.** Para detalle completo: [AGENTS.md](AGENTS.md).

---

## 1. Qué es

DobackSoft (StabilSafe V3): plataforma multi-tenant de estabilidad y telemetría vehicular (CAN/GPS). Flota por organización, ingesta de archivos, KPIs, geofences, reportes PDF.

---

## 2. Reglas críticas (NO violar)

- **URLs:** usar `frontend/src/config/api.ts` — nunca hardcodear.
- **Logging:** usar `logger` — nunca `console.log`.
- **Inicio:** usar `iniciar.ps1` — nunca arrancar backend/frontend a mano.
- **Puertos:** backend 9998, frontend 5174 — no cambiar.
- **Multi-tenant:** handlers usan solo `req.orgId`; prohibido `req.query.organizationId` en lógica.
- **Auth:** `authenticate` + `requireOrg` en rutas protegidas.

---

## 3. Si hay dudas

1. Priorizar [AGENTS.md](AGENTS.md)
2. Luego este archivo
3. Preguntar al usuario
