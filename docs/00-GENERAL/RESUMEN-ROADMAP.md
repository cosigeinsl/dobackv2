# Resumen del Roadmap – DobackSoft

Documento de referencia rápida del [ROADMAP-FUNCIONALIDADES-FUTURAS.md](../ROADMAP-FUNCIONALIDADES-FUTURAS.md).  
**Última actualización:** Febrero 2026

---

## Metodología de priorización

- **Impacto:** Alto / Medio / Bajo (valor de negocio y UX).
- **Esfuerzo:** Alto (>2 sem) / Medio (1–2 sem) / Bajo (<1 sem).
- **Alineación:** Alta si aprovecha código e infra existente.

---

## P0 – Funcionalidades prioritarias (críticas)

| Id   | Nombre                         | Resumen                                                                 | Estado  |
|------|--------------------------------|-------------------------------------------------------------------------|---------|
| P0.0 | **Performance y observabilidad** | Métricas, logs, traces, health checks, alertas de sistema. **GATE:** hacer antes de más features. | Pendiente |
| P0.1 | **Notificaciones en tiempo real** | Push en navegador, email para críticos, centro de notificaciones, preferencias por usuario.     | Pendiente |
| P0.2 | **Dashboard de progreso y tendencias** | Gráficas de evolución de KPIs (30/90/365 días), comparación de períodos, exportación.           | Parcial (Analytics con tendencias) |
| P0.3 | **Análisis predictivo con ML**  | Predicción de eventos críticos, scoring de riesgo, alertas predictivas.                          | Pendiente |
| P0.4 | **API pública documentada**     | OpenAPI 3.0, Swagger UI, clasificación de endpoints, SDKs.                                       | Pendiente |

---

## P1 – Alto valor

| Id   | Nombre                           | Resumen breve                                                    |
|------|----------------------------------|------------------------------------------------------------------|
| P1.1 | App móvil (React Native)         | Dashboard móvil, notificaciones nativas, acceso a métricas.      |
| P1.2 | Gamificación y retos             | Badges, logros, rankings, retos por conductor.                  |
| P1.3 | Comparador avanzado              | Multi-sesión (hasta 5), análisis estadístico, exportación.       |
| P1.4 | Integración con mantenimiento    | API e integración con ERP/CMMS, webhooks, sincronización.       |
| P1.5 | Reportes automáticos programados | Diario/semanal/mensual, envío por email, plantillas.             |

---

## P2 – Estratégicas

| Id   | Nombre                     | Resumen breve                                      |
|------|----------------------------|----------------------------------------------------|
| P2.1 | Simulador 3D de conducción | Three.js, sesiones reales, práctica sin riesgo.    |
| P2.2 | Análisis de fatiga         | Patrones de conducción, alertas de descanso.       |
| P2.3 | Biblioteca de vídeos       | Vídeos educativos, anotaciones, favoritos.        |
| P2.4 | Chat/comentarios en sesiones | Comentarios, anotaciones en timeline, compartir. |

---

## Infraestructura

- **INFRA.1:** Observabilidad y monitoreo avanzado (Prometheus/Grafana, OpenTelemetry).
- **INFRA.2:** Cache distribuido (Redis).
- **INFRA.3:** Optimización de queries N+1 (Prisma, DataLoader, índices).

---

## Plan de implementación sugerido (del roadmap)

1. **Fase 0 (GATE):** Observabilidad y performance – 3 semanas. No añadir features nuevas hasta tener baseline.
2. **Fase 1:** Notificaciones + API documentada – ~1 mes.
3. **Fase 2:** Dashboard de tendencias + Reportes automáticos – ~1 mes.
4. **Fase 3:** ML predictivo + Comparador avanzado – ~2 meses.
5. **Fase 4:** App móvil y gamificación (si hay demanda) – ~2 meses.

---

## Recomendación final (del roadmap)

1. Hacer **P0.0 (observabilidad)** primero.
2. Validar baseline y luego seguir con P0.1, P0.4, P0.2, P1.5.
3. Medir con la propia observabilidad e iterar.

Documento completo: [ROADMAP-FUNCIONALIDADES-FUTURAS.md](../ROADMAP-FUNCIONALIDADES-FUTURAS.md).
