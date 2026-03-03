# Plan: Auditoría + Validación + Tests del Módulo Training

**Fecha:** 2026-02-26  
**Objetivo:** Corregir fallos del módulo Training mediante auditoría de flujos, validación centralizada y tests de integración.

---

## Fase 1: Auditoría de flujos (prioridad)

### 1.1 Flujos a documentar

| Flujo | Descripción | Endpoints | Roles |
|-------|-------------|-----------|-------|
| **Rutas para alumnos** | Alumno ve rutas disponibles; correlación con sesión por dispositivo/kiosk | `GET /api/training/student/routes` | ALUMNO |
| **Subida manual** | Admin sube archivos → sesiones TRAINING UNASSIGNED → asignación | `POST /api/training/admin/upload` | ADMIN_TRAINING |
| **Sin asignar → Asignar** | Admin asigna sesión UNASSIGNED a ruta + alumno | `GET /api/training/admin/sessions/unassigned`, `POST /api/training/admin/sessions/:id/assign` | ADMIN_TRAINING |
| **Tarjetas RFID** | Listado de tarjetas por organización; login por UID | `GET /api/training/admin/rfid`, `POST /api/training/auth/rfid` | ADMIN_TRAINING |
| **Detalle de sesión** | Instructor/Admin ve métricas (excesos, incidencias, km) | `GET /api/training/instructor/sessions/:id/summary` | INSTRUCTOR, ADMIN_TRAINING |

### 1.2 Checklist de auditoría por flujo

Para cada flujo:

- [ ] ¿Se filtra por `organizationId` en todas las rutas de backend?
- [ ] ¿El token JWT contiene `organizationId` correcto?
- [ ] ¿El frontend envía `X-Organization-ID` o equivalente cuando aplica?
- [ ] ¿El rol del usuario permite la acción?
- [ ] ¿Los datos se crean/actualizan con los campos correctos (ej. `type: 'TRAINING'`, `trainingStatus`)?

### 1.3 Entregables Fase 1

1. **Documento:** `docs/training/FLUJOS_AUDITADOS.md` con mapa de flujos por endpoint.
2. **Lista de hallazgos:** puntos donde falta filtrado por org o validación incorrecta.

---

## Fase 2: Validación centralizada

### 2.1 Middleware de organización

**Archivo:** `backend/src/middleware/trainingAuth.ts` (o extendido)

- Verificar que `req.trainingOrgId` existe en todas las rutas de Training.
- Log cuando falte o sea incoherente.

### 2.2 Helper de filtrado

**Archivo:** `backend/src/utils/trainingOrgFilter.ts` (nuevo)

```typescript
// Asegura que todas las consultas incluyan organizationId
export function ensureOrgFilter<T extends Record<string, unknown>>(
  where: T,
  orgId: string
): T & { organizationId: string } {
  return { ...where, organizationId: orgId };
}
```

- Usar en controladores que usan `where` directamente.
- Revisar que ningún `findMany`/`findFirst` se ejecute sin este filtro.

### 2.3 Validación de entrada (Zod)

**Archivos:** `backend/src/controllers/training/*.ts`

- Validar `routeId`, `studentId`, `sessionId` antes de usarlos.
- Ejemplo: `assignSession` requiere `routeId` y `studentId` válidos (UUID).

### 2.4 Entregables Fase 2 ✅ (2026-02-26)

1. ✅ Helper `backend/src/utils/trainingOrgFilter.ts`.
2. ✅ Validación Zod en `backend/src/schemas/training.ts` aplicada a: assignSession, startSession, finishSession, createRfid.
3. ✅ trainingAuth ya asigna `req.trainingOrgId`; controladores verifican `!orgId`.

---

## Fase 3: Tests de integración

### 3.1 Tests a implementar

| Test | Descripción | Flujo |
|------|-------------|-------|
| `POST /api/training/admin/upload` | Subida manual crea sesiones con `type: TRAINING`, `trainingStatus: UNASSIGNED` | Subida |
| `GET /api/training/admin/sessions/unassigned` | Devuelve solo sesiones TRAINING UNASSIGNED de la org | Sin asignar |
| `POST /api/training/admin/sessions/:id/assign` | Asigna sesión a ruta + alumno; actualiza `trainingStatus` | Asignación |
| `GET /api/training/student/routes` | Alumno solo ve rutas de su organización | Rutas |
| `GET /api/training/admin/rfid` | Solo tarjetas de la organización | RFID |

### 3.2 Estructura de tests

- Ubicación: `backend/src/controllers/training/__tests__/` o `backend/tests/integration/training/`.
- Framework: Jest o Vitest.
- Mock: Prisma mock o base de datos de test.
- Cada test: login con token, llamada a endpoint, verificar respuesta y filtrado por org.

### 3.3 Entregables Fase 3 ✅ (2026-02-26)

1. ✅ Tests en `backend/src/__tests__/integration/training.integration.test.ts`:
   - GET student/routes (rutas por org)
   - GET admin/sessions/unassigned (sesiones UNASSIGNED por org)
   - POST admin/sessions/:id/assign (asignación + validación Zod)
   - GET admin/rfid (tarjetas por org)
   - Filtrado cross-org (admin otra org no ve sesiones de esta org)
2. ✅ Script: `npm run test:training`

---

## Orden de ejecución recomendado

1. **Fase 1** (1–2 días): Auditoría manual de flujos + documento `FLUJOS_AUDITADOS.md`.
2. **Fase 2** (1 día): Implementar helper + validación Zod en endpoints críticos.
3. **Fase 3** (1–2 días): Implementar tests de integración.

---

## Referencias

- `docs/plans/2026-02-08-revision-dashboard-formacion-flujos.md` – Flujos dashboard/formación.
- `docs/plans/2026-02-08-brainstorming-ideas-ancladas.md` – Ideas de implementación.
- `docs/04-auditorias/2026-02-08-revision-rbac.md` – Revisión RBAC.
- Correcciones recientes: Admin rutas (sin vehículo), subida manual (TRAINING UNASSIGNED), RFID, detalle sesión.
