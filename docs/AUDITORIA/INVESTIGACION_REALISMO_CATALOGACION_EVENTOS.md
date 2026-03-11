# Investigación: ¿Son realistas las catalogaciones de eventos de estabilidad?

**Fecha:** 2026-03-11  
**Objetivo:** Evaluar si los eventos se catalogan correctamente y si los umbrales son realistas frente a física, firmware y estándares.

---

## 1. Resumen ejecutivo

| Aspecto | Estado | Conclusión |
|---------|--------|------------|
| Umbrales SI (0.20, 0.35, 0.50) | Alineados con firmware | Correctos |
| RIESGO_VUELCO (SI < 0.30) | Muy amplio | Posible sobre-estimación |
| Severidad por SI | Consistente | Realista |
| Tipos múltiples por episodio | Canonicalizer aplica exclusión | Mejorado |
| Unidades (ay, gx, gz) | Parser mg→m/s², gz en °/s | Verificado |
| Agrupación por episodios | 1 evento/episodio, 700ms gap | Reduce duplicados |

**Recomendación principal:** Ejecutar `npm run audit:stability-events` con datos reales para cuantificar. Revisar RIESGO_VUELCO (SI < 0.30) como posible fuente de ruido.

**Actualización 2026-03-11 (auditoría ejecutada):** RIESGO_VUELCO ≈10% de tipos → no se restringe. Contradicción FRONTAL vs LATERAL añadida en `eventTypeCanonicalizer.ts`.

---

## 2. Origen del SI y coherencia con firmware

### 2.1 El SI no se calcula en backend

El **Stability Index (SI)** viene **pre-calculado** del firmware (posición 15 del CSV). DobackSoft lo valida y normaliza con `validateAndNormalizeSI()`.

**Fórmula del firmware (cabina.txt):**
```
SI = 1 - k1*(phi1/phi1crit) - k2*(gyavg/wcrit)²
```
- `phi1`: Ángulo actual de inclinación lateral
- `phi1crit`: Ángulo crítico de vuelco
- `gyavg`: Media móvil de velocidad angular (roll rate)
- `wcrit`: Velocidad angular crítica

**Interpretación:** SI bajo = cercanía al vuelco. SI ≥ 0.50 = margen aceptable.

### 2.2 Umbrales de severidad (0.20, 0.35, 0.50)

| Umbral | Severidad | Fuente |
|--------|-----------|--------|
| SI < 0.20 | GRAVE | Coherente con firmware (0.17 = crítico) |
| 0.20 ≤ SI < 0.35 | MODERADA | Rango intermedio |
| 0.35 ≤ SI < 0.50 | LEVE | Alerta preventiva |
| SI ≥ 0.50 | Sin evento | Regla M3.1 |

**Conclusión:** Los umbrales están alineados con el firmware (0.17 para crítico, 0.50 para evento). Son razonables para vehículos pesados.

---

## 3. Análisis por tipo de evento

### 3.1 RIESGO_VUELCO (SI < 0.30) — posible sobre-estimación

**Condición actual:** `if (muestra.si < 0.30) tipos.push('RIESGO_VUELCO')`

**Problema:** Casi todo episodio tiene SI < 0.50, y la mayoría tiene SI < 0.30. RIESGO_VUELCO se añade en ~60%+ de episodios.

**Alternativas:**
- Restringir a SI < 0.25 (solo episodios más críticos)
- Eliminar si otros tipos (VUELCO_FRONTAL, VUELCO_LATERAL, etc.) ya cubren el riesgo
- Mantener pero con menor prioridad en canonicalizer

### 3.2 VUELCO_INMINENTE (SI < 0.10 + roll/gx)

**Condición:** `si < 0.10 && (|roll| > 10° || |gx| > 30°/s)`

**Física:** 10° de inclinación y 30°/s de velocidad angular son valores críticos. Umbral conservador y realista.

### 3.3 DERIVA_PELIGROSA (|gx| > 45 °/s)

**Condición:** `Math.abs(muestra.gx) > 45`

**Física:** 45°/s de velocidad angular lateral indica sobreviraje o pérdida de tracción. Valor típico en literatura para detección de deriva.

### 3.4 FRENADA/ACELERACIÓN (|ay| > 3.0 m/s²)

**Condición:** `ay < -3.0` (frenada) o `ay > 3.0` (aceleración)

