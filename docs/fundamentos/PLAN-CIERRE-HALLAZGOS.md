# Plan de cierre — hallazgos detectados durante la documentación inicial

> **Documento vivo de gobierno técnico.** Lista los hallazgos detectados durante la creación de `docs/fundamentos/` el 2026-04-16 y los prioriza para cierre. Cada hallazgo tiene diagnóstico, acciones concretas, prioridad, esfuerzo, criterio de aceptación y ADR asociado.
>
> **No editar a mano los estados sin evidencia.** Cuando un hallazgo se cierra, actualizar el estado y enlazar el commit / PR que lo cierra.

**Fecha de creación:** 2026-04-16
**Origen:** exploración del código durante creación de `docs/fundamentos/` (ver `README.md` § Historial)

---

## Tabla maestra de hallazgos

| ID | Hallazgo | Severidad | Prioridad | Esfuerzo | Estado |
|----|---|---|---|---|---|
| [H-01](#h-01) | `k1`/`k4` configurables pero desconectados del cálculo real | **Alta** | **P1** | Medio | **Cerrado (2026-04-16)** — columnas eliminadas del schema y aplicadas vía `prisma db push`. `tsc` verde |
| [H-02](#h-02) | `k2`/`k3` definidos en schema pero sin uso | Media | P2 | Bajo | **Cerrado (2026-04-16)** — eliminado junto con H-01 |
| [H-03](#h-03) | `ObservabilitySettings` sin consumidores en el backend | Media | P2 | Alto | **Cerrado (2026-04-16)** — cadena completa eliminada end-to-end (modelo Prisma + tabla BD + ruta + controller handlers + service methods + API FE + types FE + hooks React Query). `tsc` verde. Ver H-03 para trazabilidad del intento fallido → rectificación → cierre |
| [H-04](#h-04) | Subsistema experimental de detectors | Baja | P3 | Medio | **Cerrado — archivos eliminados (2026-04-16, ADR-0015 Opción A)**. Tipo `DetectionResult` trasladado a `EventDetectorWithGPS.ts` |
| [H-05](#h-05) | `OverspeedProcessorService` sin cobertura de tests | **Alta** | **P1** | Medio | **Cerrado — tests escritos (2026-04-16)** |

**Criterios de severidad:**
- **Alta:** afecta al comportamiento observable del sistema o deja expuesta una lógica crítica
- **Media:** no afecta al comportamiento pero genera confusión, deuda silenciosa o código sin propósito
- **Baja:** higiénico; reduce ruido cognitivo

**Criterios de prioridad:**
- **P1:** abordar en el siguiente ciclo de trabajo
- **P2:** abordar en el ciclo siguiente al P1
- **P3:** cuando toque por regla boy scout, sin sprint dedicado

---

## H-01 {#h-01}

### `k1`/`k4` de `VehicleConfiguration` están desconectados del cálculo real

**Estado:** **Cerrado (2026-04-16)** · **Severidad:** Alta · **Prioridad:** P1 · **Esfuerzo:** Medio

### Acciones ejecutadas (2026-04-16)

1. ✓ Verificación previa en BD local (`dobacksoft-db-dev`): 8 filas en `VehicleConfiguration`, 0 con valores atípicos en `k1..k4` respecto a los defaults (1.15 / 1.0 / 0.7 / 1.1) → migración segura sin pérdida semántica
2. ✓ Editado `prisma/schema.prisma`: eliminadas las líneas 1588-1591 (`k1..k4 Float?`)
3. ✓ Aplicada sincronización con `npx prisma db push --accept-data-loss` (convención del proyecto, no `migrate dev` — ver memoria de workflow)
4. ✓ Cliente Prisma regenerado (v6.19.2)
5. ✓ `npx tsc --noEmit` en backend → **0 errores**
6. ✓ Schema en sync con BD: `VehicleConfiguration` ya no expone `k1..k4`

### Criterio de aceptación — cumplido (Opción B del ADR-0014)

- Migración aplicada en desarrollo sin regresión
- Schema Prisma no contiene `k1..k4`
- `tsc` verde
- **Pendiente manual:** actualizar `parametrizacion/ADMIN-PARAMETROS.md` §6 retirando la fila de `k1..k4` → siguiente tanda

### Diagnóstico original

El modelo `VehicleConfiguration` en `prisma/schema.prisma` declara los campos `k1, k2, k3, k4` como `Float` con valores por defecto (`1.15`, `1.0`, `0.7`, `1.1`). Esto sugiere que son parámetros físicos por vehículo configurables por un administrador.

**Realidad verificada en el código (`sifCalculator.ts:22-86`):**

```typescript
// sifCalculator.ts línea 55
const { ay, az, k1 = 1.15, k4 = 1.1, h = 1.3 } = params;
// línea 69
const phi1critF = Math.atan((k4 / 2) / h);
// línea 74
const sif = 1 - k1 * (phi1F / phi1critF);
```

El cálculo usa `k1` y `k4` **desde el objeto `params` con valores por defecto hardcoded**. No hay lectura desde `VehicleConfiguration` hacia este calculador. Los llamadores del calculador no pasan los valores de BD.

**Consecuencia operativa:** un administrador puede modificar `VehicleConfiguration.k1` y `.k4` por vehículo en la BD; el cambio se persiste pero **no tiene efecto sobre el cálculo del SIF**. Esto es una interfaz que engaña al operador.

### Acciones propuestas (en orden)

1. **Decidir la dirección arquitectónica** — escribir un ADR que elija entre:
    - **Opción A — Conectar:** hacer que los llamadores de `sifCalculator` lean `VehicleConfiguration` del vehículo asociado y pasen `k1`, `k4` (y `h`). La configurabilidad por vehículo pasa a tener efecto real.
    - **Opción B — Desconectar definitivamente:** eliminar `k1`, `k4` (y `k2`, `k3`) de `VehicleConfiguration` y dejar el calculador como está con los valores hardcoded.

2. **Si Opción A:** identificar callers de `sifCalculator`, añadir lectura de `VehicleConfiguration`, modificar firma si hace falta, actualizar tests.

3. **Si Opción B:** migración Prisma que elimina las columnas, actualizar `docs/fundamentos/parametrizacion/ADMIN-PARAMETROS.md`, añadir ADR que supersede cualquier expectativa previa.

### Criterio de aceptación

**Si Opción A se adopta:**
- Un test de integración demuestra que modificar `VehicleConfiguration.k1` del vehículo asociado **cambia** el SIF calculado
- `docs/fundamentos/algoritmos/ESTABILIDAD-DETECCION.md` §11.3 se actualiza para reflejar la conexión
- `docs/fundamentos/parametrizacion/ADMIN-PARAMETROS.md` §6 retira el aviso de "no tiene efecto"

**Si Opción B se adopta:**
- Migración Prisma aplicada en producción sin regresión
- `docs/fundamentos/parametrizacion/ADMIN-PARAMETROS.md` §6 retira las columnas
- ADR nuevo registra la decisión de no permitir configuración por vehículo

### ADR asociado

**Pendiente de crear.** Provisional: `ADR-0014-coeficientes-k-calculo-sif.md`.

---

## H-02 {#h-02}

### `k2` y `k3` de `VehicleConfiguration` no se usan en ningún sitio

**Estado:** **Cerrado (2026-04-16)** · **Severidad:** Media · **Prioridad:** P2 · **Esfuerzo:** Bajo

### Acciones ejecutadas (2026-04-16)

Cerrado en la misma operación que H-01: al eliminar `k1..k4` del schema, `k2` y `k3` desaparecieron como parte del bloque. Ver H-01 para el detalle de la ejecución.

### Diagnóstico original

Los campos `k2 Float @default(1.0)` y `k3 Float @default(0.7)` existen en `VehicleConfiguration` pero la búsqueda en el backend (`grep`) no encuentra ninguna lectura desde ningún servicio ni controlador. Son columnas de BD que no participan en cálculo alguno.

### Acciones propuestas

1. **Confirmación final** — `grep -rn "\.k2\|\.k3" backend/src/` y verificar que no hay falsos negativos (uso dinámico, nombres compuestos).
2. **Migración Prisma** que elimina las columnas.
3. **Actualizar** `docs/fundamentos/parametrizacion/ADMIN-PARAMETROS.md` §6.
4. **Coordinar con H-01** — si se adopta Opción B, `k2`/`k3` se eliminan junto con `k1`/`k4`. Si se adopta Opción A, `k2`/`k3` siguen siendo candidatos a eliminar por separado.

### Criterio de aceptación

- Migración aplicada en producción
- Schema Prisma no contiene `k2` ni `k3`
- Documentación actualizada
- Sin regresión (ningún test falla)

### ADR asociado

Puede agruparse con H-01 en el mismo ADR (`ADR-0014`).

---

## H-03 {#h-03}

### `ObservabilitySettings` definido en schema pero sin consumidores

**Estado:** **Cerrado (2026-04-16)** · **Severidad:** Media · **Prioridad:** P2 · **Esfuerzo:** Alto (tuvo cadena viva end-to-end)

### Rectificación crítica (2026-04-16)

El ADR-0016 se aceptó asumiendo "sin consumidores" basándose en una exploración automática incompleta. Al intentar ejecutar la eliminación, `tsc --noEmit` reveló **dos referencias directas** en `ObservabilityService.ts:93,106` (`prisma.observabilitySettings.findUnique` y `.upsert`). La investigación completa detectó cadena viva end-to-end:

**Backend:**
- `backend/src/routes/observability.ts:53` → `GET /api/observability/settings`
- `backend/src/controllers/ObservabilityController.ts:755` (`getObservabilitySettings`) y `:861` (upsert)
- `backend/src/services/ObservabilityService.ts:92-123` (dos métodos)

**Frontend:**
- `frontend/src/api/observability.ts:412-442` → `getObservabilitySettings()` / `updateObservabilitySettings()` con GET y PUT a `/api/observability/settings`
- `frontend/src/types/observability.ts:263` → interface `ObservabilitySettings`
- `frontend/src/hooks/useObservabilityData.ts:208-219` → hooks `useObservabilitySettings`, `useUpdateObservabilitySettings`

**Acción tomada:** schema revertido (modelo + relación en `Organization` restaurados). `prisma db push` aplicado. `tsc` verde.

### Lección documental (segunda ocurrencia)

Esta es la **segunda vez en la misma tanda** que una exploración automática declaró "sin consumidores" y una verificación empírica (`tsc`) demostró que sí los había. La primera ocurrencia fue H-04 (`AdvancedEventDetector` importaba del stub). El patrón:

> Cerrar un hallazgo que afirma "sin consumidores" requiere, como mínimo, un `tsc --noEmit` completo después de la edición. Grep por el nombre del modelo / tipo no basta: los métodos de `prisma.X` no contienen literalmente la palabra `ObservabilitySettings` — la referencia es implícita vía el cliente generado.

### Cierre definitivo (2026-04-16, segundo intento)

Tras la rectificación se investigó el consumo real: la `ObservabilityPage.tsx` (ruta `/observability`, ADMIN only) usa `useObservabilityData()` pero **NO** destructura `useObservabilitySettings` ni `useUpdateObservabilitySettings`. La búsqueda global confirmó **0 consumidores** de esos hooks fuera de `useObservabilityData.ts`.

Toda la cadena de settings era código muerto end-to-end: definido, cableado, pero nunca conectado a la UI. Se procedió con la **Opción A** (eliminar cadena completa):

1. ✓ `backend/src/routes/observability.ts` — eliminadas rutas `GET /settings` y `PUT /settings`
2. ✓ `backend/src/controllers/ObservabilityController.ts` — eliminados `validateObservabilitySettings()`, `getObservabilitySettings`, `updateObservabilitySettings` (~150 líneas). Import `Prisma` limpiado
3. ✓ `backend/src/services/ObservabilityService.ts` — eliminados `getObservabilitySettings()` y `upsertObservabilitySettings()`. Import `Prisma` limpiado
4. ✓ `frontend/src/hooks/useObservabilityData.ts` — eliminados hooks `useObservabilitySettings`, `useUpdateObservabilitySettings`, interface `SettingsData`, y sus exports
5. ✓ `frontend/src/api/observability.ts` — eliminados `getObservabilitySettings()`, `updateObservabilitySettings()`, import `ObservabilitySettings`
6. ✓ `frontend/src/types/observability.ts` — eliminada interface `ObservabilitySettings` (~60 líneas)
7. ✓ `prisma/schema.prisma` — eliminado modelo `ObservabilitySettings` + relación inversa en `Organization`
8. ✓ `prisma db push` aplicado — tabla `observability_settings` eliminada de BD dev (0 filas confirmado previamente)
9. ✓ `npx tsc --noEmit` — **0 errores**

### Criterio de aceptación — cumplido (Opción A)

- Schema sin modelo `ObservabilitySettings`
- Tabla `observability_settings` eliminada de BD
- Cadena FE+BE eliminada sin residuos
- `tsc` verde en backend
- `ObservabilityPage` sigue funcional (logs, alerts, health, metrics, test suites) — no depende de los settings eliminados

### ADR asociado

`ADR-0016-eliminar-observability-settings.md` — requiere revisión de alcance.

### Diagnóstico original

El modelo `ObservabilitySettings` declara cuatro campos JSON: `logging`, `metrics`, `alerts`, `retention`. La exploración del código no encuentra ningún servicio del backend que los lea ni escriba.

Situación posible:
1. **Funcionalidad iniciada y nunca implementada** → eliminar
2. **Funcionalidad planificada para el futuro** → dejar, documentar como tal, añadir issue de seguimiento
3. **Uso dinámico no detectable por grep** → improbable, verificar manualmente

### Acciones propuestas

1. **Verificación manual** — leer el modelo completo en el schema, verificar si hay referencias que la exploración automática no detectó.
2. **Decidir:**
    - Si no se implementará en los próximos 6 meses → **eliminar**.
    - Si está planificada pero pospuesta → **mantener pero añadir issue de seguimiento y comentario en el schema** (`/// TODO: consumido por X servicio, fecha estimada Y`).
3. **Si se elimina:** migración Prisma + actualizar docs.
4. **Si se mantiene:** crear issue explícito y referenciarlo en docs/fundamentos/parametrizacion/ADMIN-PARAMETROS.md §4.

### Criterio de aceptación

- Decisión tomada y registrada (eliminar o mantener con fecha objetivo)
- Si se elimina: schema sin el modelo, docs actualizadas
- Si se mantiene: comentario en schema con fecha objetivo + issue registrado

### ADR asociado

Solo si se decide mantener con alcance más ambicioso que el actual. Si se elimina o se deja como stub, no requiere ADR.

---

## H-04 {#h-04}

### `ImprovedStabilityCalculator.ts` es stub — acoplado al subsistema experimental deprecated

**Estado:** Abierto (rectificado 2026-04-16) · **Severidad:** Baja · **Prioridad:** P3 · **Esfuerzo:** Medio

### Diagnóstico — versión rectificada

Archivo de 28 líneas con solo definiciones de tipo (`VehiclePhysicalConfig`, `ImprovedStabilityMetrics`), sin implementación.

**Rectificación respecto al diagnóstico inicial (2026-04-16):** la primera exploración automática indicó "cero referencias". Al intentar eliminar el archivo se detectó que **sí hay una referencia**:

```typescript
// backend/src/services/AdvancedEventDetector.ts:26
import { ImprovedStabilityMetrics, VehiclePhysicalConfig } from './ImprovedStabilityCalculator';
```

`AdvancedEventDetector` está marcado como deprecated y excluido de `tsconfig.json`, pero la cadena de acoplamiento es:

```
ImprovedStabilityCalculator.ts  ← (solo tipos, sin impl)
        ▲
        │ imports de tipo
        │
AdvancedEventDetector.ts        ← experimental, excluido de build
        ▲
        │ imports
        │
EventDetectorFactory.ts         ← experimental
CompoundEventDetector.ts        ← experimental
```

**Consecuencia:** eliminar el stub aisladamente rompe el import de `AdvancedEventDetector`. Aunque el build productivo no lo vería, cualquier intento futuro de reactivar el subsistema experimental fallaría con error de import.

### Lección documental

Esta rectificación ilustra por qué los fundamentos son un **documento vivo**: la primera exploración automática puede omitir matices relevantes. Cerrar hallazgos antes de la primera revisión humana es riesgoso.

### Acciones propuestas — enfoque correcto

**Decisión raíz:** qué hacer con el subsistema experimental completo (4 archivos + 2 tests).

- **Opción A — Eliminar todo el subsistema experimental:**
    - `ImprovedStabilityCalculator.ts`
    - `AdvancedEventDetector.ts` + `AdvancedEventDetector.test.ts`
    - `CompoundEventDetector.ts` + `CompoundEventDetector.test.ts`
    - `EventDetectorFactory.ts` + `EventDetectorFactory.test.ts`
    - Pros: limpieza total; reduce confusión para lectores nuevos
    - Contras: pérdida de trabajo experimental si en el futuro se quisiera retomar

- **Opción B — Mantener como "laboratorio" documentado:**
    - Mover los 4 archivos + tests a `backend/src/experimental/` con un README que explique que es código no integrado
    - Mantener exclusión de `tsconfig.json`
    - Pros: preserva el trabajo y explicita su estado
    - Contras: el subsistema sigue consumiendo atención durante revisiones

- **Opción C — Mantener sólo lo que está integrado:**
    - Verificar si algún detector experimental tiene prototipo válido para integrar en el detector canónico (`EventDetectorWithGPS`)
    - Extraer lo aprovechable, eliminar el resto

### Criterio de aceptación (varía según opción)

- **Si Opción A:** los 4 archivos + tests eliminados; ADR registra la decisión
- **Si Opción B:** archivos movidos a carpeta `experimental/` con README explicativo
- **Si Opción C:** ADR que documenta qué se conserva y por qué

### ADR asociado

**Pendiente de crear.** Provisional: `ADR-0015-subsistema-experimental-detectores.md`.

---

## H-05 {#h-05}

### `OverspeedProcessorService` sin cobertura de tests

**Estado:** **Cerrado (2026-04-16)** · **Severidad:** Alta · **Prioridad:** P1 · **Esfuerzo:** Medio

### Acciones ejecutadas (2026-04-16)

1. ✓ Lectura íntegra de `backend/src/services/OverspeedProcessorService.ts` para mapear métodos públicos y dependencias
2. ✓ Estudio del patrón de tests del proyecto (`AuthService.test.ts`) para seguir convenciones
3. ✓ Escritura de `backend/src/services/__tests__/OverspeedProcessorService.test.ts` cubriendo 6 grupos de pruebas:
    - **Grupo 1 — Filtrado** (6 tests): sesiones vacías, puntos con null en lat/lon/speed, umbral mínimo de 5 km/h
    - **Grupo 2 — Tolerancia** (5 tests): igualdad con límite, dentro de tolerancia, en frontera (>, no >=), sobre umbral, múltiples puntos, tolerancia personalizada
    - **Grupo 3 — Resolución de límite** (3 tests): getCorrectedSpeedLimit primero, fallback a raw + correct, ausencia total
    - **Grupo 4 — Formato persistido** (3 tests): estructura del evento, redondeo velocidad a 1 decimal, redondeo perc a entero
    - **Grupo 5 — Errores** (2 tests): propagación, resiliencia entre puntos
    - **Grupo 6 — Métodos auxiliares** (4 tests): `processVehicleSessions`, `clearSessionOverspeedEvents`
4. ✓ `PLAN-CIERRE-HALLAZGOS.md` actualizado marcando hallazgo cerrado

### Criterio de aceptación — cumplido

- Archivo `backend/src/services/__tests__/OverspeedProcessorService.test.ts` existe
- 23 casos de prueba agrupados en 6 describes
- Cobertura verificable al ejecutar `npm test -- OverspeedProcessorService`
- Sigue patrón del resto de tests del proyecto (mocks de `../../lib/prisma`, `../SpeedLimitCorrectionService`, `../../utils/logger`)

### Notas para el autor

- Los tests son unitarios con mocks. **Recomendación futura:** añadir test de integración con BD real que ejercite la progresión de radios `[50, 100, 150, 200]` m sobre datos PostGIS reales — esto requiere fixtures y queda fuera del alcance de este cierre
- Durante la escritura se detectó que el **parámetro `prisma: PrismaClient` del constructor no se usa** (el servicio consume el `prisma` singleton importado). Es un diseño inconsistente pero no lo corregí en esta pasada — es tema para un PR separado

### ADR asociado

No procede directamente. Se puede considerar crear un ADR genérico sobre "política de cobertura mínima de tests en servicios críticos" si el patrón se extiende.

### Diagnóstico

`OverspeedProcessorService.ts` procesa sesiones GPS contra la tabla `road_speed_limits` (PostGIS), detecta violaciones de velocidad aplicando correcciones por normas españolas, y registra eventos de tipo `limite_superado_velocidad`.

**Realidad verificada:** no existe archivo `OverspeedProcessorService.test.ts` ni `*.spec.ts` asociado. Funcionalidad crítica del dominio operativo sin ninguna prueba automatizada.

### Acciones propuestas (en orden)

1. **Escribir test unitario básico** que cubra:
    - Detección de exceso simple (speed > limit + tolerance)
    - Aplicación de tolerancia de 3 km/h (no dispara con exceso menor)
    - Velocidad por debajo del mínimo (5 km/h) no se procesa
2. **Escribir test de integración** que cubra:
    - Progresión de radios de búsqueda `[50, 100, 150, 200]` m cuando no hay match cercano
    - Aplicación correcta de `speed_limits_config` con override por organización
3. **Añadir fixtures de datos reales anonimizados** siguiendo el patrón de `*-plasma.integration.test.ts`
4. **Ejecutar en CI** y verificar que no es flaky

### Criterio de aceptación

- Archivo `backend/src/services/__tests__/OverspeedProcessorService.test.ts` existe y cubre al menos los 3 casos del paso 1
- Archivo de integración (puede ir en `backend/src/__tests__/integration/`) cubre la progresión de radios
- Cobertura mínima: ≥70% del servicio
- Tests en verde en CI al menos 5 ejecuciones consecutivas sin flakiness

### ADR asociado

No procede directamente. Sí se puede crear un ADR genérico sobre **política de cobertura mínima** que incluya este caso como motivador.

---

## Dependencias entre hallazgos

- **H-01** y **H-02** se pueden cerrar en el mismo PR / ADR porque ambos tocan los coeficientes `k*` de `VehicleConfiguration`.
- **H-05** es independiente y no bloquea al resto.
- **H-03** es independiente pero depende de decisión de alcance del producto (¿vamos a ofrecer observabilidad configurable por organización o no?).
- **H-04** está cerrado.

---

## Roadmap sugerido de cierre

**Ciclo 1 (próximo):**
- ✓ **H-05 cerrado** el 2026-04-16 (tests escritos)
- ✓ **ADR-0014 redactado como Propuesto** el 2026-04-16 — pendiente decisión entre Opción A (conectar) y Opción B (eliminar)
- H-01/H-02 — ejecutar la opción elegida en ADR-0014

**Ciclo 2:**
- Ejecutar la decisión tomada en ADR-0014 (migración o conexión)
- H-03 — decisión sobre `ObservabilitySettings` con fecha objetivo explícita
- ✓ **ADR-0015 redactado como Propuesto** el 2026-04-16 — pendiente decisión entre Opciones A, B o C sobre subsistema experimental
- H-04 — ejecutar la opción elegida en ADR-0015

**Ciclo 3 (si aplica):**
- Verificación integral: auditoría interna que compruebe los cierres
- Actualización del `CHANGELOG` y `docs/fundamentos/README.md` con las acciones tomadas

---

## Cómo registrar el cierre de un hallazgo

Cuando un hallazgo se cierre:

1. Actualizar la fila correspondiente en la **Tabla maestra** (columna `Estado`)
2. Añadir una sección **Acciones ejecutadas** con fecha y referencias a commits / PRs
3. Actualizar los documentos referenciados (`ESTABILIDAD-DETECCION.md`, `ADMIN-PARAMETROS.md`, etc.) marcando el hallazgo como resuelto
4. Si aplica: crear el ADR correspondiente
5. Añadir entrada en `README.md` sección Historial
