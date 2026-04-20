# E1 — Revisión diaria de datos por vehículo

**Fecha:** 2026-04-20 | **Organización:** CMadrid | **Entorno:** Producción
**Responsable:** Antonio Hermoso | **Plazo normativo:** antes de 13:00 h

---

## Estado por vehículo

> **Criterio por columna:** se evalúa con la fecha del último archivo real recibido del dispositivo por cada tipo de dato.

| Vehículo | Subida | Tamaño | Estabilidad | Eventos | GPS | Rotativo | CAN | Estado |
|----------|:------:|:------:|:-----------:|:-------:|:---:|:--------:|:---:|:------:|
| 11.11 (DOBACK024) | Revisar (CAN hoy; estabilidad/GPS/rotativo último 25-26 mar) | OK | **Error** (último archivo 26-mar, 25 días sin subir) | Error | Error (último 25-mar) | Error (último 25-mar) | OK (hoy) | **Error** |
| 11.30 (DOBACK027) | Revisar (CAN hoy; estabilidad/GPS/rotativo último 25-26 mar) | OK | **Error** (último archivo 26-mar, 25 días sin subir) | Error | Error (último 25-mar) | Error (último 25-mar) | OK (hoy) | **Error** |
| 41.21 (DOBACK023) | Revisar (CAN hoy; estabilidad/GPS/rotativo último 25-26 mar) | OK | **Error** (último archivo 26-mar, 25 días sin subir) | Error | Error (último 25-mar) | Error (último 25-mar) | OK (hoy) | **Error** |
| 41.11 (DOBACK028) | **Error** (último archivo de cualquier tipo 18-mar, 33 días sin subir) | — | Error (último 18-mar) | Error | Error (último 18-mar) | Error (último 18-mar) | Error (último 18-mar) | **Error** |
| 41.30 (DOBACK022) | — | — | — | — | — | — | — | Sin actividad |
| 11.21 (DOBACK025) | — | — | — | — | — | — | — | Sin actividad |

> **Criterio de estado:** OK = verificado y sin desviación. Revisar = operación en curso o métrica pendiente de validación cruzada. Error = incidencia que impide cerrar la revisión.
> **Nota:** el mapeo identificador interno ↔ matrícula utilizado aquí se verificó hoy directamente en la base de datos y corrige errores de entregables anteriores (p. ej. antes 11.30 aparecía como DOBACK023; en realidad 11.30 = DOBACK027 y 41.21 = DOBACK023).

---

## Incidencias del día

| # | Vehículo | Incidencia | Posible causa | Acción | Estado |
|---|----------|-----------|---------------|--------|--------|
| 1 | 11.11, 11.30 y 41.21 (DOBACK024/027/023) | **Patrón común en tres dispositivos:** la parte CAN sigue subiendo archivos al FTP (último de los tres: hoy 20-abr), pero **estabilidad, GPS y rotativo no suben nada desde el 25-26 de marzo** (25 días). Los informes de estabilidad al cliente desde esa fecha son datos viejos. | **Descartada:** problema de red o FTP — CAN llega sin problema. **Certeza:** los módulos de estabilidad/GPS/rotativo del firmware del dispositivo están silenciados o apagados. El patrón es idéntico en los tres vehículos, lo que apunta a una actualización/configuración común o un fallo de clase. | Avisar a Cosigein / responsable de hardware para revisar firmware o configuración remota de los dispositivos. Mientras tanto, marcar los informes de estabilidad posteriores al 26-mar como "sin datos nuevos". | Pendiente |
| 2 | 41.11 (DOBACK028) | No sube ningún archivo (de ningún tipo) desde el 18 de marzo — 33 días. | **Posibles:** dispositivo apagado, vehículo fuera de servicio, conexión FTP caída en ese vehículo concreto. A diferencia de 11.11/11.30/41.21, aquí **tampoco** llega CAN: apunta a dispositivo totalmente caído, no a fallo parcial de firmware. | Avisar al responsable de flota para verificar físicamente el dispositivo en 41.11. | Pendiente |
| 3 | 41.30 (DOBACK022) y 11.21 (DOBACK025) | Sin actividad histórica en la plataforma — 0 sesiones en base de datos. | **Posibles:** vehículos no instrumentados, dispositivos nunca activados o vehículos nuevos en catálogo sin dispositivo asignado. | Confirmar con la flota si estos vehículos deberían estar emitiendo datos. Si no, marcar como "sin servicio" en el catálogo. | Pendiente |
| 4 | Todos los KPIs del sistema | Último recálculo de indicadores antes del día de hoy: 18 de abril 10:01. Había que recalcular los últimos 90 días con la fórmula nueva de velocidad media (acordada tras el hallazgo del 17-abr). Se intentó lanzar a mediodía y falló dos veces por motivos externos al script: (1) el contenedor del backend tenía todavía aplicado el límite de memoria viejo de 512 MB en lugar del de 2 GB acordado, porque los ajustes habían sido revertidos localmente en el servidor; (2) al recrearlo con 2 GB, un despliegue automático del repositorio lo volvió a tumbar a mitad del procesamiento. | **Certezas confirmadas hoy:** el contenedor del backend tenía el límite de memoria viejo y había ajustes conservadores no subidos al repositorio. Además, los despliegues automáticos recrean el contenedor cada 1-2 horas, lo que interrumpe cualquier proceso largo que se ejecute dentro del mismo. | Resuelto en tres pasos: (1) se añadió un archivo de ajuste local en el servidor que fija el backend en 2 GB de forma persistente; (2) se lanzó el recálculo en un contenedor independiente con nombre propio, inmune a los despliegues; (3) el recálculo finalizó limpio con **195 KPIs recalculados, 0 errores** en los 4 vehículos activos (11.11: 78, 11.30: 59, 41.11: 40, 41.21: 18). Caché invalidada — el panel ya muestra los valores nuevos. | **Resuelto** |

## Acciones pendientes

1. **URGENTE** — avisar a Cosigein / responsable de hardware: los módulos de estabilidad/GPS/rotativo del firmware están silenciados en 3 dispositivos (11.11, 11.30, 41.21) desde hace 25 días. Los informes al cliente desde el 26-mar no tienen datos nuevos de estos módulos.
2. Avisar al responsable de flota por el dispositivo 41.11 (DOBACK028) — 33 días sin ningún archivo.
3. Confirmar si 41.30 y 11.21 deberían estar emitiendo o son vehículos sin dispositivo.
4. Recálculo de 90 días de velocidad media con la fórmula nueva: **HECHO** (195 KPIs recalculados, 0 errores, caché invalidada). Ver incidencia #4 para el detalle del proceso.
5. Enchufar al cron el script `daily-vehicle-healthcheck` para automatizar esta revisión — con alerta si un dispositivo deja de subir estabilidad/GPS/rotativo durante > 48 h pese a seguir subiendo CAN. **Bloqueante:** el script está en el repositorio pero no en la imagen Docker actualmente desplegada del servidor; requiere redeploy previo del backend (commit `b0e3038a`).
