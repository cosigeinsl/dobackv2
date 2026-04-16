# ADR-0010: Metodología propia de auditoría en 5 fases

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo; metodología aplicada desde la auditoría v9)
**Autor:** Antonio Hermoso González

## Contexto

Los sistemas complejos desarrollados a ritmo sostenido acumulan sin querer problemas que las pruebas automatizadas no detectan: incoherencias semánticas (ej. cálculos redundantes que divergen), decisiones arquitectónicas contradictorias, deuda técnica difusa, violaciones sutiles de invariantes.

Las pruebas unitarias y de integración validan su propia hipótesis pero no revisan si esa hipótesis es consistente con el resto del sistema. Se necesita un mecanismo **transversal, periódico y estructurado** de revisión.

## Decisión

Aplicar una metodología propia de auditoría en **cinco fases secuenciales**, ejecutada de forma iterativa cada ~3 meses sobre el sistema completo:

1. **BASELINE** — establecimiento de línea base: estado actual del sistema, métricas, inventarios
2. **FINDINGS** — identificación numerada de hallazgos (seguridad, calidad, coherencia, deuda)
3. **CLOSURE PLAN** — plan de cierre con tareas atómicas, ordenadas por prioridad
4. **DELTA REPORT** — informe delta de cambios realizados tras ejecutar el plan
5. **JUDGMENT DAY** — juicio final sobre el cierre efectivo de cada hallazgo

Cada auditoría queda íntegramente documentada en `docs/CALIDAD/AUDIT-vX-*/` con un conjunto fijo de artefactos (00-BASELINE.md, 01-FINDINGS.md, 02-CLOSURE-PLAN.md, 04-DELTA-REPORT.md, 05-JUDGMENT-DAY.md).

## Alternativas consideradas

- **Solo testing automatizado**: Las pruebas se han mostrado insuficientes para detectar problemas transversales (el caso KPIs duplicados es ilustrativo — dos rutas correctas independientemente, inconsistentes entre sí, ambas con tests en verde).
- **Auditoría externa (consultoría)**: Coste elevado para un equipo pequeño. Además, la metodología propia obliga a construir conocimiento interno sobre el sistema.
- **Auditorías continuas (checks en CI)**: Dentro del alcance de lo verificable automáticamente, ya las tenemos (tests, linter, tsc). Los hallazgos de auditoría son por definición los que no se automatizan fácilmente.
- **Retrospectivas estilo Scrum**: Útiles para proceso, insuficientes para calidad técnica del sistema.

## Consecuencias

### Positivas

- **Detección sistemática de problemas transversales**: cuatro auditorías mayores (v9-v12) han identificado y cerrado hallazgos que de otro modo habrían pasado inadvertidos
- **Trazabilidad completa**: cada hallazgo tiene identificador, plan de cierre, evidencia de cierre y juicio final
- **Aprendizaje acumulado**: las auditorías posteriores se apoyan en las anteriores
- **Disciplina impuesta**: la frecuencia trimestral obliga a revisar, no delega en "cuando haya tiempo"

### Negativas

- **Esfuerzo significativo**: cada auditoría completa consume del orden de 1 semana de trabajo concentrado
- **Intimida al equipo** cuando se introduce por primera vez: encuentra más problemas de los esperados
- **Puede degradar si no se aplica el JUDGMENT DAY con rigor**: si "damos por cerrados" hallazgos sin evidencia real, la metodología se devalúa

### Seguimiento

- Verificar que la distancia entre auditorías no supera 4 meses (señal de saturación operativa)
- Revisar ratio hallazgos abiertos / hallazgos cerrados tras cada auditoría: si los abiertos crecen, necesitamos más capacidad de cierre
- Evaluar cada 2 años si la metodología sigue siendo proporcionada al tamaño del sistema

## Referencias

- Auditorías completas: [`docs/CALIDAD/AUDIT-v9-CLOSABLE/`](../../CALIDAD/AUDIT-v9-CLOSABLE/), `AUDIT-v10-FULL/`, `AUDIT-v11-FULL/`, `AUDIT-v12-FULL/`
- Skill automatizada de soporte: `.claude/skills/audit-dobacksoft/`
- Sección del TFG: §5.3.3 (aseguramiento de la calidad) y §5.5.5 (validación continua)
