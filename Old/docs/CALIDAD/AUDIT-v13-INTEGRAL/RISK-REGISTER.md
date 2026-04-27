# AUDIT-v13-INTEGRAL — Risk Register

**Ciclo:** v13 | **Fecha:** 2026-04-16

---

## Riesgos Aceptados (heredados de v12 + nuevos v13)

### RISK-01: TypeScript strict:false (heredado v12)
**Severity:** MEDIUM | **Domain:** architecture
**Razón:** ~600 archivos. `strictNullChecks` ON, `noImplicitAny` pendiente.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-05

### RISK-02: God files >1,000 LOC (heredado v12, ACTUALIZADO v13)
**Severity:** HIGH | **Domain:** architecture
**v12:** 10 archivos >1,400 LOC. **v13:** 19 archivos >1,000 LOC (creció).
**Top:** enhancedPDFExportService.ts (4,556), SessionsAndRoutesView.tsx (3,313).
**Condiciones de re-apertura:** Si algún God file necesita cambio significativo → extract first.
**Owner:** Antonio Hermoso | **Actualizado:** 2026-04-16

### RISK-03: eval() en alarm_processor.py (heredado v12)
**Severity:** MEDIUM (dead code) | **Domain:** security
**Razón:** Python legacy no invocado.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-12

### RISK-04: Bundle frontend — ACTUALIZADO v13
**Severity:** LOW (rebajado de MEDIUM)
**Razón original v12:** "dual libs MUI + 4 icon libs". **Corrección v13:** AntD y shadcn NO están en package.json — el bundle sprawl es menor de lo documentado. Solo MUI (348 files).
**Owner:** Antonio Hermoso | **Actualizado:** 2026-04-16

### RISK-05: Legacy /formacion paralelo (heredado v12)
**Severity:** LOW | **Domain:** architecture
**Owner:** Antonio Hermoso | **Desde:** 2026-04-12

### RISK-06: Bus factor 1 — proyecto entero (NUEVO v13)
**Severity:** HIGH | **Domain:** operations
**Razón:** Sole builder. 895 commits, 1 persona. No se resuelve con código.
**Mitigación:** Runbook (T12-01), documentación mejorada, CLAUDE.md corregido.
**Condiciones de re-apertura:** Si se incorpora un segundo developer.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

---

*Risk Register v13 — 6 riesgos aceptados (5 heredados + 1 nuevo)*
*Revisar al inicio del ciclo v14*
