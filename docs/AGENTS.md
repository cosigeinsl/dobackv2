# Docs — AGENTS.md

Instrucciones para agentes que crean o modifican documentación en DobackSoft. Ver raíz `AGENTS.md` para convención "no documentar hasta cierre de fase".

---

## SSOT (Single Source of Truth) y entregas por mes

- **Estado real del sistema:** se mantiene en `docs/00-GENERAL/` (p. ej. `SSOT-ESTADO-REAL-SISTEMA.md`, `MES6-CIERRE-SISTEMA.md`). Al cerrar una fase o mes, actualizar el documento de cierre correspondiente en lugar de dispersar estado en muchos archivos.
- **Stack frontend (React, Zustand, React Query, Tailwind):** `docs/FRONTEND/ARCHITECTURE.md` — actualizar ahí si cambia el estado global o el build.
- **Entregas por mes:** cada mes tiene (cuando aplica):
  - Un documento de **entrega** (qué se implementó): p. ej. `MES6-ENTREGA.md`.
  - Un documento de **cierre** (qué funciona, qué está oculto, qué falta): p. ej. `MES6-CIERRE-SISTEMA.md`.
- Los planes detallados por PR/fase pueden vivir en `docs/plans/` (ej. `2026-02-06-mes6-api-documentada-cierre.md`). Al cerrar la fase, el **único documento final** que queda como referencia es el de entrega/cierre en `00-GENERAL`.

---

## Regla: un documento final por fase

- No generar múltiples "resúmenes finales" dispersos para la misma fase. Un solo documento de cierre/entrega por fase (por mes o por hito), actualizado en `docs/00-GENERAL/`.
- Durante la fase, los borradores o planes pueden estar en `docs/plans/` o en ramas; al merge/cierre, consolidar en el documento oficial del mes.

---

## Plantilla "ENTREGA MES X"

Al redactar un documento de entrega para un mes (ej. ENTREGA MES 7), usar una estructura coherente con los existentes:

```markdown
# MES X — Entrega (objetivo del mes)

**Objetivo Mes X:** [Una línea].

---

## PR-MX-1 — [Nombre]

**Archivos:** [Lista de archivos tocados]

**Resumen:** [Qué se hizo]

**Comandos de verificación:** [curl o pasos reproducibles]

**DoD:** [ ] ítems comprobables

---

## PR-MX-2 — ...

---

## Cierre

- Enlace a documento de cierre del sistema si existe (ej. MESX-CIERRE-SISTEMA.md).
```

Ajustar secciones según lo que el mes incluya (no todos los meses tienen varios PRs numerados).
