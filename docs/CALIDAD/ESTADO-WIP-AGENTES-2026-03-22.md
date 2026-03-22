# Estado WIP y contexto de agentes — 2026-03-22

> **Si venís de dirección o negocio:** con leer **«Resumen para jefatura»** suele bastar. Lo de abajo es detalle para el equipo técnico.

---

## Resumen para jefatura (qué está pasando, en claro)

- **Producto:** **DobackSoft** es la plataforma para analizar flotas (estabilidad, telemetría, mapas, informes). Este documento describe el trabajo en curso sobre esa aplicación.
- **Lo que ya está en el repositorio compartido (visible para todos):** una parte acotada: preparar **pruebas automáticas** con una herramienta llamada TestSprite, con **guía escrita** para el equipo y **sin guardar contraseñas** dentro del código.
- **Lo que está hecho en el ordenador pero aún no subido:** un **conjunto grande de cambios** que mezcla **seguridad** (menos puertas abiertas en entornos reales, revisiones de protección), **orden del programa** (cómo se organizan las pantallas y la memoria en el navegador), **pantalla de ingesta** (subida y seguimiento de archivos), **cambios en la base de datos** (bien ordenados por versiones) y **muchísima documentación** (auditorías, guías, criterios de producto).
- **Por qué no está todo subido de golpe:** no es un arreglo pequeño; son **varias líneas de trabajo a la vez**. Lo sensato es subir por **entregas** (por ejemplo solo seguridad, solo pantallas) para poder **revisar y probar** sin mezclar riesgos.
- **Efecto en plazos:** hasta que esas entregas se cierren, lo que la organización ve como «oficial» en el código sigue siendo **lo anterior**, más el bloque ya publicado de TestSprite y guías.
- **Herramientas:** se usa **Cursor** (asistente con IA) para ir más rápido en cambios y documentación; **no sustituye** las revisiones humanas ni las pruebas antes de producción.
- **Siguiente paso razonable:** **trocear** ese trabajo, probar cada trozo y subirlo; actualizar este documento cuando cambie el estado.

---

## Detalle técnico (equipo de desarrollo)

Documento de **trabajo en curso** y contexto de hilos de agentes (Cursor) respecto al repo `dobackv2`. No sustituye un informe de auditoría cerrado ni el cierre de calidad de un merge.

### 1. Alcance de la información

- **Código:** estado del *working tree* frente a `HEAD` / `origin/main` en la fecha indicada.
- **Agentes:** no hay API para listar pestañas abiertas en Cursor; los hilos se infieren por **transcripts locales** en  
  `~/.cursor/projects/Users-antoniohermoso-repos-dobackv2/agent-transcripts/<uuid>/`.

---

### 2. Ya en `origin/main` (referencia)

| Commit   | Resumen breve |
|----------|----------------|
| `29cd5b4` | TestSprite: `.testsprite/config.example.json`, `.gitignore` (`.testsprite/*` + excepción plantilla, `testsprite_tests/tmp/`), `docs/DESARROLLO/TESTSPRITE-LOCAL.md`, enlaces en READMEs; ampliación sustancial de `README.md` que estaba en stage. |

Guía operativa TestSprite: [TESTSPRITE-LOCAL.md](../DESARROLLO/TESTSPRITE-LOCAL.md).

---

### 3. WIP local (sin push) — resumen técnico

**Orden de magnitud (frente a `HEAD` en el momento del snapshot):** ~144 archivos tocados; varios miles de líneas añadidas y eliminadas (refactors + limpieza).

### 3.1 Backend / API / seguridad / CI

- Rutas: eliminación de `backend/src/routes/auth.ts`; cambios en `index.ts`, `modules/auth.routes.ts`, `training.ts`, `upload.ts`.
- **Nuevo (sin trackear en el snapshot):** `authSmokePolicy.ts`, `csrfProductionCheck.ts`, tests bajo `backend/src/config/__tests__/`, `sessions.routes.ts`, montajes en `backend/src/routes/registry/`, `pipelineOrgContext.ts` y tests asociados.
- Config: `env.ts`, `server.ts`; OpenAPI (`openapi.json`).
- Servicios / controllers: p. ej. `UnifiedFileProcessorV2.ts`, `fileSearchController.ts`.
- CI / raíz: `.github/workflows/ci.yml`, `pr-validation.yml`, `package.json`, `.env.example`, `docker-compose*.yml`.

### 3.2 Frontend

