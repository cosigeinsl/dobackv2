# Contexto para agentes — Pipeline / Ingesta / Procesamiento

Subagentes que toquen ingesta de archivos, procesamiento por lotes, jobs o colas deben seguir estas reglas. Ver también `docs/agents/dbagents.md`, `backend/AGENTS.md` y raíz `AGENTS.md`.

---

## Ingesta y atomicidad

- **Subida de archivos:** asociar siempre a una organización (`req.orgId`) y, si aplica, a un vehículo y sesión. No procesar sin contexto de organización.
- **Transacciones:** operaciones que crean sesiones, eventos o registros derivados deben ser atómicas donde sea posible (transacción Prisma o equivalente) para no dejar estados a medias si falla un paso.

---

## Retry y resume

- Si existe cola de jobs (BullMQ, etc.): configurar reintentos y backoff según documentación del proyecto. No dejar jobs en estado "failed" sin límite de reintentos o dead-letter.
- Si el pipeline puede reanudarse (p. ej. por archivo o por lote): identificar por ID de archivo, jobId o clave compuesta (orgId + fileId) para evitar reprocesar dos veces el mismo dato de forma inconsistente.

---

## Idempotencia

- Donde sea posible, hacer operaciones idempotentes: mismo input → mismo resultado y mismo estado en BD. Usar upsert, "insert or ignore", o comprobar existencia antes de insertar, según el modelo de datos (ver dbagents.md para dedupe).

---

## Logging

- Usar `logger` (Winston); no `console.log`. Incluir en logs: organizationId (o orgId), vehicleId si aplica, fileId o jobId, y duración de pasos críticos para diagnóstico.
- En errores: registrar contexto suficiente (org, vehículo, archivo) sin volcar datos sensibles.

---

## Puntos de fallo y pruebas

- **Puntos de fallo típicos:** conexión BD, disco lleno, archivo corrupto, timeout en proceso pesado, cola sin Redis. Documentar o manejar cada uno (reintento, mensaje claro, estado "error" en registro).
- **Pruebas:** si hay tests de integración del pipeline, ejecutarlos antes de merge. Pruebas manuales mínimas: subir un archivo válido y comprobar que aparece la sesión/eventos en la org correcta; subir archivo inválido y comprobar que no se corrompe estado y se devuelve error claro.
