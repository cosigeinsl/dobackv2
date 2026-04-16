# ADR-0016: Eliminar `ObservabilitySettings` del schema

**Estado:** **Aceptado — Ejecutado (2026-04-16). Cadena completa FE+BE eliminada tras rectificación de alcance**
**Fecha:** 2026-04-16
**Autor:** Antonio Hermoso González

## Rectificación (2026-04-16, misma jornada)

Al intentar ejecutar este ADR se descubrió que la premisa del contexto era **falsa**. La exploración inicial dijo "sin consumidores" pero `tsc --noEmit` reveló referencias en `ObservabilityService.ts:93,106`. La investigación posterior encontró cadena viva end-to-end:

- **Backend:** ruta `GET /api/observability/settings` activa (`routes/observability.ts:53`) + controller (`ObservabilityController.ts:755, 861`) + service (`ObservabilityService.ts:92-123`).
- **Frontend:** `api/observability.ts:412-442` + `types/observability.ts:263` + hooks `useObservabilitySettings` y `useUpdateObservabilitySettings` (`hooks/useObservabilityData.ts:208-219`).

El schema fue revertido. La tabla `observability_settings` sigue existiendo en la BD y el modelo Prisma sigue en `schema.prisma`.

**Lección:** grep por el nombre del modelo no basta cuando el código accede vía `prisma.<camelCaseModelName>` — el cliente generado oculta la referencia textual. Para cerrar un hallazgo de "sin consumidores" es obligatorio ejecutar `tsc --noEmit` después de la edición.

La dirección "eliminar si no tiene uso real" sigue siendo válida, pero el alcance era incompleto. Este ADR requiere **decisión de producto sobre el subsistema completo** antes de reintentar la ejecución. Ver `PLAN-CIERRE-HALLAZGOS.md` H-03 para las 3 opciones (eliminar cadena completa / completar implementación / mantener congelado).

## Contexto original (información parcialmente incorrecta — mantenido para trazabilidad)

El modelo Prisma `ObservabilitySettings` declara cuatro campos JSON (`logging`, `metrics`, `alerts`, `retention`) por organización. La exploración del código (ver `docs/fundamentos/PLAN-CIERRE-HALLAZGOS.md` H-03) afirmó que ningún servicio leía ni escribía estos campos. **Esa afirmación era incorrecta** (ver rectificación arriba).

Situaciones posibles que se analizaron:
1. Funcionalidad iniciada y nunca implementada
2. Funcionalidad planificada para el futuro
3. Uso dinámico no detectable por `grep`

Tras revisión, la explicación verosímil es (1): funcionalidad iniciada en el schema y nunca completada. No hay plan concreto ni ticket abierto para implementar configurabilidad de observabilidad por organización.

## Decisión

**Eliminar el modelo `ObservabilitySettings` del schema por migración.**

Misma lógica que ADR-0014 y ADR-0015: preferir eliminar código sin uso sobre mantener deuda silenciosa. Si en el futuro aparece una necesidad real de observabilidad configurable por organización, se diseñará con la forma correcta en ese momento, con los requisitos de producto claros.

## Alternativas consideradas

- **Implementar la funcionalidad ahora:** descartado. No hay requisitos de producto definidos sobre qué debería configurar cada uno de los 4 campos JSON. Implementar algo a medias sería peor que no tener nada.
- **Mantener y añadir comentario en schema:** descartado. Los comentarios de "pendiente implementar" tienden a quedarse ahí indefinidamente. Una línea `@deprecated` no cambia el hecho de que el modelo existe y puede confundir.
- **Mover a un issue de seguimiento con fecha objetivo:** válido pero solo si hay intención real de implementar. Hoy no la hay.

## Consecuencias

### Positivas

- Cierre definitivo de una deuda silenciosa (schema declara funcionalidad, backend no la tiene)
- Reducción de ruido cognitivo en el schema
- Coherencia con ADR-0014 y ADR-0015 (mismo patrón: eliminar código sin consumidores)

### Negativas

- Pérdida de la "intención declarativa" que el modelo representaba
- Si en el futuro se implementa observabilidad configurable, hay que crear el modelo de nuevo

### Seguimiento

- Ninguno. La decisión es inmutable hasta que un ADR futuro la revierta.

## Plan de ejecución

Ver `docs/fundamentos/MIGRACION-HALLAZGOS.md`. La eliminación de este modelo se ejecuta **en la misma migración Prisma** que la eliminación de `k1..k4` de `VehicleConfiguration` (ADR-0014).

## Referencias

- Hallazgo origen: [`docs/fundamentos/PLAN-CIERRE-HALLAZGOS.md`](../PLAN-CIERRE-HALLAZGOS.md) H-03
- Documentación previa: [`docs/fundamentos/parametrizacion/ADMIN-PARAMETROS.md`](../parametrizacion/ADMIN-PARAMETROS.md) §4 (será actualizada)
- ADRs coherentes: [`0014-coeficientes-k-calculo-sif.md`](./0014-coeficientes-k-calculo-sif.md), [`0015-subsistema-experimental-detectores.md`](./0015-subsistema-experimental-detectores.md)
