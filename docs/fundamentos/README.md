# Fundamentos de DobackSoft StabilSafe

> **Documento vivo.** Esta carpeta es la base de referencia técnica del proyecto: qué es el sistema, por qué está construido así y cómo razonar sobre él. Complementa al código — no lo sustituye — pero evita tener que reconstruir el razonamiento cada vez que se aborda un cambio arquitectónico.

Si algo en esta carpeta **contradice al código en producción**, el código tiene razón y este documento está desactualizado. Avisar antes de actuar.

## Estado — esta carpeta es estándar interno

**Desde 2026-04-16 esta carpeta es la capa cero del proyecto.** Todo cambio significativo debe pasar por el [`CHECKLIST-CAMBIO.md`](./CHECKLIST-CAMBIO.md) antes de implementarse. Toda auditoría, onboarding o revisión mayor empieza por la lectura de [`FUNDAMENTOS-PROYECTO.md`](./FUNDAMENTOS-PROYECTO.md) y el índice [`adr/README.md`](./adr/README.md).

## Cuándo usar esta carpeta

- Al abordar un cambio arquitectónico significativo → leer `FUNDAMENTOS-PROYECTO.md` primero
- Al incorporar un nuevo colaborador (humano o IA) → onboarding por aquí
- Antes de ejecutar skills de auditoría (`audit-dobacksoft`, `vehicle-raw-data-analysis`) → cargar contexto
- Antes de tomar decisiones de refactor → consultar los ADRs relacionados
- Al preparar una nueva funcionalidad → glosario + algoritmos relevantes

## Estructura

| Archivo / carpeta | Propósito | Mantenimiento |
|---|---|---|
| [`FUNDAMENTOS-PROYECTO.md`](./FUNDAMENTOS-PROYECTO.md) | Documento maestro del proyecto, explicación técnica integral | Manual (revisión trimestral coincidiendo con auditorías) |
| [`CHECKLIST-CAMBIO.md`](./CHECKLIST-CAMBIO.md) | **Checklist obligatorio antes de aceptar un cambio significativo** (3 preguntas: invariantes, ADRs, docs afectadas) | Manual |
| [`PLAN-CIERRE-HALLAZGOS.md`](./PLAN-CIERRE-HALLAZGOS.md) | Plan de cierre de los hallazgos detectados en la documentación inicial | Manual; actualizar estados a medida que se cierran |
| [`GLOSARIO.md`](./GLOSARIO.md) | Términos del dominio con definición única | Manual (según evolucione el dominio) |
| [`adr/`](./adr/) | Architecture Decision Records numerados | Manual (uno por decisión arquitectónica mayor) |
| [`algoritmos/`](./algoritmos/) | Algoritmos de detección, cálculos de KPIs, lógica de negocio no trivial | Manual |
| [`parametrizacion/`](./parametrizacion/) | Parámetros modificables en runtime, efecto, rangos admitidos | Manual (actualizar cuando se añaden opciones admin) |
| [`runbooks/`](./runbooks/) | Procedimientos de recuperación ante incidentes | Manual (añadir entrada tras cada incidente significativo) |
| [`_generated/`](./_generated/) | Documentación autogenerada desde el código (modelo de datos, endpoints, despliegue, dependencias, OpenAPI) | Automático (scripts en `scripts/`) |
| [`scripts/`](./scripts/) | Scripts que regeneran `_generated/`. Orquestador: `regenerate_all.sh` | Manual |

## Política de versionado

- **No borrar** entradas desactualizadas: marcar con nota de obsolescencia y fecha
- **ADRs**: una vez aceptados son inmutables. Si se cambia la decisión → nuevo ADR que supersede al anterior
- **`_generated/`**: regenerar al menos en cada release mayor. Idealmente, vía hook pre-commit o CI

## Historial

| Fecha | Origen | Notas |
|-------|--------|-------|
| 2026-04-16 | Creación inicial | Extracción y consolidación del TFG v20 (Antonio Hermoso) + identificación de gaps de documentación |
| 2026-04-16 | 13 ADRs retroactivos | Registro de decisiones arquitectónicas mayores (Prisma, multi-tenant, Valhalla, pgvector, Redis, Express, TypeScript, SPA, BullMQ, auditoría 5-fases, formación desacoplada, JWT HttpOnly, encapsulación LLM) |
| 2026-04-16 | Algoritmos y parametrización | Detectors de estabilidad con umbrales literales + inventario de configuración modificable. Hallazgos: `ImprovedStabilityCalculator` código muerto, `ObservabilitySettings` sin consumidores, coeficientes k1/k4 hardcoded en lugar de leer BD, k2/k3 sin uso, `OverspeedProcessorService` sin tests |
| 2026-04-16 | `_generated/` ampliado | Añadidos mapa de dependencias (66 controllers, 257 services, 35 huérfanos) y OpenAPI 3.1.0 spec (801 endpoints extraídos) |
| 2026-04-16 | Congelación como estándar interno | Creado `CHECKLIST-CAMBIO.md` (3 preguntas obligatorias) y `PLAN-CIERRE-HALLAZGOS.md` (5 hallazgos priorizados con criterio de aceptación por cada uno). Rectificado H-04: el stub no puede eliminarse aisladamente por dependencia del subsistema experimental deprecated |
| 2026-04-16 | H-05 cerrado | Tests de `OverspeedProcessorService` escritos (23 casos, 6 grupos) siguiendo patrón del proyecto |
| 2026-04-16 | ADRs 0014-B, 0015-A, 0016 aceptados | Decisión: eliminar `k1..k4` de `VehicleConfiguration`, eliminar subsistema experimental de detectors, eliminar `ObservabilitySettings` |
| 2026-04-16 | H-04 cerrado | Eliminados 6 archivos experimentales (`ImprovedStabilityCalculator.ts`, `AdvancedEventDetector.ts`, `CompoundEventDetector.ts` + test, `EventDetectorFactory.ts` + test). Tipo `DetectionResult` trasladado a `EventDetectorWithGPS.ts`. Services en mapa de dependencias: 257 → 253 |
| 2026-04-16 | Preparada migración Prisma | `MIGRACION-HALLAZGOS.md` con diff exacto, comandos, checklist y plan de rollback. Ejecución pendiente (manual) para cerrar H-01, H-02, H-03 |
| 2026-04-16 | H-01 y H-02 cerrados | Migración aplicada vía `prisma db push` (convención del proyecto, no `migrate dev`). Verificación previa: 8 filas en `VehicleConfiguration`, 0 atípicas en `k1..k4`. `tsc --noEmit` verde. `ADMIN-PARAMETROS.md` §6 actualizado retirando las filas de `k1..k4` |
| 2026-04-16 | H-03 cerrado (segundo intento) | Primer intento falló: `tsc` detectó cadena viva. Investigación profunda reveló que `ObservabilityPage` no consumía los hooks de settings — cadena muerta end-to-end. Eliminada la cadena completa: rutas, controller handlers, service methods, API frontend, types, hooks, modelo Prisma. `tsc` verde. Tabla BD eliminada (0 filas). Lección documentada: grep no basta, `tsc --noEmit` obligatorio |
