# ADR-0015: Destino del subsistema experimental de detectores

**Estado:** **Aceptado** (Opción A)
**Fecha:** 2026-04-16 (propuesto y aceptado el mismo día)
**Autor:** Antonio Hermoso González

## Decisión tomada

**Opción A — Eliminar todo el subsistema experimental.**

Razonamiento: código experimental que lleva meses sin tocar y sigue sin integrarse en producción no se va a retomar. El `git log` preserva el trabajo íntegro si alguien quiere rescatarlo. Las ideas buenas (regla de vuelco con ≥3 de 5 condiciones, pesos de prioridad) quedan documentadas en `docs/fundamentos/algoritmos/ESTABILIDAD-DETECCION.md`. Mover a `experimental/` (Opción B) era la alternativa del "por si acaso" que acumula ruido sin aportar valor real.

**Archivos eliminados (2026-04-16):**
- `backend/src/services/ImprovedStabilityCalculator.ts`
- `backend/src/services/AdvancedEventDetector.ts` + `AdvancedEventDetector.test.ts`
- `backend/src/services/CompoundEventDetector.ts` + `CompoundEventDetector.test.ts`
- `backend/src/services/EventDetectorFactory.ts` + `EventDetectorFactory.test.ts`

Hallazgo H-04 de `PLAN-CIERRE-HALLAZGOS.md` queda **cerrado**.

---

## Contexto

Durante la creación de `docs/fundamentos/` el 2026-04-16, al intentar cerrar el hallazgo H-04 (`ImprovedStabilityCalculator.ts` como stub muerto) se detectó que forma parte de un **subsistema experimental completo** que no está integrado en producción pero sí acoplado entre sí.

**Componentes del subsistema experimental:**

| Archivo | Estado | Tests |
|---|---|---|
| `backend/src/services/ImprovedStabilityCalculator.ts` | Stub de 28 líneas (solo tipos) | — |
| `backend/src/services/AdvancedEventDetector.ts` | Excluido de `tsconfig.json` | `AdvancedEventDetector.test.ts` (verde) |
| `backend/src/services/CompoundEventDetector.ts` | Excluido de `tsconfig.json` | `CompoundEventDetector.test.ts` (verde) |
| `backend/src/services/EventDetectorFactory.ts` | Excluido de `tsconfig.json` | `EventDetectorFactory.test.ts` |

**Dependencias internas del subsistema:**

```
ImprovedStabilityCalculator.ts  ← (solo exporta tipos)
        ▲
        │ imports de tipo
        │
AdvancedEventDetector.ts (línea 26)
        ▲
        │ imports
        │
EventDetectorFactory.ts
CompoundEventDetector.ts
```

**Detector canónico real en producción:** `EventDetectorWithGPS.ts` (no forma parte del subsistema experimental).

**Regla de vuelco codificada en `AdvancedEventDetector.ts`:** requiere `≥ 3 de 5` condiciones (`LTR > 0.80`, `Roll > 15°`, `Speed > 40 km/h`, asymmetry suspensión `> 70%`, riesgo de vuelco `> 0.75`). Es un trabajo de especificación sustancial que podría aprovecharse.

## Decisión requerida

### Opción A — Eliminar todo el subsistema experimental

**Qué implica:**
- Eliminar 4 archivos de servicios + 3 archivos de tests
- Actualizar documentación: `algoritmos/ESTABILIDAD-DETECCION.md` §9 retira la sección de experimentales
- `docs/fundamentos/PLAN-CIERRE-HALLAZGOS.md` H-04 pasa a "Cerrado"

**Ventajas:**
- Limpieza total del repositorio
- Reduce superficie de confusión para lectores nuevos
- Simplifica futuras auditorías

**Costes:**
- Pérdida del trabajo experimental (reglas de vuelco, detectores compuestos, factory pattern)
- Si en el futuro se quiere retomar alguna idea, habrá que recuperarla del historial de Git

### Opción B — Mover a `backend/src/experimental/` con README

