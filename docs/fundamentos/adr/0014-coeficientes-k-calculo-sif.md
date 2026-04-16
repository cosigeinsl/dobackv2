# ADR-0014: Destino de los coeficientes `k1..k4` de `VehicleConfiguration`

**Estado:** **Propuesto** — requiere decisión antes de ejecutar
**Fecha:** 2026-04-16
**Autor:** Antonio Hermoso González (revisión pendiente)

## Contexto

El modelo Prisma `VehicleConfiguration` declara cuatro coeficientes `Float` por vehículo:

```prisma
k1 Float @default(1.15)
k2 Float @default(1.0)
k3 Float @default(0.7)
k4 Float @default(1.1)
```

La intención declarativa era permitir **parametrización por vehículo** de los coeficientes del cálculo del índice de estabilidad frontal (SIF).

La exploración del código (registrada en `docs/fundamentos/PLAN-CIERRE-HALLAZGOS.md` H-01 y H-02) reveló:

- **`k1` y `k4` se usan** en `backend/src/services/sifCalculator.ts:55-74`, pero con valores por defecto **hardcoded** (`k1 = 1.15`, `k4 = 1.1`, `h = 1.3`). **No se leen desde `VehicleConfiguration`.**
- **`k2` y `k3` no se usan en ningún sitio** del backend. Son columnas sin lectores.

**Consecuencia operativa:** un administrador puede modificar `k1..k4` en BD; los cambios se persisten pero **no tienen efecto sobre el cálculo del SIF**. La interfaz engaña al operador.

La fórmula actual en `sifCalculator.ts`:

```typescript
const { ay, az, k1 = 1.15, k4 = 1.1, h = 1.3 } = params;
const phi1F = Math.abs(Math.atan(ay / az));
const phi1critF = Math.atan((k4 / 2) / h);
const sif = 1 - k1 * (phi1F / phi1critF);
```

## Decisión requerida

Hay dos caminos posibles. Este ADR se aceptará eligiendo uno de ellos.

### ~~Opción A — Conectar `k1` y `k4` a `VehicleConfiguration`~~ (descartada)

<details>
<summary>Ver análisis de la opción descartada</summary>

**Qué implica:**

- Los llamadores de `sifCalculator` leen `VehicleConfiguration` del vehículo asociado a la sesión y pasan `k1`, `k4` (y `h` si se añade al schema) como parámetros
- La configurabilidad por vehículo pasa a tener efecto real
- `k2` y `k3` se eliminan del schema por migración (no se usan ni está previsto usarlos)

**Por qué se descartó:** ningún cliente está pidiendo la feature. Definir la semántica correcta de `h` y validar valores atípicos por vehículo requeriría trabajo de producto que nadie ha encargado. Mejor cerrar la deuda y reabrir el tema si aparece necesidad real.

</details>

### ✓ Opción B — Eliminar `k1..k4` del schema **(aceptada)**

**Qué implica:**

- Migración Prisma que elimina las columnas `k1, k2, k3, k4` de `VehicleConfiguration`
- `sifCalculator` mantiene los valores por defecto hardcoded
- La parametrización por vehículo del SIF se declara **no soportada**

**Ventajas:**

- Cierra la deuda silenciosa: la interfaz ya no engaña
- Cambio acotado (solo migración + actualización de docs)
- Sin riesgo de regresión en cálculos

**Costes:**

- Pérdida de la configurabilidad declarada originalmente
- Si en el futuro se quiere parametrizar, habrá que revertir la decisión con un ADR nuevo
- Se documenta el sistema como "menos flexible" de lo que el schema sugería

## Alternativas descartadas

- **Ignorar el hallazgo**: dejar los campos como están y no documentarlos. Descartado porque mantiene la deuda silenciosa identificada en H-01.
- **Conectar los cuatro (`k1..k4`)**: exige decidir primero qué semántica tienen `k2` y `k3`, que nadie ha especificado. Descartado por ausencia de información.

## Consecuencias

### Si se adopta Opción A

**Positivas:**
- Configurabilidad real por vehículo
- Documentación coherente con el comportamiento
- Base para futuros coeficientes físicos si se añaden

**Negativas:**
- Esfuerzo de implementación medio (cambios en callers + tests)
- Necesidad de acordar el significado físico exacto de `h` si se añade

**Seguimiento requerido:**
- Monitorizar si vehículos con valores atípicos generan eventos significativamente distintos
- Añadir test de integración que verifique "modificar k1 cambia el SIF"

### Si se adopta Opción B

**Positivas:**
- Cierre definitivo y sencillo de la deuda
- El comportamiento actual del sistema no cambia en absoluto
- Sin riesgo de regresión

**Negativas:**
- Pérdida de una vía de flexibilidad declarada
- Admin panel pierde capacidad (pero no aportaba nada real ahora mismo)

**Seguimiento requerido:**
- Ninguno; la decisión es inmutable hasta que un ADR futuro la revierta

## Referencias

- Hallazgo origen: [`docs/fundamentos/PLAN-CIERRE-HALLAZGOS.md`](../PLAN-CIERRE-HALLAZGOS.md) H-01 y H-02
- Código afectado: [`backend/src/services/sifCalculator.ts`](../../../backend/src/services/sifCalculator.ts)
- Schema: [`prisma/schema.prisma`](../../../prisma/schema.prisma) modelo `VehicleConfiguration`
- Documentación actualmente desalineada: [`docs/fundamentos/parametrizacion/ADMIN-PARAMETROS.md`](../parametrizacion/ADMIN-PARAMETROS.md) §6

---

## Cómo aceptar este ADR

1. Elegir Opción A o B
2. Cambiar `Estado: Propuesto` a `Estado: Aceptado`
3. Tachar o eliminar la opción no elegida de este documento
4. Crear issue/ticket con el plan de implementación correspondiente
5. Actualizar `docs/fundamentos/adr/README.md` reflejando el estado
