# Resumen del informe DOBACK024 — Para cliente

**Fecha:** 19 de marzo de 2026  
**Versión:** 2 (actualizada con corrección software)  
**Organización:** CMadrid  
**Periodo:** 01/10/2025 – 01/03/2026

---

## 1. Resumen ejecutivo

1. Los cálculos del reporte de estabilidad son correctos; el sistema StabilSafe funciona bien.
2. El vehículo 11.11 registra 12 veces más incidencias que el 41.11 porque su sensor (DOBACK024) genera datos defectuosos, no por la conducción.
3. El sensor muestra valores imposibles (ángulos de inclinación de hasta ±128.000°) y una variabilidad anormal que provoca miles de incidencias falsas.
4. Se estima que entre 4.500 y 5.000 de las incidencias del reporte son espurias, generadas por el fallo del sensor.
5. **Solución definitiva:** Revisar físicamente el dispositivo DOBACK024 (montaje, cableado, calibración) y sustituirlo si el problema continúa.
6. **Corrección aplicada en software (19/03/2026):** DobackSoft ha implementado una corrección que filtra datos imposibles y reduce el ruido del sensor, de modo que los reportes generados a partir de ahora (y los recalculados) reflejarán una estimación más realista (~6–7 inc/h en lugar de 12,6).

---

## 2. ¿Sigue estando todo bien o hemos descubierto más?

**Sí, las conclusiones principales se mantienen.** La auditoría inicial era correcta. Además hemos añadido:

| Aspecto | Descubrimiento adicional |
|---------|---------------------------|
| **Frecuencia** | El problema es **crónico**: el 11.11 genera incidentes en el **86% de las sesiones**, frente al 11% del 41.11. No es algo ocasional. |
| **Origen de los incidentes** | Las sesiones con más incidentes no suelen tener roll extremo (>10.000°). La **variabilidad del SI** (oscilaciones del índice de estabilidad) es la causa principal; los picos de roll imposible aparecen en otras sesiones y confirman el fallo. |
| **Picos agudos** | Nov 2025 mostró datos muy corruptos (stddev alto, miles de mediciones con roll imposible); otros meses tienen menos. Hay un patrón crónico + rachas agudas. |
| **Corrección software** | Se ha implementado y validado una corrección que reduce la tasa del 11.11 de ~12,6 a ~6–7 inc/h, en línea con el resto de la flota. |

---

## 3. Solución implementada (corrección software)

Para **datos pasados y futuros**, DobackSoft ha implementado una corrección que se aplica **solo cuando se detecta** el patrón de sensor anómalo en cada sesión:

1. **Filtrar mediciones con roll imposible:** se descartan mediciones con ángulo de inclinación \|roll\| > 1000° (físicamente imposible).
2. **Suavizado EMA del SI:** se aplica una media móvil exponencial (ventana 7) al Índice de Estabilidad para reducir la variabilidad debida al ruido del sensor.

**Ventajas:**

- Solo se corrige donde hay anomalía; si el sensor se repara, la corrección deja de aplicarse automáticamente.
- El filtro de roll elimina datos que sabemos que son erróneos, sin suposiciones adicionales.
- El suavizado reduce la variabilidad residual del SI.
- Validado: la tasa del 11.11 pasa a ~6–7 incidencias/hora, en rango similar al resto de la flota.

**Estado:** Corrección en producción. Recalculo de datos del 11.11 en curso (19/03/2026).

---

## 4. Alternativas evaluadas

