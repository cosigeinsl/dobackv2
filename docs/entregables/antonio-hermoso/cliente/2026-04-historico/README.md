# Reporte organizacional — CMadrid · Histórico completo

**Fecha de generación:** 2026-04-23 (regeneración final — sólo resumen)
**Rango cubierto:** 2025-09-29 → 2026-04-23 (≈ 7 meses — todo el periodo con datos disponibles)
**Archivo:** `CMadrid-Historico-Sep2025-Abr2026.pdf` (18 KB)

## Qué contiene

Fichas de resumen por vehículo con los **conteos de eventos de estabilidad
filtrados por corroboración GPS**, agrupados por severidad. No incluye listado
detallado de incidentes ni listado detallado de violaciones de velocidad —
sólo el resumen agregado del periodo.

## Cambio metodológico respecto al reporte de Marzo 2026

Este reporte es el primero que aplica **doble corroboración sensor + GPS** a los
eventos de estabilidad de los 4 vehículos con dispositivo activo. Un evento sólo
se reporta si, en una ventana de ±2 segundos alrededor del incidente, los datos
GPS confirman una maniobra física real: cambio brusco de velocidad (> 5 km/h) o
cambio brusco de dirección (> 15°).

El motivo del cambio está detallado en el informe a dirección
[`../../direccion/2026-04-22-informe-11.11.pdf`](../../direccion/2026-04-22-informe-11.11.pdf).

## Eventos en bruto vs eventos reportados

| Vehículo | Brutos | Corroborados | % |
|----------|:------:|:------------:|:-:|
| 11.11    | 8.252  | **3.257**    | 39,5 % |
| 11.30    | 1.076  | **343**      | 31,9 % |
| 41.11    | 473    | **227**      | 48,0 % |
| 41.21    | 115    | **58**       | 50,4 % |

Las tasas de corroboración de los cuatro vehículos están dentro del mismo rango
(31,9 % – 50,4 %) — el filtro se aplica de forma homogénea a toda la flota. Los
eventos graves del 11.11 están corroborados al 78 %, coherente con el resto
(78-83 %).

## Limitación conocida del rango

Los 4 dispositivos dejaron de subir datos de estabilidad, GPS y rotativo entre
el 18 y el 26 de marzo de 2026. Desde esas fechas sólo suben CAN. Por eso los
datos del tramo final (28-mar → 22-abr) son parciales. El reporte anterior
(Marzo 2026) comparte la misma limitación.

## Generación

Reporte generado desde `generateVehicleFichaReport` + `PDFExportService.generateOrgVehiclesFichaPDF`
con la opción `gpsCorroboratedOnly: true` activada. La lista de eventos
corroborados se calculó con el piloto F y se persistió en la tabla
`stability_event_corroboration` (3.880 IDs).

- Organización: `9d91c088-5941-40d7-8ff0-7bcd104fd563` (CMadrid).
- Modo: `skipRecalculation=true` (usar KPIs ya persistidos).
- Severidad: todas (LEVE + MODERADA + GRAVE).

## Estado

**Aprobado por dirección el 2026-04-23** ("sí a las 4 decisiones" del
informe `2026-04-22-informe-11.11.pdf`). Modo de comunicación escogido:
**transparencia total** (se explica el fallo del dispositivo + la
metodología nueva).

Acompañar el envío con la carta `carta-cliente.md` (borrador redactado —
pendiente firma de dirección antes de enviar).
