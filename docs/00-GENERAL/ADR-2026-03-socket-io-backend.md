# ADR: Socket.IO en backend (StabilSafe V3)

**Fecha:** 2026-03-18  
**Estado:** **Ejecutada — opción A** (2026-03-18)

## Contexto

- El paquete **`socket.io`** estaba en `backend/package.json`.
- Existía `backend/src/utils/SocketServer.ts` (no instanciado en arranque).
- El frontend **no** usaba `socket.io-client`.
- Tiempo real en producto: **`ws`** (`WebSocketServer`).

## Decisión

**A — Eliminar:** Quitar la dependencia `socket.io` y el archivo `SocketServer.ts`. No sustituir por Socket.IO; mantener `ws` donde ya se usa.

## Ejecución

- Eliminado `socket.io` de `backend/package.json` y árbol `node_modules` vía `npm install`.
- Eliminado `backend/src/utils/SocketServer.ts`.
- Ajustado `GET /api/emergency-dashboard/ws` para no referenciar `/socket.io/` (mensaje alineado con stack `ws`).

## Consecuencias

- Menos superficie de dependencias y cero confusión “¿tenemos Socket.IO?”.

## Referencias

- Plan: [PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md](PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md) §7 Fase 4.
