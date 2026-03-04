# Métodos de cálculo de duración de exceso de velocidad

**Documento de decisión técnica.** DobackSoft (StabilSafe V3).

---

## 1. Contexto

El reporte organizacional de vehículos e incidencias incluye una métrica crítica: **tiempo que el vehículo pasa superando los límites de velocidad**. Esta duración debe ser:

- **Real**: basada en datos medidos, no interpolados ni extrapolados
- **Auditable**: trazable a mediciones GPS concretas
- **Defendible**: ante clientes y revisores

---

## 2. Métodos evaluados (A–G)

| Método | Descripción | Fuente | Fiabilidad |
|--------|-------------|--------|------------|
| **A** | Episodios BD: agrupa filas con gap 10s, duración = MAX(endTime)−MIN(startTime) | speed_violations | Media |
| **B** | Ventana GPS estimada: N×intervalo | speed_violations | Media |
| **C** | Trapecio temporal: span + medio intervalo en extremos | speed_violations | Media |
| **D** | Distancia / velocidad media | speed_violations | Baja (infla) |
| **E** | Suma directa de (endTime−startTime) por fila | speed_violations | Media |
| **F** | GPS first-last: por episodio, último−primer timestamp | GpsMeasurement | Alta |
| **G** | **GPS conservador**: suma de intervalos entre puntos consecutivos con exceso | GpsMeasurement | **Máxima** |

---

## 3. Decisión: Método G para producción

**Se adopta el Método G como fuente de duración en reportes de producción.**

### Fórmula

```
duración = Σ (t[i+1] − t[i])  para cada par de puntos GPS consecutivos donde ambos speed > limit
```

### Criterios de decisión

1. **Trazabilidad**: Cada segundo proviene de un intervalo entre dos puntos GPS reales que superaron el límite.
2. **Sin datos inventados**: No se interpola ni extrapola. Si hay huecos (túnel, pérdida de señal), no se cuenta ese tiempo.
3. **Conservador**: Si se discute el valor, se puede demostrar: "estos N segundos vienen de los intervalos entre estos timestamps".
4. **Defendible**: Aceptable para auditorías y reportes que determinan continuidad de proyecto.

### Métodos que no se usan en producción

- **A, B, C, E**: Trabajan sobre `speed_violations`, capa derivada. Dependencia circular al evaluar el detector.
- **D**: Infla la duración; no es adecuado para reportes.
- **F (first-last)**: Puede inflar cuando hay huecos entre puntos; no asume continuidad en huecos.

---

## 4. Implementación

| Componente | Archivo | Cambio |
|------------|---------|--------|
| Cálculo Método G | `backend/src/services/SpeedDurationMethodGService.ts` | Servicio que recalcula duración desde GPS (suma de intervalos consecutivos) |
| Reporte fichas | `VehicleReportFichaService.ts` | Usa Método G para `speedTotalSeconds` y por tipo de vía |
| Reporte org-incidents | `OrgVehiclesIncidentsReportService.ts` | Usa Método G para duración de velocidad |
| Laboratorio | `OrgVehiclesIncidentsReportLabService.ts` | Ya incluye Método G para comparación |

---

## 5. Fuente de verdad

- **Datos primarios**: `GpsMeasurement` (GPS).
- **Capa derivada**: `speed_violations` (para índices, listados, filtros).
- **Duración para reportes**: recalculada desde GPS con Método G.

El script `regenerar-violaciones-velocidad.ts` sigue siendo necesario para mantener `speed_violations` y para identificar sesiones con violaciones. La duración se calcula en tiempo de generación del reporte desde GPS.

**Nota de rendimiento:** El Método G recalcula episodios desde GPS por cada sesión con violaciones. Para rangos largos (p. ej. 6 meses) con muchas sesiones, la generación del PDF puede tardar más que con el método basado en BD. Es el coste de usar la fuente de verdad.

---

## 6. Referencias

- Laboratorio de métodos: Reportes → Generar → "Reporte organizacional: vehículos e incidencias" → "Ver laboratorio de métodos"
- `speedAnalyzer.ts`: `durationConsecutiveIntervalsSeconds` en `EpisodioExceso`
- `docs/speed-violations-regeneration.md`: regeneración de violaciones
