# Contrato DTOs compartidos (Backend ↔ Frontend)

**Objetivo:** Mantener sincronizados los tipos que se usan en backend y frontend para evitar desvíos silenciosos.

---

## DTOs críticos

### ReportJobDTO

| Campo | Backend | Frontend | Notas |
|-------|---------|----------|-------|
| Definición | `ReportsController.ts` (interface local) | `frontend/src/types/reports.ts` | **Mantener sincronizados** |
| `input.module` | `telemetry \| stability \| panel \| comparative \| dashboard` | `telemetry \| stability \| panel \| comparative` | Backend tiene `dashboard`; frontend puede faltar |
| `input.params` | `Record<string, any>` | Estructura explícita (from, to, vehicleId, etc.) | Validar que coincidan |
| `input.options` | Backend | — | Frontend puede usar `meta` |

**Acción:** Al modificar ReportJobDTO en uno, actualizar el otro. Si se crea `shared-types/`, extraer aquí.

---

### ReportQueueStatus

| Ubicación | Frontend |
|-----------|----------|
| `frontend/src/types/reports.ts` | `ReportQueueStatus` |

**Acción:** Si el backend devuelve este tipo, asegurar que la estructura coincida con la respuesta real del endpoint.

---

### Otros DTOs a revisar

- `ReportTemplate`, `ReportSection`, `ReportSchedule` — en `frontend/src/types/reports.ts`
- DTOs de sesiones, vehículos, geofences — si hay duplicación backend/frontend

---

## Regla

**Un solo contrato.** Si el tipo existe en backend y frontend, debe ser idéntico o documentar las diferencias intencionadas. En duda: backend es fuente de verdad para la API.
