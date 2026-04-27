# DobackSoft — Gotchas Operativos

Cosas que todo developer/operador debe conocer ANTES de tocar el sistema.

---

## Vehículo 11.11 (DOBACK024) — Anomalía conocida

**Dispositivo:** DOBACK024 (internal alias "vehículo 11.11")
**Problema:** Baseline de Stability Index (SI) anómalo: ~0.87 vs ~0.93 normal en la flota.
**Causa raíz:** Offset de giroscopio 7x más alto que otros dispositivos. Genera ruido que el detector de eventos interpreta como micro-eventos de estabilidad.
**Fix aplicado:** `MIN_EPISODE_SAMPLES=5` en `EventDetectorWithGPS.ts`. Antes: 12.5x falsos positivos. Después: baseline normalizado.
**Commit del fix:** v12-FULL cycle (2026-04)
**Impacto si se revierte:** DOBACK024 vuelve a generar eventos falsos masivos, inflando KPIs de inestabilidad para ese vehículo. Los reportes PDF para el cliente mostrarían un vehículo en estado crítico permanente.

**Gotcha:** Si se modifica `EventDetectorWithGPS.ts`, verificar que `MIN_EPISODE_SAMPLES` sigue presente y ≥5.

---

## env.ts mata Jest workers

`backend/src/config/env.ts` llama `process.exit(1)` si la validación de variables de entorno falla. En CI, esto mata los Jest workers silenciosamente — los tests fallan sin error claro.

**Fix conocido:** Mock env.ts en tests o usar .env.test con todas las variables necesarias.

---

## Scripts en backend/scripts/ NO compilan con tsc

Los scripts en `backend/src/scripts/` se ejecutan con `tsx` o `ts-node`, NO se compilan con `tsc`. Si `tsconfig.json` excluye scripts, es intencional — no agregar al include.

---

## ts-node en producción falla con module:NodeNext

Si `tsconfig.json` usa `module: "NodeNext"`, `ts-node` en producción puede fallar por resolución de imports. Producción usa el build compilado (`dist/`), no ts-node.

---

## Redis lock bloquea scan concurrente

`ingestion:scan:lock` en Redis previene scans de ingesta concurrentes. Si un scan falla sin liberar el lock, el siguiente scan queda bloqueado indefinidamente.

**Fix:** TTL en el lock (ya debería tenerlo). Si no, `redis-cli DEL ingestion:scan:lock` en emergencia.

---

## Container uid mismatch

El container Docker corre como `uid 1001`. Los datos FTP llegan como `uid 1002`. Si hay problemas de permisos en uploads, es por este mismatch.

**Fix:** `chown 1001:1001` en el directorio de datos FTP, o usar un volume con permisos correctos.

---

## Detectores de eventos DUALES

Existen DOS detectores de eventos de estabilidad:
- **EventDetectorWithGPS** — CANÓNICO. Usado por regeneración y pipeline principal.
- **StabilityEventService** — LEGACY. Usado por algunos reportes y scripts de test.

**Regla:** Cualquier fix de detección DEBE ir en `EventDetectorWithGPS`. Si `StabilityEventService` diverge, los counts almacenados vs calculados pueden no coincidir.

---

## Training data isolation

Las sesiones de training tienen `type: 'TRAINING'` en la tabla `Session`. TODAS las queries que calculan KPIs operativos DEBEN filtrar `type: { not: 'TRAINING' }`.

**KPIEngine.ts (línea 57)** ya filtra. Verificar que otros servicios que consumen sesiones también filtren.
