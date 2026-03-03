# Training Module — QA Staging

**Regla**: Ejecutar SIEMPRE en STAGING antes de mergear cualquier PR que toque `/training/*`, auth training, pipeline/processGroup, summary/pdf/invalidate o layouts compartidos. **Una falla = PR NO MERGE**.

---

## T1 — Login RFID (Kiosk) + persistencia

| Campo | Valor |
|-------|-------|
| Pantalla | `/training/kiosk` |
| Pasos | UID RFID válido (seed) + Enter → redirect por rol → F5 |
| Expected | Sigue logueado (`training_token`), sin errores consola, sin scroll horizontal |
| Fail si | Sesión perdida al refresh; layout roto en móvil/tablet |
| Evidencia | Screenshot móvil + log con `RFID_LOGIN_OK` |

---

## T2 — Dev Login solo con flag activo

| Campo | Valor |
|-------|-------|
| Precondición | `TRAINING_DEV_LOGIN=true` en staging controlado |
| Pasos | `/training/kiosk` → botón "Modo pruebas" visible → login con identifier `167` |
| Expected | Login OK + audit `DEV_LOGIN_USED`. Con flag OFF: botón no existe, endpoint devuelve 404 |
| Fail si | Botón aparece con flag OFF; endpoint responde con flag OFF |
| Evidencia | Log audit + screenshot con flag ON y con flag OFF |

---

## T3 — START: 1 RUNNING global por alumno

| Campo | Valor |
|-------|-------|
| Pasos | Login alumno 167 → iniciar R1 → intentar iniciar R2 sin finalizar R1 |
| Expected | Devuelve sesión RUNNING existente (`reused: true`), no crea segunda |
| Fail si | Existen 2 sesiones `trainingStatus=RUNNING` para el mismo alumno |
| Evidencia | `sessionId` de ambas llamadas (segunda debe devolver el mismo id) |

---

## T4 — FINISH: transición correcta + reconciliación canary

| Campo | Valor |
|-------|-------|
| Pasos | Con sesión RUNNING → "Finalizar" → verificar estado; si `hasMetrics=true` verificar PROCESSED inmediato |
| Expected | `RUNNING→FINISHED` siempre; `FINISHED→PROCESSED` solo si canary>0 o pipeline OK; PROCESSED nunca retrocede |
| Fail si | `RUNNING→PROCESSED` sin pasar por `/finish`; PROCESSED cambia a otro estado |
| Evidencia | Log con `updateMany.count = 1` y `SESSION_PROCESSED` en audit |

---

## T5 — Pipeline: existingSession TRAINING no rechazada

| Campo | Valor |
|-------|-------|
| Objetivo | Verificar que el patch de `processGroup` procesa uploads aunque la Session ya exista |
| Pasos | Crear sesión training (start) → dejarla FINISHED → subir archivos del dispositivo (vehicleId/día) |
| Expected | `processGroup` detecta training session, ejecuta postprocess o skip por canary, cierra jobs con `COMPLETED + sessionIds + history` |
| Fail si | Jobs rechazados ("session existente"); jobs sin `COMPLETED` o sin entry en history |
| Evidencia | Log backend "Training existingSession detected", `sessionId`, jobs COMPLETED |

---

## T6 — Idempotencia: no duplicar métricas

| Campo | Valor |
|-------|-------|
| Pasos | Elegir `sessionId` TRAINING ya procesado (stability/speed/gps > 0) → repetir ingest/reprocess |
| Expected | Canary detecta `alreadyHasMetrics=true`, no ejecuta `UploadPostProcessor`, conteos de tablas no aumentan |
| Fail si | Conteos de `stability_events` / `speed_violations` / `gps_measurements` aumentan |
| Evidencia | Log "skipping UploadPostProcessor" + counts antes/después |

---

## T7 — Instructor: listado + detalle + links + badges

| Campo | Valor |
|-------|-------|
| Pasos | Login INSTRUCTOR → `/training/instructor/students` → entrar alumno → verificar badges → clic en sesión → detalle → abrir Visor (misma pestaña) → verificar que Comparador NO aparece |
| Expected | Badges coherentes (RUNNING / RUNNING+datos / FINISHED / PROCESSED / ERROR / INVALIDATED); sesiones clicables → detalle; Visor abre en misma pestaña; Comparador invisible para INSTRUCTOR |
| Fail si | Comparador visible para INSTRUCTOR no-admin; Visor link incorrecto |
| Evidencia | Screenshot tablet con todos los badges; screenshot mostrando Comparador oculto |

---

## T8 — Invalidación: "ENTENDIDO" + terminal + bloquea pipeline

| Campo | Valor |
|-------|-------|
| Pasos | Invalidar sesión (reason ≥ 20 chars, confirm exacto "ENTENDIDO") → verificar `INVALIDATED` → reintentar ingest, reprocess, finish vinculado |
| Expected | `INVALIDATED` es terminal: ninguna acción posterior cambia el estado |
| Fail si | `INVALIDATED` cambia a otro estado; se acepta confirm distinto de "ENTENDIDO" |
| Evidencia | Log con `updateMany.count = 0` en intento de re-procesado sobre sesión INVALIDATED |

---

## Evidencia mínima por PR

- Screenshots móvil / tablet / desktop para pruebas T1, T3, T7
- `sessionId` anotado en T3, T4, T5, T6, T8
- Log backend que pruebe: detección training en `processGroup`, canary skip, `setTrainingProcessed updateMany.count`
- **Si falta cualquier evidencia → PR NO MERGE**

---

## T9 — Aislamiento por organización

| Campo | Valor |
|-------|-------|
| Pasos | Con 2 orgs (A y B) con training: login ADMIN_TRAINING org A → ver rutas, alumnos, sesiones, audit log |
| Expected | Solo datos de org A; nunca datos de org B |
| Fail si | Aparecen rutas/alumnos/sesiones/audit de otra org |
| Evidencia | Screenshot de listados filtrados por org |

---

## T10 — Subida manual admin + routeUrl

| Campo | Valor |
|-------|-------|
| Pasos | Login ADMIN_TRAINING → Subida manual → subir archivos (ej. DOBACK777 2026-02-05) → ver Sesiones no asignadas |
| Expected | Archivos procesados; sesión UNASSIGNED creada; admin puede asignar alumno + ruta |
| Fail si | Error en subida; sesión no aparece en Sin asignar |
| Evidencia | Screenshot subida + sesión asignada |

---

## Responsive — Breakpoints

| Dispositivo | Resolución |
|-------------|------------|
| Mobile | 390×844 |
| Tablet | 768×1024 |
| Desktop | 1440×900 |

**Reglas**:
- Sin `overflow-x` en ninguna pantalla `/training/*`
- Botones ≥ 44 px alto
- Grid rutas: móvil 2 cols, tablet 3–4, desktop 4–5
- Tabla instructor: cards en móvil, tabla en tablet/desktop
- Modales caben en 390 px
