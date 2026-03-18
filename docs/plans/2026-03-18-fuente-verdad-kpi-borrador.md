# Fuente de verdad KPI — borrador (Fase 3)

**Objetivo:** Evitar dudas entre `VehicleKPI`, `AdvancedVehicleKPI` y `daily_kpi` al interpretar dashboards e informes.

| Tabla / vista | Uso principal (revisar en código) | Notas |
| ------------- | --------------------------------- | ----- |
| **AdvancedVehicleKPI** | Panel ejecutivo, KPIs “ricos” por vehículo/día | Muchos campos; alineado con analítica avanzada |
| **VehicleKPI** | Vistas legacy / compatibilidad | Solapa con Advanced en métricas |
| **daily_kpi** | Agregación diaria simplificada (clave0–5, tiempos en parque) | Otro cálculo paralelo |
| **ParkKPI** | Agregación por parque + fecha | — |

**Próximo paso:** Por cada pantalla en `frontend` que muestre KPIs diarios, anotar endpoint → tabla Prisma (grep `advancedVehicleKPI`, `vehicleKPI`, `daily_kpi` en `backend/src`). Consolidar en una sola fila “canónica” por métrica cuando el producto lo permita.

**Referencias:** auditorías en `docs/04-auditorias/`, schema [prisma/schema.prisma](../../prisma/schema.prisma).
