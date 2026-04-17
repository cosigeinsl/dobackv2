# ADR-0017: `velocidadPromedio` como media ponderada por tiempo

**Estado:** Aceptado — **ejecutado 2026-04-17**
**Fecha:** 2026-04-17
**Autor:** Antonio Hermoso González

## Contexto

El KPI diario `AdvancedVehicleKPI.velocidadPromedio` se calcula en
`backend/src/services/AdvancedKPICalculationService.ts` a partir de los estados del
vehículo (`VehicleState[]`) construidos en `calculateVehicleStates()`.

La auditoría **v15-KARPATHY / FINDING-T10-NEW-01** detectó divergencia significativa
entre el KPI almacenado y el promedio crudo de `GpsMeasurement.speed`. Medida en
producción el 2026-04-17 sobre 23 pares (vehículo, día) de los últimos 90 días:

| Métrica | Valor |
|---------|-------|
| Divergencia mediana | 17.9 % |
| Divergencia P90 | 326.8 % |
| Pares con divergencia >100 % | 8/23 (34.7 %) |
| Caso extremo | DOBACK023 2026-03-24: KPI 32.75 vs raw 0.48 → 6723 % |

La auditoría sugirió que la fórmula era un EWMA. **No lo era**: git blame confirma
promedio aritmético `sum/N` desde el commit inicial (`992d125f3`, 2025-10-10). El
origen real de la divergencia son dos decisiones sin documentar:

1. **Reconstrucción de velocidad:** `calculateVehicleStates()` sobrescribe `gps.speed`
   del sensor por `realSpeed = haversine(prev, curr) / Δt` cuando la reconstrucción
   está en rango `(0, 200)`. Esto compensa sensores con lecturas poco fiables en
   movimiento (especialmente con `fix=1`), pero no estaba documentado.
2. **Media aritmética sobre muestreo irregular:** un intervalo de 10 s pesaba lo mismo
   que uno de 20 min. Con cadencia de muestreo variable (10 s a minutos según
   cobertura), el KPI quedaba sesgado hacia tramos densamente muestreados.

## Decisión

`velocidadPromedio` pasa a ser **media ponderada por tiempo del intervalo**:

```ts
if (!isLongInterval && intervalMinutes > 0) {
    kpi.velocidadPromedio += current.speed * intervalMinutes;
    speedTimeWeight += intervalMinutes;
}
// ...
kpi.velocidadPromedio = speedTimeWeight > 0
    ? kpi.velocidadPromedio / speedTimeWeight
    : 0;
```

Se mantiene la reconstrucción `realSpeed` en `calculateVehicleStates()` (es útil
físicamente), pero queda documentada en el comentario del cálculo y en este ADR.

Se excluyen del promedio los intervalos `>30 min` (misma regla que para
`distanciaRecorrida`): la reconstrucción haversine pierde validez a esa escala y
contaminaría la media.

## Alternativas consideradas

- **Opción A — `AVG(gps.speed)` aritmético del sensor.** Simple y coincide con la
  query de validación de la auditoría. Rechazada: ignora la reconstrucción `realSpeed`,
  que existe precisamente porque el sensor es poco fiable en ciertos tramos. Revertir
  la reconstrucción es una decisión mayor que requeriría su propio ADR.
- **Opción B — Media aritmética de `realSpeed` sin ponderar (statu quo).** Rechazada:
  produce sesgo documentado del 326 % en P90; no es defendible con los datos.
- **Opción C — Media ponderada por tiempo de `realSpeed` (aceptada).** Corrige el
  sesgo de muestreo sin tocar la reconstrucción. Es la media físicamente correcta:
  equivale a `distancia_total / tiempo_total` cuando la velocidad es constante por
  tramos.

## Consecuencias

### Positivas

- `velocidadPromedio` deja de depender de la cadencia de muestreo del sensor.
- KPI reproducible y comparable entre vehículos con muestreo heterogéneo.
- Coherencia interna: `distanciaRecorrida` y `velocidadPromedio` usan ahora la misma
  regla para intervalos `>30 min`.

### Negativas

- Los KPIs históricos ya persistidos no se recalculan automáticamente. Los valores
  antiguos quedan en BD con la fórmula vieja. Es un cambio de metodología, no un
  backfill (ver Seguimiento).
- Si una sesión tiene intervalos casi todos `>30 min` (caso extremo DOBACK023
  2026-03-24 con 34 puntos/día), `speedTimeWeight` puede ser 0 y el KPI queda en 0.
  Es preferible a un valor fantasma.

### Seguimiento

- Recalcular KPIs de los últimos 90 días como tarea operativa (no gating).
- Observar divergencia KPI vs `AVG(gps.speed WHERE speed>0)` tras recálculo: esperamos
  mediana < 10 % y P90 < 50 % (con la reconstrucción activa, no pueden ser iguales).
- Si el sesgo persiste >25 % en mediana, reabrir el debate sobre la reconstrucción
  `realSpeed` en un ADR separado.

## Referencias

- Finding origen: `docs/CALIDAD/AUDIT-v15-KARPATHY/wave3-T10-data.md` — FINDING-T10-NEW-01
- Código: `backend/src/services/AdvancedKPICalculationService.ts:485-580`
- Test: `backend/src/__tests__/unit/advancedKpiVelocidadPromedio.test.ts`
