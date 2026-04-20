# Reporte organizacional — CMadrid · Marzo 2026

**Fecha de generación:** 2026-04-21 (primer reporte tras fix de velocidad media)
**Rango cubierto:** 2026-03-01 a 2026-03-31
**Archivo:** `CMadrid-Marzo-2026.pdf` (55 páginas, 140 KB)

## Contenido

Fichas por vehículo con:
- Datos de estabilidad detallados.
- Datos de velocidad detallados.
- Todas las severidades.
- 8 vehículos del catálogo de la organización.

## Significación de este reporte

Es el primer reporte organizacional generado tras aplicar la **fórmula nueva de
velocidad media** acordada el 2026-04-17 (ponderada por duración del intervalo
en lugar de promedio aritmético simple). Los valores de velocidad media que
aparecen en estas fichas son los "verdaderos" — los reportes anteriores tenían
un sesgo de hasta 66 veces en vehículos con muestreo GPS irregular.

## Limitación conocida del rango

Los 4 dispositivos activos de la flota (11.11, 11.30, 41.21, 41.11) dejaron
de subir datos de estabilidad, GPS y rotativo entre el 18 y el 26 de marzo.
Desde esas fechas solo suben CAN (excepto 41.11 que dejó de subir todo). Los
primeros 25 días de marzo están bien cubiertos; los últimos 5 días del mes
muestran datos parciales.

## Generación

El reporte se generó en un contenedor independiente llamando directamente a
`generateVehicleFichaReport` + `PDFExportService.generateOrgVehiclesFichaPDF`
con los KPIs ya recalculados (195 KPIs del rango 90 d con la fórmula nueva).

- Organización: `9d91c088-5941-40d7-8ff0-7bcd104fd563` (CMadrid).
- Modo: `skipRecalculation=true` (usar KPIs persistidos, ya recalculados ayer).
- Incluye detalles de estabilidad + velocidad.
- Sin filtro de severidad (todas).