| Alternativa | Descripción | Estado |
|-------------|-------------|--------|
| **Revisión física del sensor** | Comprobar montaje, cableado, conectores y calibración. Sustituir si es necesario. | **Solución definitiva.** Recomendada siempre. |
| **Filtro roll + EMA** | Eliminar roll imposible y suavizar SI. | **Implementada.** Es la corrección actual. |
| **Solo filtro de roll** | Descartar solo mediciones con \|roll\| > 1000°. | No basta: muchas sesiones problemáticas no tienen roll extremo. |
| **Solo suavizado EMA** | Suavizar SI sin filtrar roll. | Parcialmente efectivo; la combinación es más segura. |
| **Umbral adaptativo** | Subir el umbral de incidente para el 11.11. | Descartada: podría ocultar incidentes reales. |
| **Ponderación por confianza** | Marcar eventos con nivel de confianza en el reporte. | Complementaria; no corrige el problema de fondo. |

---

## 5. Carta para el cliente

---

Tras la auditoría del reporte de estabilidad organizacional de CMadrid, le comunicamos las siguientes conclusiones:

**El sistema funciona correctamente.** Hemos verificado que los cálculos del reporte coinciden con los datos de la base de datos. La metodología aplicada a velocidad, claves operativas y estabilidad es coherente y se aplica por igual a todos los vehículos.

**El vehículo 11.11 presenta una anomalía.** Este vehículo concentra el 78% de las incidencias de estabilidad con una tasa de 12,6 incidencias por hora, frente a 1,1 del vehículo 41.11, que tiene un uso similar. Tras el análisis, no se debe a un error de software ni a una conducción diferente, sino a un **fallo del sensor de estabilidad** instalado en el vehículo 11.11 (dispositivo DOBACK024).

**Evidencia del fallo del sensor.** El dispositivo DOBACK024 genera datos anómalos: valores de inclinación imposibles (hasta ±128.000°) y una variabilidad anormal que provoca miles de cruces falsos del umbral de incidencia. Se estima que entre 4.500 y 5.000 incidencias del total son espurias, generadas por el sensor, no por la conducción.

**Corrección aplicada en software (19/03/2026).** DobackSoft ha implementado una corrección que:
- Filtra mediciones con ángulos de inclinación imposibles (>1000°).
- Suaviza la variabilidad del Índice de Estabilidad en sesiones con patrón anómalo.

Esta corrección se aplica solo cuando se detecta el patrón de sensor defectuoso; si el dispositivo se repara, dejará de aplicarse automáticamente. Tras el recálculo, los reportes del 11.11 reflejarán una tasa estimada de ~6–7 incidencias/hora, más coherente con el resto de la flota.

**Recomendación de mantenimiento.** A pesar de la corrección software, se recomienda revisar físicamente el dispositivo DOBACK024 (montaje, cableado, conectores y calibración). Si tras la calibración el problema persiste, sustituir el dispositivo. La corrección software compensa el fallo en los datos, pero no sustituye la revisión física del equipo.

**Interpretación de los reportes.** Con la corrección aplicada, los reportes regenerados del 11.11 serán más fiables. Los datos de velocidad y claves operativas siguen siendo correctos (provienen de GPS). Los vehículos 41.11, 11.30 y 41.21 presentan datos fiables. La corrección reduce de forma automática el impacto del sensor defectuoso en los totales organizacionales.

**Nota adicional.** El vehículo 11.30 sí merece atención operativa real: tiene una tasa de incidencias más alta (6,5/h) y un porcentaje elevado de incidencias graves (22,5%), lo que puede indicar un tipo de vehículo más inestable o rutas más exigentes.

Quedamos a su disposición para cualquier aclaración.

Atentamente,  
Equipo DobackSoft

---

## 6. Referencias técnicas (uso interno)

- `docs/AUDITORIA/EXPLICACION-COMPLETA-1111.md` — Explicación detallada del problema
- `docs/AUDITORIA/SISTEMA-CORRECCION-SENSOR-ANOMALO.md` — Diseño de la corrección
- `docs/AUDITORIA/COMPARATIVA-SOLUCIONES-SENSOR-ANOMALO.md` — Alternativas evaluadas
- `docs/AUDITORIA/INFORME-SENSOR-DOBACK024-2026-03-19.md` — Informe técnico completo
