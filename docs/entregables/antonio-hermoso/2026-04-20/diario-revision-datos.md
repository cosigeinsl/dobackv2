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
| 4 | Todos los KPIs del sistema | Último recálculo de indicadores: 18 de abril 10:01. Se intentó lanzar el recálculo histórico de 90 días hoy a mediodía; crasheó por falta de memoria y dejó la BD con ~250 KPIs borrados sin recalcular (1.020 → 770). El recálculo hay que rehacerlo completo. | **Certeza nueva descubierta hoy:** el contenedor del backend está al **99,98 % de su memoria asignada (511,9 MiB de 512 MiB)**. El fix que ampliaba el límite a 2 GB (acordado en el sprint de auditoría) está en el archivo de configuración de Docker del repositorio pero **nunca se aplicó al servidor** — requiere un redeploy con recreación forzada del contenedor para que tenga efecto. Mientras no se haga, cualquier proceso adicional en el contenedor lo tumba. | **Primero:** redeploy del servidor con `docker compose up -d --force-recreate` para aplicar el límite de 2 GB al contenedor backend. **Después:** relanzar el recálculo de 90 días con la fórmula nueva, vehículo por vehículo con log en el host para poder retomar si algo falla. | Pendiente (bloqueado por redeploy) |

## Acciones pendientes

1. **URGENTE** — avisar a Cosigein / responsable de hardware: los módulos de estabilidad/GPS/rotativo del firmware están silenciados en 3 dispositivos (11.11, 11.30, 41.21) desde hace 25 días. Los informes al cliente desde el 26-mar no tienen datos nuevos de estos módulos.
2. Avisar al responsable de flota por el dispositivo 41.11 (DOBACK028) — 33 días sin ningún archivo.
3. Confirmar si 41.30 y 11.21 deberían estar emitiendo o son vehículos sin dispositivo.
4. **Redeploy del servidor** con recreación forzada del contenedor del backend para que el límite de memoria de 2 GB (ya en la configuración) se aplique realmente. Sin esto el servidor está al 99,98 % de su memoria y cualquier operación pesada lo tumba. **Después** del redeploy, relanzar el recálculo de 90 días (rehacer completo: el intento de hoy dejó ~250 KPIs borrados sin recalcular).
5. Enchufar al cron el script `daily-vehicle-healthcheck` para automatizar esta revisión — con alerta si un dispositivo deja de subir estabilidad/GPS/rotativo durante > 48 h pese a seguir subiendo CAN. **Bloqueante:** el script está en el repositorio pero no en la imagen Docker actualmente desplegada del servidor; requiere redeploy previo del backend (commit `b0e3038a`).