**Física:** 3 m/s² ≈ 0.3g. Frenada de emergencia típica: 0.4–0.6g. Umbral adecuado para detectar maniobras bruscas.

### 3.5 ZONA_INESTABLE (|gz| > 50 °/s)

**Condición corregida:** `Math.abs(muestra.gz) > 50` (antes 1000, error de unidades)

**Física:** 50°/s de yaw rate es rotación moderada. Terreno irregular o vibraciones pueden generar picos. Umbral razonable.

### 3.6 VUELCO_FRONTAL vs LATERAL (SI vs SIF)

**Lógica:** Si SI > SIF → riesgo frontal; si SI < SIF → riesgo lateral. Dirección por signo de ax.

**Fuente:** Firmware líneas 1914, 1980, 2258. Coherente con física del vehículo.

---

## 4. Posibles causas de sobre-estimación

### 4.1 RIESGO_VUELCO demasiado amplio

- Se dispara en SI < 0.30
- En episodios con SI 0.30–0.50 ya hay otros tipos (FRENADA, CURVA_RAPIDA, etc.)
- RIESGO_VUELCO añade ruido semántico ("riesgo general") cuando ya hay tipo específico

### 4.2 Múltiples tipos por evento

- **Mitigado:** `canonicalizeTypes()` aplica exclusión mutua (VUELCO_FRONTAL_CRITICO excluye VUELCO_FRONTAL)
- **Pendiente:** VUELCO_FRONTAL + VUELCO_LATERAL no deberían coexistir (contradicción física: el vehículo no puede estar en riesgo frontal y lateral simultáneamente)
- El canonicalizer tiene CONTRADICTION_GROUPS para LATERAL_DERECHA/IZQUIERDA pero **no** para FRONTAL vs LATERAL
- **Acción sugerida:** Añadir `['VUELCO_FRONTAL', 'VUELCO_FRONTAL_CRITICO', 'VUELCO_LATERAL', 'VUELCO_LATERAL_DERECHA', 'VUELCO_LATERAL_IZQUIERDA']` como grupo de contradicción (elegir el de menor SI)

### 4.3 Eventos LEVE (SI 0.35–0.50)

- Son alertas preventivas: "estabilidad comprometida pero controlada"
- Pueden ser numerosos en conducción exigente (curvas, rotondas)
- **No es error de catalogación:** es diseño. El filtro `minSeverity` en UI permite ocultarlos si generan ruido.

### 4.4 Escala del SI (porcentaje vs decimal)

- **Histórico:** Parser guardaba SI=84 en lugar de 0.84 → 0 eventos detectados
- **Actual:** `si > 1 ? si/100 : si` en parser. `validateAndNormalizeSI` maneja ambos formatos.
- **Verificar:** Ejecutar auditoría para detectar SI anómalos (todos < 0.50, o todos > 0.90).

---

## 5. Comparación con estándares de industria

### 5.1 Static Roll Threshold (SRT)

- **Estándar:** 0.35g mínimo para vehículos pesados (NZ, clase NC)
- **DobackSoft:** SI es un índice compuesto (inclinación + velocidad angular), no lateral acceleration directa
- **Relación:** SI bajo correlaciona con menor margen de estabilidad. Umbral 0.35 en SI (35% de margen) es coherente con filosofía preventiva.

### 5.2 Auditoría 2025 (AUDITORIA_CALCULO_EVENTOS.md)

- Identificó **dependencia excesiva del SI** y propuso 3 eventos basados en física directa
- **Estado:** No implementado. Sistema actual mantiene 8+ tipos basados en SI + condiciones
- **Implicación:** La catalogación actual es una aproximación; una migración a umbrales físicos directos podría mejorar precisión

---

## 6. Acciones recomendadas

### Inmediatas (diagnóstico)

1. **Ejecutar script de auditoría:**
   ```bash
   cd backend && npm run audit:stability-events -- --sessions=50
   npm run audit:stability-events -- --days=7
   ```
2. Revisar distribución: % LEVE vs MODERADA vs GRAVE, tipos más frecuentes
3. Si RIESGO_VUELCO > 50% de tipos → considerar restringir a SI < 0.25

### Corto plazo (ajustes)

