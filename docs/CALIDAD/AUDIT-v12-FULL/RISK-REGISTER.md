# AUDIT-v12-FULL — Risk Register

**Ciclo:** v12 | **Fecha:** 2026-04-12

Riesgos evaluados y aceptados — NO se re-reportan hasta re-apertura.

---

## Riesgos Aceptados

### RISK-01: TypeScript strict:false
**Severity original:** MEDIUM | **Domain:** architecture  
**Razón:** Migración de ~600 archivos TS. No viable en un sprint. `strictNullChecks` ya ON.  
**Condiciones de re-apertura:** Si se adopta strict mode en nuevos archivos progresivamente.  
**Mitigación:** `strictNullChecks: true` activo, `noImplicitAny` pendiente.  
**Owner:** Antonio Hermoso | **Fecha:** 2026-04-05

### RISK-02: God files (10 archivos > 1,400 líneas)
**Severity original:** HIGH | **Domain:** architecture  
**Razón:** Refactor de meses. Riesgo controlado si no se tocan. Funcionales en producción.  
**Condiciones de re-apertura:** Si algún god file necesita cambio significativo → extract first.  
**Mitigación:** Documentados en audit. No agregar lógica nueva a god files.  
**Owner:** Antonio Hermoso | **Fecha:** 2026-04-12

### RISK-03: eval() en alarm_processor.py
**Severity original:** CRITICAL → MEDIUM (dead code)  
**Razón:** Código Python legacy, no invocado por Node.js. No hay path de ejecución.  
**Condiciones de re-apertura:** Si algún script Python importa alarm_processor.py.  
**Mitigación:** Verificar periódicamente que no hay imports. Candidato a eliminación.  
**Owner:** Antonio Hermoso | **Fecha:** 2026-04-12

### RISK-04: Bundle frontend inflado (dual libs)
**Severity original:** MEDIUM | **Domain:** performance  
**Razón:** MUI + 4 icon libs + 2 chart libs + 2 map libs. Funcional. Migración costosa.  
**Condiciones de re-apertura:** Si bundle > 5MB o performance móvil es problema.  
**Mitigación:** Lazy loading en routes. No agregar nuevas libs duplicadas.  
**Owner:** Antonio Hermoso | **Fecha:** 2026-04-12

### RISK-05: Legacy /formacion paralelo a training nuevo
**Severity original:** LOW | **Domain:** architecture  
**Razón:** Ambos módulos funcionan. Migración en progreso.  
**Condiciones de re-apertura:** Si causa confusión en producción o data inconsistency.  
**Owner:** Antonio Hermoso | **Fecha:** 2026-04-12

---

*Risk Register v12 — 5 riesgos aceptados*  
*Revisar al inicio del ciclo v13*
