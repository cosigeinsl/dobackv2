# Cómo usar ln-620-codebase-auditor en DobackSoft

**Objetivo:** Entender todo el codebase y ver posibles mejoras en todos los ámbitos (seguridad, build, arquitectura, calidad, dependencias, dead code, observabilidad, concurrencia, lifecycle). La skill **no aplica cambios**; solo genera un informe de auditoría.

---

## 1. Requisitos que ya tienes cubiertos

- **Manifests:** `backend/package.json`, `frontend/package.json`, `prisma/schema.prisma`.
- **Metadatos para la skill:**
  - `docs/project/tech_stack.md` — stack técnico (Node, Express, TS, Prisma, PostgreSQL, React, Vite, MUI, Tailwind).
  - `docs/project/principles.md` — principios de calidad y reglas del proyecto (multi-tenant, auth, menú V3, logger, config/api.ts, DoD).

Opcional: si usas Linear y quieres que la skill cree una tarea de refactoring, añade `docs/tasks/kanban_board.md` con el Team ID.

---

## 2. Instalación de la skill

Desde la raíz del proyecto (o con Codex/Cursor según dónde estén tus skills):

```powershell
npx skills add levnikolaevich/claude-code-skills@ln-620-codebase-auditor -g -y
```

La skill ln-620 actúa como **coordinador** y delega en 9 workers (ln-621 a ln-629). Si al ejecutar te indica que faltan workers, instala el paquete completo de skills de ese repo (p. ej. todas las ln-62x del mismo autor).

---

## 3. Cómo invocarla para tu propósito

**En Cursor (este asistente):** Pide explícitamente que se ejecute la auditoría, por ejemplo:

- *“Ejecuta la auditoría del codebase con la skill ln-620-codebase-auditor”*
- *“Run the codebase auditor (ln-620) for this project”*

El agente cargará la skill, leerá `docs/project/tech_stack.md` y `docs/project/principles.md`, descubrirá dominios (p. ej. `backend/src/`, `frontend/src/`), lanzará los 9 auditores y generará un **informe único** con puntuaciones y hallazgos.

**Nota:** La skill puede usar MCPs (p. ej. búsqueda de documentación) para contrastar con buenas prácticas. Si no tienes esos MCPs configurados, la fase de “research” puede ser más limitada, pero el resto del flujo sigue.

---

## 4. Dónde leer el resultado y cómo usarlo

- El **informe** se te presenta en la conversación (o en el artefacto que el agente genere). No hay ruta fija en disco; depende de cómo se invoque la skill.
- **Cruzar con tu análisis humano:** Compara el informe con:
  - `docs/00-GENERAL/ANALISIS-EXHAUSTIVO-HUMANO-TECNICO.md` (rutas, menú, qué falta/sobra).
  - `docs/00-GENERAL/PROYECTO-REVISION-100.md` (mapa backend/frontend, auth, roles, gaps).
- **Priorizar:** Usa las puntuaciones y hallazgos de ln-620 para decidir mejoras (por ejemplo: seguridad, dead code, dependencias) y alinear con las reglas de AGENTS.md y tus reglas de usuario.

---

## 5. Resumen rápido

| Paso | Acción |
|------|--------|
| 1 | Tener `docs/project/tech_stack.md` y `docs/project/principles.md` (ya creados). |
| 2 | Instalar la skill: `npx skills add levnikolaevich/claude-code-skills@ln-620-codebase-auditor -g -y`. |
| 3 | En Cursor, pedir: *“Ejecuta la auditoría del codebase con ln-620-codebase-auditor”*. |
| 4 | Revisar el informe generado y cruzarlo con ANALISIS-EXHAUSTIVO y PROYECTO-REVISION-100. |

Si quieres que el asistente ejecute la auditoría ahora, dilo explícitamente en el chat.
