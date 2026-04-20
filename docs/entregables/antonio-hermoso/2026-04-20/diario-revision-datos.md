# E1 — Revisión diaria de datos por vehículo

**Fecha:** 2026-04-20 | **Organización:** CMadrid | **Entorno:** Producción
**Responsable:** Antonio Hermoso | **Plazo normativo:** antes de 13:00 h

---

## Estado por vehículo

| Vehículo | Subida | Tamaño | Estabilidad | Eventos | GPS | Rotativo | CAN | Estado |
|----------|:------:|:------:|:-----------:|:-------:|:---:|:--------:|:---:|:------:|
| 11.11 (DOBACK024) | OK (714 arch., último hoy) | OK | Revisar (última sesión procesada 15-abr) | Revisar | Revisar | OK | OK | **Revisar** |
| 11.30 (DOBACK027) | OK (863 arch., último hoy) | OK | Error (última sesión procesada 01-abr) | Error | Error | OK | OK | **Error** |
| 41.21 (DOBACK023) | OK (183 arch., último hoy) | OK | Revisar (última sesión procesada 15-abr) | Revisar | Revisar | OK | OK | **Revisar** |
| 41.11 (DOBACK028) | Error (último archivo 18-mar, 33 días sin subir) | — | Error (última sesión 16-mar) | Error | Error | — | — | **Error** |
| 41.30 (DOBACK022) | — | — | — | — | — | — | — | Sin actividad |
| 11.21 (DOBACK025) | — | — | — | — | — | — | — | Sin actividad |

> **Criterio de estado:** OK = verificado y sin desviación. Revisar = operación en curso o métrica pendiente de validación cruzada. Error = incidencia que impide cerrar la revisión.
> **Nota:** el mapeo identificador interno ↔ matrícula utilizado aquí se verificó hoy directamente en la base de datos y corrige errores de entregables anteriores (p. ej. antes 11.30 aparecía como DOBACK023; en realidad 11.30 = DOBACK027 y 41.21 = DOBACK023).

---

## Incidencias del día

| # | Vehículo | Incidencia | Posible causa | Acción | Estado |
|---|----------|-----------|---------------|--------|--------|
| 1 | 41.11 (DOBACK028) | No sube archivos raw desde el 18 de marzo (33 días). Última sesión procesada el 16 de marzo. | **Posibles:** dispositivo apagado, conexión FTP perdida, vehículo fuera de servicio. **Sin certeza** — requiere contacto con responsable de flota. | Avisar al responsable de flota para verificar estado físico del dispositivo. | En curso |
| 2 | 11.30 (DOBACK027) | El dispositivo sube archivos raw a diario (último hoy), pero las sesiones en la plataforma están paradas desde el 1 de abril — 19 días de archivos sin procesar. | **Certeza:** los archivos llegan al servidor. **Posible causa del no procesamiento:** cola de ingesta parada para este vehículo o error silencioso en el procesador. Pendiente de investigación. | Revisar logs de la cola de ingesta para este vehículo y relanzar procesamiento. | Pendiente |
| 3 | 11.11 (DOBACK024) y 41.21 (DOBACK023) | Desfase de 5 días entre archivos raw (llegando hoy) y última sesión procesada (15 abril). Menor que el caso de 11.30. | **Posible:** ingesta con latencia habitual del fin de semana. Puede resolverse al ejecutarse la cola de procesamiento de hoy. | Monitorizar: si a las 15:00 h de hoy no se han procesado, investigar como incidencia #2. | En curso |
| 4 | Todos los KPIs del sistema | Último recálculo de indicadores: 18 de abril 10:01 (hace 2 días). El recálculo histórico de 90 días con la fórmula nueva de velocidad media (pendiente desde el 17 abril) sigue sin lanzar. | **Certeza:** la corrección de la fórmula está aplicada en producción, pero los valores históricos mantienen la fórmula antigua hasta que se relance el cálculo sobre el rango pasado. | Lanzar recálculo de los últimos 90 días antes del próximo PDF al cliente. | Pendiente |

## Acciones pendientes

1. Contactar al responsable de flota por el dispositivo 41.11 (DOBACK028) — 33 días sin subir.
2. Revisar cola de ingesta de 11.30 (DOBACK027) y relanzar procesamiento de los archivos del 2 al 20 de abril.
3. Lanzar recálculo de KPIs de los últimos 90 días con la fórmula nueva de velocidad media.
4. Enchufar al cron el script diario de verificación de datos para automatizar esta revisión.
5. Volver a revisar a las 15:00 h el estado de 11.11 y 41.21 — si no se han procesado los archivos de hoy, investigar pipeline general.