**Qué implica:**
- Crear `backend/src/experimental/detectors/` con los 4 archivos + 3 tests
- Añadir `README.md` explicando:
    - Que es código no integrado en producción
    - Cuándo y por qué se desarrolló
    - Qué invariantes o decisiones del sistema dependen o no de él
    - Política de mantenimiento (se actualiza solo si se retoma; de lo contrario se deja congelado)
- Mantener la exclusión de `tsconfig.json` o crear un `tsconfig.experimental.json` separado para poder compilarlo bajo demanda sin afectar el build productivo

**Ventajas:**
- Preserva el trabajo sin ocultarlo
- Hace explícito el estado ("laboratorio conocido" vs "código muerto oculto")
- Facilita retomarlo si en el futuro se necesita analítica predictiva avanzada (ver línea evolutiva en §5.6.2 del TFG)

**Costes:**
- El subsistema sigue consumiendo atención durante revisiones
- Requiere mantener el `README` actualizado

### Opción C — Extraer lo aprovechable y eliminar el resto

**Qué implica:**
- Revisar con detalle cada uno de los 4 archivos y decidir qué reglas o algoritmos son valiosos
- Integrar lo que sea útil en `EventDetectorWithGPS` (detector canónico), con tests migrados
- Eliminar los archivos experimentales no aprovechados

**Ventajas:**
- Captura el valor del trabajo experimental sin mantener código muerto
- Evita la paradoja de "lab preservado pero nunca retomado"

**Costes:**
- Esfuerzo alto: requiere leer, entender y migrar código que nunca entró en producción
- Riesgo de introducir regresiones si la integración no se hace con cuidado
- Las reglas experimentales pueden no ser correctas (no estaban en producción, no se validaron con datos reales)

## Alternativas descartadas

- **No hacer nada**: mantener el subsistema tal cual en `services/` con exclusión de `tsconfig`. Descartado porque es el estado actual y genera el problema que estamos resolviendo (confusión sobre qué es canónico y qué es experimental).

## Consecuencias

### Si se adopta Opción A

**Positivas:** limpieza máxima; sin deuda futura.
**Negativas:** pérdida irreversible del trabajo (salvo rescatar del git log).
**Seguimiento:** ninguno.

### Si se adopta Opción B

**Positivas:** preservación con claridad; retomable si hace falta.
**Negativas:** carpeta adicional en el repo; requiere README mantenido.
**Seguimiento:** revisar anualmente; si sigue sin retomarse en 2 años, eliminar.

### Si se adopta Opción C

**Positivas:** aprovechamiento real del trabajo experimental.
**Negativas:** esfuerzo alto + riesgo de regresión.
**Seguimiento:** tests de regresión sobre el detector canónico tras la integración; comparación con baseline.

## Recomendación del autor del análisis

**Opción B** (laboratorio documentado) parece el equilibrio razonable:

- Respeta el trabajo invertido
- No genera riesgo de regresión (no toca producción)
- Explicita el estado, eliminando la confusión actual
- Si en el futuro se plantea la línea de analítica predictiva del plan de evolución (§5.6.2 del TFG), hay material del que partir

**Opción A** es válida si la prioridad es la simplicidad absoluta del repositorio.

**Opción C** solo si hay capacidad para hacerlo bien — la integración a medias sería peor que cualquiera de las otras dos.

## Referencias

- Hallazgo origen: [`docs/fundamentos/PLAN-CIERRE-HALLAZGOS.md`](../PLAN-CIERRE-HALLAZGOS.md) H-04
- Documentación actual: [`docs/fundamentos/algoritmos/ESTABILIDAD-DETECCION.md`](../algoritmos/ESTABILIDAD-DETECCION.md) §9

---

## Cómo aceptar este ADR

1. Elegir Opción A, B o C
2. Cambiar `Estado: Propuesto` a `Estado: Aceptado`
3. Eliminar las opciones no elegidas de este documento
4. Si Opción A o B: crear issue con el plan de ejecución
5. Si Opción C: crear issue con el alcance del análisis de aprovechamiento
6. Actualizar `docs/fundamentos/adr/README.md` reflejando el estado