- Trazas de **migración Redux → Zustand:** borrado de `store/index.ts` y slices; nuevos stores puntuales (`alertStore`, `stabilityStore`, `telemetryStore`, etc.).
- Hooks: eliminación de `useAppDispatch` / `useAppSelector`; amplia actualización de hooks, servicios, páginas y componentes (mapas, KPIs, telemetría, exportación, filtros, formación).
- Build: eliminación de configs PostCSS legacy; cambios en `vite.config.ts`, `tailwind.config.js`, estilos globales.
- Ingesta: nuevos componentes bajo `frontend/src/components/ingestion/`, `IngestionDashboardRefactored.tsx`, piezas UI (`UnifiedCharts.tsx`), `csrfToken.ts`, `frontend/.env.example`.

### 3.3 Prisma

- Sustitución / renumeración de migraciones: carpetas antiguas eliminadas en el árbol de trabajo y nuevas con sufijos `...21000`, `...20200`, etc. **Antes de merge:** `npx prisma migrate status --schema=prisma/schema.prisma` y revisión de coherencia con equipos/entornos.

### 3.4 Scripts, documentación, Cursor / skills

- Scripts: ajustes en testing/análisis; nuevos (`smoke-stack.mjs`, `audit-all.mjs`, `ejecutar-todo-local.sh`, `install-gentleman-dots.sh`, etc.).
- Documentación nueva o en borrador: auditorías, PRD, criterios de stack frontend, guías de inicio, `ARCHITECTURE.md`, Gentleman.Dots, etc.
- Entorno agente: `.cursor/rules`, skills Gentleman / audit-full, `CLAUDE.md`, `skills-lock.json`, etc.

### 3.5 Otros

- `iniciar.sh`: cambios extensos (paridad y robustez con el flujo oficial de arranque).
- `testsprite_tests/`: artefactos de ejecución; `tmp/` ignorado por git.

**Recomendación:** fragmentar en **PRs temáticos** (seguridad backend, frontend estado/build, Prisma, docs) con DoD (`tsc`, tests relevantes, migraciones, CI).

---

### 4. Hilos de agentes recientes (por transcript)

Orden aproximado por **última modificación** del `.jsonl` (no implica pestaña activa ahora).

| Fecha (aprox.) | UUID carpeta | Tema |
|----------------|--------------|------|
| 2026-03-22 | `30f613e0-d9df-4ab4-8823-63a98e03d300` | Historiales, TestSprite/gitignore/docs, commit/push, resolución conflicto `GlobalFiltersBar`. |
| 2026-03-22 | `89b79c1a-d491-4cdf-8b75-c73845fd7d41` | Cursor: Enter para enviar mensaje en chat. |
| 2026-03-18 | `b989ceb0-0bf4-4e35-a61f-7a2e19d82438` | TestSprite, integración MCP. |
| 2026-03-18 | `fee2896a-8777-41d2-ad27-ec2179bb2ab6` | TestSprite, `iniciar.sh`, Docker. |
| 2026-03-18 | `9d1fb076-669c-49d7-ad1b-952584323c03` | Contenido Gentleman + cierre post-auditoría en código. |
| 2026-03-18 | `fe37ccc2-8d26-40ad-ba85-8eea41521a98` | Auditoría externa, informe, ampliaciones, `audit:all`. |
| 2026-03-18 | (varios) | Pipeline ingesta, seguridad focalizada, consistencia docs, Grafana CLI, Tailwind/Vite, testing audit, reglas Cursor, ideación mapas 3D, etc. |

Para correlacionar un chat concreto con el disco: abrir la carpeta `agent-transcripts/<uuid>/` y el historial en Cursor.

---

### 5. Próximos pasos sugeridos

1. Cerrar **PRs atómicos** desde el WIP anterior.
2. Tras cada bloque: actualizar este documento o archivarlo con fecha nueva en `docs/CALIDAD/`.
3. No commitear `.testsprite/config.json` ni secretos; mantener solo [config.example.json](../../.testsprite/config.example.json) y la guía [TESTSPRITE-LOCAL.md](../DESARROLLO/TESTSPRITE-LOCAL.md).

---

### 6. Historial de este documento

| Fecha      | Acción |
|------------|--------|
| 2026-03-22 | Creación — snapshot de WIP + mapa de transcripts. |
| 2026-03-22 | Añadido **Resumen para jefatura** (lenguaje claro); detalle técnico debajo. |
| 2026-03-22 | Nomenclatura de producto unificada: **StabilSafe** sustituido por **DobackSoft** en documentación y código visible; carpeta skill `.cursor/skills/dobacksoft`; demo `frontend/dobacksoft-next`; documentos renombrados (`MANDAMIENTOS_DOBACKSOFT.md`, etc.). |
