# 02 — Closure Plan

**Audit Cycle:** 2026-04-13  
**Veredicto:** NEEDS-WORK  
**Score Técnico:** 6.7/10  
**Total Hallazgos:** 13 (5 MEDIUM, 8 LOW)

---

## Sprint 1 — Cerrar Ahora (1-2 semanas)

### Objetivo
Cerrar hallazgos MEDIUM que afectan seguridad y deuda técnica crítica.

| ID | Hallazgo | Acción | Responsable | Estatus |
|----|----------|--------|-------------|---------|
| M-001 | Login no valida formato email/contraseña | Agregar validación de formato en `backend/src/routes/auth.ts` antes de query DB | Backend | PENDIENTE |
| M-002 | Script dev con API key hardcodeada | Remover API key hardcodeada de `create-dev-organization.ts`, usar env variable | Backend | PENDIENTE |
| M-003 | 15 servicios KPI consolidar a 1 | Consolidar servicios en `backend/src/services/kpi/` a un solo servicio unificado | Backend | PENDIENTE |
| M-004 | Dashboard ejecutivo parcial | Implementar widgets de ROI, FleetHealth, OperationalSegments en `frontend/src/pages/` | Frontend | PENDIENTE |
| M-005 | Archivos training no se guardan en `uploads/training/` | Decidir: implementar storage en disco o justificar diseño DB-only | Backend | PENDIENTE |

### Criterios de Éxito
- [ ] M-001: Login valida formato email (regex) y contraseña (mínimo 8 caracteres)
- [ ] M-002: Script dev sin API keys hardcodeadas
- [ ] M-003: 1 servicio KPI unificado con tests
- [ ] M-004: Dashboard ejecutivo con 3 widgets mínimos
- [ ] M-005: Decisión documentada y justificada

---

## Sprint 2+ — Cerrar Después (1 mes)

### Objetivo
Cerrar hallazgos LOW y mejorar madurez del producto.

| ID | Hallazgo | Acción | Responsable | Prioridad |
|----|----------|--------|-------------|-----------|
| L-002 | Lens/Umbrales no implementado como UI | Crear página de configuración de umbrales en `frontend/src/pages/` | Frontend | Alta |
| L-003 | UI Admin limitada | Agregar auditoría de cambios y permisos granulares en `frontend/src/components/admin/` | Frontend | Alta |
| L-004 | No hay refresh automático de datos | Implementar polling o WebSocket para actualización automática | Frontend | Media |
| L-005 | KPIs calculados en frontend | Mover cálculos a backend, exponer vía API | Frontend/Backend | Media |
| L-006 | No hay explicación de cálculo de KPIs | Agregar tooltips o página de documentación de fórmulas | Frontend | Baja |
| L-007 | Generación síncrona de reportes | Implementar generación asíncrona con BullMQ | Backend | Media |
| L-008 | No hay exportación a Excel/CSV | Agregar endpoints de exportación en `backend/src/services/reports/` | Backend | Media |
| L-009 | Interface AI/FleetMind limitada | Mejorar UI con gráficos y visualizaciones | Frontend | Baja |

### Criterios de Éxito
- [ ] L-002: UI de configuración de umbrales funcional
- [ ] L-003: Admin panel con audit trail y permisos
- [ ] L-004: Dashboard con auto-refresh cada 30 segundos
- [ ] L-005: KPIs calculados 100% en backend
- [ ] L-006: Documentación de fórmulas accesible
- [ ] L-007: Reportes generados asíncronamente
- [ ] L-008: Exportación a Excel/CSV disponible
- [ ] L-009: AI interface con gráficos

---

## Risk Register

| ID | Riesgo | Probabilidad | Impacto | Mitigación | Owner |
|----|--------|--------------|---------|------------|-------|
| RISK-001 | Archivos training no persisten en disco | Media | Bajo | Diseño DB-only aceptable si no se requiere auditoría de archivos. Si se requiere, implementar storage. | Backend |
| RISK-002 | Dashboard ejecutivo parcial (score 2/5) | Alta | Medio | Plan Sprint 2+ para dashboard unificado con ROI, FleetHealth. | Frontend |
| RISK-003 | 15 servicios KPI consolidar | Alta | Medio | Sprint 1 para consolidación a 1 servicio unificado. | Backend |
| RISK-004 | Cobertura de tests ~30% | Media | Medio | Incrementar cobertura a 80% en Sprint 2+. | QA |
| RISK-005 | Documentación API ~60% | Media | Bajo | Completar documentación a 90% en Sprint 2+. | Docs |

---

## Exit Criteria Final

### Para cerrar auditoría (Verify mode)
- [ ] 0 CRITICAL con estado OPEN
- [ ] ≤3 HIGH con estado OPEN (con plan documentado)
- [ ] Risk Register actualizado y aprobado
- [ ] Sprint 1 completado (M-001 a M-005)
- [ ] Verify ejecutado por agente S3

### Para considerar producción multi-tenant
- [ ] Score técnico ≥ 8.0/10
- [ ] Cobertura de tests ≥ 80%
- [ ] Documentación API ≥ 90%
- [ ] Dashboard ejecutivo funcional
- [ ] Sistema de alertas con escalación
- [ ] Reportes programados y exportación

---

## Próximos Pasos Inmediatos

1. **Ejecutar Verify** — Lanzar agente S3 para verificar cierre de hallazgos MEDIUM
2. **Iniciar Sprint 1** — Asignar responsables y comenzar con M-001 (validación login)
3. **Definir criteria** — Establecer criterios de aceptación específicos para cada hallazgo
4. **Setup tracking** — Crear board de seguimiento de cierre de hallazgos

---

## Notas

- **Modo actual:** Quick Audit (Discovery initial)
- **Próximo modo:** Verify (tras cierre de Sprint 1)
- **Score objetivo:** 8.0/10 para producción multi-tenant
- **Timeline estimado:** 1-2 meses para alcanzar madurez de producción
