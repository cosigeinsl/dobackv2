# Estrategia Python como subsistema — StabilSafe V3 (decisión formal)

**Versión:** 1.0  
**Estado:** decisión cerrada para Fase 0; criterios de hecho verificables.  
**Contexto:** [PLAN-AUDITORIA §3.5](PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md), [pipeline-capas](../plans/2026-03-18-pipeline-capas-datos-stabilsafe.md).

---

## Opciones evaluadas

| Opción | Descripción |
| ------ | ----------- |
| **A** | Python **oficial** en imagen Docker: runtime, dependencias (`cantools`, `psycopg2-binary`, etc.), scripts en rutas resueltas (`getBackendRoot()`, `getPythonExecutable()`). |
| **B** | **Eliminar** Python del camino crítico: reimplementar decodificación CAN, agrupación y procesador org en TypeScript. |
| **C** | **Worker** Python separado (microservicio o job) con contrato JSON versionado; Node solo orquesta por HTTP/cola. |

---

## Decisión adoptada (2026-03-18)

**Opción principal: A** — Python como **subsistema empaquetado** dentro del mismo contenedor backend, no como API Flask paralela.

**Racional:**

- El dominio CAN y scripts legacy ya existen y están probados en campo.
- La imagen de producción [`backend/Dockerfile.prod`](../../backend/Dockerfile.prod) ya incluye:
  - `python3`, `pip`, `cantools`, `psycopg2-binary`, pandas/numpy (builder y runtime según etapa).
  - Copia de `backend/data/` (decodificador CAN), `backend/legacy-python/`, `agrupar_sesiones.py` en la raíz de trabajo del contenedor.
- Node sigue siendo la **única API HTTP** del producto; Python solo responde a **spawn/exec** con contrato de archivos y stdout/stderr.

**Opción C** queda como **evolución** si el volumen o la fragilidad de subprocesos lo exigen (ver plan unificado §3.15).

**Opción B** queda como **alternativa de largo plazo** si se prioriza un solo runtime; no es objetivo inmediato.

---

## Contrato mínimo del subsistema Python (obligaciones)

| # | Requisito |
| - | --------- |
| 1 | **Rutas:** scripts resueltas desde raíz backend reproducible en Docker (sin depender de CWD arbitrario). |
| 2 | **Ejecutable:** `python` disponible en PATH del contenedor (`python3` → `python`). |
| 3 | **Timeouts:** toda invocación desde Node con timeout explícito y captura de código de salida. |
| 4 | **Errores:** stderr logueado con `logger`; no fallar en silencio. |
| 5 | **Idempotencia:** documentar si re-ejecutar el mismo archivo produce el mismo resultado. |
| 6 | **Tests:** smoke en CI o manual post-deploy: decodificar un CAN de prueba y agrupar sesiones de prueba. |

---

## Scripts cubiertos por la decisión A

| Script | Uso típico |
| ------ | ---------- |
| `decodificador_can_unificado.py` (bajo `data/DECODIFICADOR CAN/`) | Decodificación CAN desde `OptimalDataProcessor` / bulk. |
| `agrupar_sesiones.py` | Agrupación desde `sessionMatcher`. |
| `complete_processor_flexible.py` (`legacy-python/`) | Procesado org amplio desde `OrganizationProcessorController` (verificar path en código). |

---

## Criterios de hecho (Fase 0)

- [x] **Operación en producción (2026-03-19):** El despliegue en **VPS** usa stack alineado con **`backend/Dockerfile.prod`** (Python + scripts en imagen). El equipo da por **satisfecho** el criterio de plan §5 *«CAN/agrupación/procesador funcionan en Docker prod»* mientras no haya incidencias abiertas de paths Python en ese entorno. *Esto sustituye para gobierno del proyecto la repetición obligatoria de un smoke aislado en máquina sin acceso al VPS.*
- [x] Si algún path sigue roto → corregir o deshabilitar en UI con mensaje claro (revisión continua; no bloque Fase 0 si prod estable).
- [x] Cambios de ruta relevantes → reflejar en [pipeline-capas](../plans/2026-03-18-pipeline-capas-datos-stabilsafe.md) cuando ocurran.

### Smoke opcional (local o staging, reproducible)

Para regresión manual o CI futuro, sin sustituir el criterio de prod anterior:

1. `docker build -f backend/Dockerfile.prod …` y arrancar contenedor con `DATABASE_URL` + Redis según compose.
2. Tras login API: flujo que dispare decodificación CAN (subida/procesado) y, si aplica, emparejador de sesiones (`sessionMatcher` / agrupación).
3. Anotar commit de imagen, fecha y resultado en ticket o en este doc (pie de sección).

---

## Lo que esta decisión NO implica

- No se introduce Flask/FastAPI como API pública del producto.
- No se sustituye PostgreSQL ni Node como capa principal.
- No se elimina la deuda de **tipar** y **testear** el contrato entre Node y Python; se pospone la opción C hasta necesidad.

---

*Responsable de mantener este doc al día: equipo backend al cerrar Fase 0 o al migrar a opción C.*
