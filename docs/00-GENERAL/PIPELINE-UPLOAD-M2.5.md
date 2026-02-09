# Pipeline de subida y post-proceso (M2.5)

Notas de verificación y comportamiento para PR-M2.5-1 (atomicidad) y PR-M2.5-2 (retry).

---

## 1. Atomicidad sesión + metadata (UnifiedFileProcessorV2)

**Objetivo:** La creación de sesión y al menos el primer batch de metadata (GPS) ocurren en la **misma transacción** Prisma. Así, si el proceso falla justo después de crear la sesión, no queda una sesión sin datos: o bien no hay sesión (rollback) o hay sesión + primer batch de GPS.

### Comportamiento

- Constante `FIRST_METADATA_BATCH_SIZE = 100` en `UnifiedFileProcessorV2.ts`.
- Dentro de `prisma.$transaction`: (1) `session.create`, (2) si hay puntos GPS, `gpsMeasurement.createMany` con los primeros N (≤100) y actualización de `geog`.
- Los batches restantes de GPS y el resto de metadata (estabilidad, rotativo) se insertan **después** de la transacción, con reintentos propios.

### Verificación manual / test

1. **Simular fallo tras `session.create` (antes de inserts posteriores):**  
   No aplica tal cual, porque ya no hay “solo create”: el create y el primer batch van en la misma tx. Para comprobar atomicidad:
   - Opción A: forzar un fallo **dentro** de la transacción (por ejemplo lanzar error justo después de `session.create`): no debe quedar sesión creada (rollback).
   - Opción B: forzar un fallo **después** de la transacción (p. ej. en el primer `guardarMedicionesGPSArray` de los restantes): debe quedar sesión + al menos 1 GPS (primer batch ya commitado), y `measurementCount` debe reflejar solo lo insertado (primer batch + lo que se haya insertado antes del fallo).

2. **Comprobar que measurementCount no queda incoherente:**  
   Tras la tx, `measurementCount` se actualiza con `firstGpsCount` y luego con los restantes; si hay fallo en inserts posteriores, no se suma lo no insertado.

### Resumen

- **Sesión + ≥1 GPS:** garantizado en la misma transacción (hasta 100 puntos).
- **measurementCount:** coherente con lo realmente insertado (primer batch en tx + restantes en pasadas posteriores).

---

## 2. Retry post-proceso (UploadPostProcessor + IngestionService)

- **UploadPostProcessor:** si una sesión falla en la primera pasada, se reintenta **una vez** solo para esas sesiones.
- **IngestionService:** si `UploadPostProcessor.process()` **lanza** excepción, se captura y se llama de nuevo a `process()` **una vez**.

### Idempotencia y duplicados

- **Eventos de estabilidad / segmentos operacionales:** lógica actual evita o controla duplicados (p. ej. por sesión/ventana).
- **Geofence (desde M2.5-3):** los GeofenceEvents son **idempotentes**. Reprocesar la misma sesión no crea duplicados. Clave: sessionId + geofenceId + eventType + timestamp; dedupe en código y opcionalmente unique en BD (migración 20260206120000_geofence_event_dedup). “ADVERTENCIA: Hasta M2.5-3…”).

---

## 3. Greps de verificación rápida

- Maintenance multi-tenant (todos los endpoints filtran por org):
  ```bash
  grep -n "orgId\|organizationId\|Vehicle: { organizationId" backend/src/routes/maintenance.ts
  ```
- Alertas operacionales sin API acknowledge/resolve:
  - Frontend: comentarios en `handleAcknowledgeAlert` / `handleResolveAlert` en `AlertsManager.tsx`.
  - Backend: comentario en `GET /api/operations/alerts` en `operations.ts`.

---

## 4. Geofence idempotente (PR-M2.5-3)

Desde M2.5-3, los eventos de geocerca son **idempotentes**: reprocesar la misma sesión no incrementa el número de GeofenceEvents. Clave de deduplicación: **sessionId + geofenceId + eventType (ENTER/EXIT) + timestamp**. Implementación: dedupe en código (consulta previa de claves existentes, filtro, INSERT solo de nuevos) en `UploadPostProcessor.ts`; opcionalmente unique index en BD (migración `20260206120000_geofence_event_dedup`) para reforzar.
