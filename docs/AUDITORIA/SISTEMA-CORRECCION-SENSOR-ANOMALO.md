# Sistema de corrección para sensores anómalos

**Contexto:** Los datos crudos del sensor no se pueden modificar. Cuando detectamos el patrón de sensor defectuoso (ej. DOBACK024), debemos corregir *a la hora de crear eventos*, no en los datos almacenados.

**Restricción crítica:** No puede aplicarse siempre. Si mañana arreglan el sensor, el sistema debe seguir guardando bien sin corrección. Si no lo arreglan, debe seguir corrigiendo.

---

## Opciones evaluadas

| Enfoque | Descripción | Pros | Contras |
|---------|-------------|-----|---------|
| **A) Detección por sesión (auto)** | Antes de crear episodios, analizar las mediciones de ESA sesión. Si cumple umbrales de anomalía, aplicar suavizado SI. Si no, procesar normal. | Adapta solo: sensor arreglado → siguiente sesión no dispara → sin corrección. Sin configuración manual. | Ligero overhead por sesión. Umbrales a ajustar. |
| **B) Flag persistente por vehículo** | Detectar anomalía una vez, guardar "sensor defectuoso" en VehicleConfiguration. Mientras el flag esté activo, corregir. Desactivar manualmente cuando arreglen. | Simple una vez detectado. | Requiere intervención manual cuando arreglen. Si no desactivan, seguiría corrigiendo datos ya buenos. |
| **C) Detección periódica + flag** | Job que cada X días revisa datos recientes por vehículo. Si detecta anomalía → activar flag. Si ya no la detecta → desactivar. | Auto-activa y auto-desactiva. | Complejidad (jobs, criterios de "últimas N sesiones"). |
| **D) Corrección en consulta (reporte)** | No corregir al crear eventos. Al generar el reporte PDF, si el vehículo tiene anomalía, filtrar/ajustar eventos. | Datos crudos y eventos intactos. | Lógica duplicada, reportes más complejos, recálculo de totales inconsistente. |

---

## Enfoque elegido: A + override manual

**Comportamiento:**

1. **Por defecto (auto):** Cada sesión se evalúa antes de crear episodios. Se toma una muestra de mediciones y se calculan: stddev(SI), count(\|roll\|>10000), max(\|roll\|). Si se superan umbrales → aplicar **filtro de roll** (descartar \|roll\| > 1000°) y luego **suavizado EMA(SI, window=7)** antes de buildEpisodes. Si no → procesar sin corrección.
2. **Override manual en VehicleConfiguration.stabilityThresholds:**
   - `siSmoothingWindow: 5` → siempre aplicar suavizado (por si la detección auto fallara).
   - `sensorAnomalyMitigation: 'never'` → nunca aplicar (por si hay falsos positivos).
3. **Prioridad:** Manual > Auto. Si hay config explícita, se respeta. Si no, se usa auto-detección.

**Ventaja principal:** Cuando arreglen el sensor, las siguientes sesiones no dispararán la anomalía y dejarán de corregirse automáticamente. No hay que tocar nada.

---

## Umbrales de detección (ajustables)

| Métrica | Umbral | Criterio |
|---------|--------|----------|
| stddev(SI) | > 0.12 | DOBACK024 ~0.35, resto ~0.05–0.08 |
| count(\|roll\| > 10000) | > 1500 | DOBACK024 ~9678, 41.11 ~1447 |
| max(\|roll\|) | > 50000 | DOBACK024 128000, resto < 40000 |

**Regla:** Cualquier condición cumple → anomalía detectada → suavizado EMA(7).

**Muestra:** Hasta 10.000 mediciones distribuidas uniformemente para limitar coste.

---

## Configuración en VehicleConfiguration.stabilityThresholds

Campo JSON (no requiere migración):

| Campo | Tipo | Valores | Descripción |
|-------|------|---------|-------------|
| `sensorAnomalyMitigation` | string | `'auto'` \| `'always'` \| `'never'` | `auto` = detección por sesión. `always` = siempre suavizar (EMA 5). `never` = nunca suavizar. |
| `siSmoothingWindow` | number | 1 = sin suavizado, 7 = EMA(7) | Ventana EMA. Si > 1 y mitigation ≠ 'never', se aplica siempre. |

**Prioridad:** `sensorAnomalyMitigation: 'never'` desactiva todo. Luego `siSmoothingWindow` manual. Luego detección auto.

---

## Recalcular solo un vehículo

Para aplicar la corrección a sesiones ya procesadas sin recalcular toda la org:

```powershell
.\scripts\recalcular-incidencias-y-kpis.ps1 -OrgId "9d91c088-5941-40d7-8ff0-7bcd104fd563" -VehicleId "8d4b386b-1a6e-4365-a46b-cb5ba5c90c47"
```

Esto regenera eventos de estabilidad, violaciones y KPIs solo para las sesiones de ese vehículo.

---

## Validación numérica (script)

Se ejecutó `npm run validacion:ema-doback024` sobre 50 sesiones del vehículo 11.11 (53.8 h):

| Ventana | Episodios | Inc/h | Reducción | ¿En rango 1-7? |
|---------|-----------|-------|-----------|----------------|
| RAW     | 524       | 9.7   | —         | ❌             |
| EMA(5)  | 412       | 7.7   | 21.4%     | ❌             |
| **EMA(7)** | 369    | **6.9** | 29.6%   | ✅             |
| EMA(8)  | 351       | 6.5   | 33.0%     | ✅             |

**Ventana por defecto: 7** (validado para llevar la tasa a rango 1-7 inc/h).

---

## Qué es HECHO y qué es SUPOSICIÓN

| Tipo | Descripción |
|------|-------------|
| **HECHO** | El 11.11 emite mediciones con \|roll\| > 100.000° (físicamente imposible). Solo este vehículo tiene esos valores. |
| **HECHO** | El 11.11 tiene stddev(SI) ~6x mayor que el 41.11. Medible en BBDD. |
| **HECHO** | EMA(7) reduce los episodios del 11.11 en ~30% y apenas toca al 41.11 (3 episodios en 40h). Efecto selectivo. |
| **HECHO** | El 11.11 genera más incidencias en parque (2.3/h) que el 41.11 (1.4/h). Un camión parado no puede tener inestabilidad real. |
| **SUPOSICIÓN** | Que la tasa "correcta" del 11.11 sea 6-7 inc/h. Nos basamos en que el resto de la flota está en 1-7. |
| **Certeza total** | Reparar/sustituir el sensor y comprobar que los datos crudos mejoran. |
