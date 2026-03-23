# Resumen del informe DOBACK024 — Para cliente

**Fecha:** 19 de marzo de 2026  
**Organización:** CMadrid  
**Periodo:** 01/10/2025 – 01/03/2026

---

## Resumen ejecutivo (5 líneas)

1. Los cálculos del reporte de estabilidad son correctos; el sistema StabilSafe funciona bien.
2. El vehículo 11.11 registra 12 veces más incidencias que el 41.11 porque su sensor (DOBACK024) genera datos defectuosos, no por la conducción.
3. El sensor muestra valores imposibles (ángulos de inclinación de hasta ±128.000°) y una variabilidad anormal que provoca miles de incidencias falsas.
4. Se estima que entre 4.500 y 5.000 de las 7.107 incidencias del reporte son espurias, generadas por el fallo del sensor.
5. La solución es revisar físicamente el dispositivo DOBACK024 (montaje, cableado, calibración) y sustituirlo si el problema continúa.

---


Tras la auditoría del reporte de estabilidad organizacional de CMadrid, le comunicamos las siguientes conclusiones:

**El sistema funciona correctamente.** Hemos verificado que los cálculos del reporte coinciden con los datos de la base de datos. La metodología aplicada a velocidad, claves operativas y estabilidad es coherente y se aplica por igual a todos los vehículos.

**El vehículo 11.11 presenta una anomalía.** Este vehículo concentra el 78% de las incidencias de estabilidad (5.546 de 7.107) con una tasa de 12.6 incidencias por hora, frente a 1.1 del vehículo 41.11, que tiene un uso similar. Tras el análisis, no se debe a un error de software ni a una conducción diferente, sino a un **fallo del sensor de estabilidad** instalado en el vehículo 11.11 (dispositivo DOBACK024).

**Evidencia del fallo del sensor.** El dispositivo DOBACK024 genera datos anómalos: valores de inclinación imposibles (hasta ±128.000°) y una variabilidad anormal que provoca miles de cruces falsos del umbral de incidencia. Se estima que entre 4.500 y 5.000 incidencias del total son espurias, generadas por el sensor, no por la conducción.

**Recomendación.** Revisar físicamente el dispositivo DOBACK024 (montaje, cableado, conectores y calibración). Si tras la calibración el problema persiste, sustituir el dispositivo. Una vez resuelto, DobackSoft recalculará los datos y generará un nuevo reporte actualizado.

**Interpretación del reporte actual.** Mientras se resuelve el problema del sensor, los datos de estabilidad del vehículo 11.11 no deben considerarse fiables. Los datos de velocidad y claves operativas sí son correctos (provienen de GPS). Los vehículos 41.11, 11.30 y 41.21 presentan datos fiables. Para el total organizacional, se puede restar aproximadamente 5.000 incidencias para obtener una estimación real.

**Nota adicional.** El vehículo 11.30 sí merece atención operativa real: tiene una tasa de incidencias más alta (6.5/h) y un porcentaje elevado de incidencias graves (22.5%), lo que puede indicar un tipo de vehículo más inestable o rutas más exigentes.

Quedamos a su disposición para cualquier aclaración.

Atentamente,  
Equipo DobackSoft