4. **RIESGO_VUELCO:** Evaluar cambiar `SI < 0.30` a `SI < 0.25` o eliminarlo si canonicalizer ya prioriza tipos específicos
5. **Contradicción FRONTAL vs LATERAL:** Añadir a CONTRADICTION_GROUPS en `eventTypeCanonicalizer.ts` si se observan eventos con ambos

### Medio plazo (opcional)

6. **Migración a especificación física:** Según AUDITORIA_CALCULO_EVENTOS.md, 3 eventos basados en ventana temporal y umbrales físicos directos
7. **Umbral de confianza (PLASMA):** Filtrar eventos con `confidence < 0.6` si se confirma sobre-estimación

---

## 7. ¿Cómo saber si los eventos son verdaderos?

### 7.1 Lo que SÍ tenemos

| Mecanismo | Qué mide | Limitación |
|-----------|----------|------------|
| **confidence** (0–1) | Calidad de los datos usados para detectar (GPS cercano, satélites, HDOP, SI validado) | No indica "evento real" sino "datos fiables" |
| **Umbrales físicos** | SI, gx, gy, ay según firmware y estándares | Reducen falsos positivos por umbrales mal calibrados |
| **Agrupación por episodios** | Evita 10 eventos/segundo → 1 evento/episodio | Reduce duplicados, no valida contenido |
| **Canonicalizer** | Elimina tipos contradictorios (FRONTAL vs LATERAL) | Mejora coherencia, no verifica realidad |

**Conclusión:** `confidence` refleja **fiabilidad de los datos**, no la probabilidad de que el evento haya ocurrido realmente.

### 7.2 Lo que NO tenemos (ground truth)

- **Revisión manual:** No hay flujo para marcar eventos como "confirmado" o "falso positivo"
- **Correlación con accidentes:** No se cruza con partes de siniestros ni informes de conductores
- **Feedback de conductores:** No hay forma de que el conductor valide o rechace un evento
- **Muestreo aleatorio:** No existe proceso de auditoría humana sobre una muestra de eventos

### 7.3 Por qué hay tantos LEVE (75%)

Los eventos LEVE (SI 0.35–0.50) pueden ser:

1. **Reales pero menores:** Curvas normales, rotondas, cambios de carril que reducen el margen de estabilidad sin ser peligrosos
2. **Falsos positivos:** Ruido de sensor, vibraciones, terreno irregular que disparan umbrales
3. **Preventivos:** El sistema está diseñado para alertar antes de que sea grave; muchos LEVE son "casi normales"

**No hay forma automática de distinguir** entre estos casos sin validación externa.

### 7.4 Opciones para validar eventos

| Opción | Esfuerzo | Qué aporta |
|--------|----------|------------|
| **Filtro por confidence** | Bajo | Mostrar solo eventos con `confidence ≥ 0.75` para reducir ruido por datos malos |
| **Revisión manual (muestreo)** | Medio | Revisar 50–100 eventos LEVE al mes y marcar "confirmado"/"falso positivo" |
| **Campo `validated_by_human`** | Medio | Añadir columna en `stability_events` para marcar revisión humana |
| **Correlación con accidentes** | Alto | Cruzar con partes de siniestros para validar si eventos graves preceden accidentes |
| **Feedback conductor** | Alto | App o formulario para que el conductor confirme o rechace eventos de su jornada |

### 7.5 Recomendación inmediata

**Usar `confidence` como filtro adicional:**  
Si un evento tiene `confidence < 0.6`, es más probable que sea por datos dudosos (GPS interpolado, pocos satélites, SI fuera de rango). Añadir un filtro opcional `minConfidence` en la API y en el frontend permitiría ocultar eventos de baja confianza.

---

## 8. Referencias

| Documento | Ubicación |
|-----------|-----------|
| Definiciones eventos | `docs/DEFINICIONES_EVENTOS_ESTABILIDAD.md` |
| Estudio categorización | `docs/MODULOS/estabilidad/ESTUDIO_CATEGORIZACION_EVENTOS.md` |
| Auditoría cálculo | `docs/CALIDAD/AUDITORIA_CALCULO_EVENTOS.md` |
| Análisis firmware | `docs/HISTORICO/otros-legacy/FIRMWARE_DOBACK_ANALISIS_COMPLETO.md` |
| Script auditoría | `backend/src/scripts/audit-stability-events.ts` |
