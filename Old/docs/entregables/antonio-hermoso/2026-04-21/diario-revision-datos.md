# E1 — Revisión diaria de datos por vehículo

**Fecha:** 2026-04-21 | **Organización:** CMadrid | **Entorno:** Producción
**Responsable:** Antonio Hermoso | **Plazo normativo:** antes de 13:00 h

---

## Estado por vehículo

| Vehículo | Subida | Tamaño | Estabilidad | Eventos | GPS | Rotativo | CAN | Estado |
|----------|:------:|:------:|:-----------:|:-------:|:---:|:--------:|:---:|:------:|
| 11.11 (DOBACK024) | **Error** (0 archivos hoy; último CAN 20-abr 19:55; resto sin subir desde 25-26 mar) | OK | **Error** (último 26-mar, 26 días sin subir) | Error | Error (último 25-mar) | Error (último 25-mar) | **Error** (sin archivos hoy; último 20-abr) | **Error** |
| 11.30 (DOBACK027) | **Error** (0 archivos hoy; último CAN 20-abr 10:07; resto sin subir desde 25-26 mar) | OK | **Error** (último 26-mar, 26 días sin subir) | Error | Error (último 25-mar) | Error (último 25-mar) | **Error** (sin archivos hoy; último 20-abr) | **Error** |
| 41.21 (DOBACK023) | **Error** (0 archivos hoy; último CAN 20-abr 11:46; resto sin subir desde 26-mar) | OK | **Error** (último 26-mar, 26 días sin subir) | Error | Error (último 26-mar) | Error (último 26-mar) | **Error** (sin archivos hoy; último 20-abr) | **Error** |
| 41.11 (DOBACK028) | **Error** (sin archivos de ningún tipo desde 18-mar, 34 días) | — | Error (último 18-mar) | Error | Error (último 18-mar) | Error (último 18-mar) | Error (último 18-mar) | **Error** |
| 41.30 (DOBACK022) | — | — | — | — | — | — | — | Sin actividad |
| 11.21 (DOBACK025) | — | — | — | — | — | — | — | Sin actividad |

> **Criterio de estado:** OK = verificado y sin desviación. Revisar = operación en curso o métrica pendiente de validación cruzada. Error = incidencia que impide cerrar la revisión.

> **Diferencia frente al día de ayer:** empeoramiento. Ayer los tres dispositivos "activos" (11.11, 11.30, 41.21) al menos subían archivos CAN — hoy ningún archivo ha llegado al FTP de ningún vehículo. El cuarto (41.11) sigue igual que los 34 últimos días.

---

## Incidencias del día

| # | Vehículo | Incidencia | Posible causa | Acción | Estado |
|---|----------|-----------|---------------|--------|--------|
| 1 | Los 4 dispositivos activos | **Ningún dispositivo subió archivos al FTP hoy.** El CAN, que era lo único que estaba funcionando en 11.11, 11.30 y 41.21, también ha cesado desde anoche (último archivo CAN de cualquier vehículo: 20-abr 19:55). | **Posibles:** caída del FTP del servidor, caída de la conectividad de los dispositivos, apagado de la flota, fallo eléctrico en el parque. **Sin certeza** — requiere comprobar primero que el FTP del servidor acepta subidas (es lo más rápido de descartar), y en paralelo contactar con la flota para verificar el estado físico. | (1) Verificar acceso al FTP del servidor desde un cliente externo con credenciales normales (subir un archivo de prueba). (2) Si el FTP está sano, contactar a la flota para verificar estado físico. (3) Si la flota confirma vehículos operativos, escalar a Cosigein — puede ser cambio reciente en el firmware. | Pendiente (prioridad alta) |
| 2 | 11.11, 11.30 y 41.21 | Sigue sin respuesta de Cosigein respecto al firmware silenciado en estabilidad/GPS/rotativo (reportado ayer 20-abr). Los tres dispositivos llevan 26 días sin subir estos tres tipos de dato. | **Certeza**: firmware o configuración remota común silenciada; no ha habido actuación en las últimas 24 h. | Renovar el aviso a Cosigein marcando la urgencia: hoy vence el mes sin datos de estabilidad y el cliente ya recibe el reporte organizacional con huecos visibles. | Pendiente (escalada) |
| 3 | 41.11 (DOBACK028) | Sigue sin ningún tipo de archivo desde el 18 de marzo (34 días). Sin respuesta del responsable de flota. | **Posibles:** dispositivo apagado, vehículo fuera de servicio, avería eléctrica. **Sin certeza** — ningún canal (ni CAN, ni los otros) funciona. | Renovar el aviso al responsable de flota. Si no hay respuesta hoy, escalar por segundo canal. | Pendiente (escalada) |
| 4 | 41.11 (DOBACK028) — dataset interno | El número de sesiones de 41.11 en la plataforma bajó de 719 (al cierre de ayer) a **568 hoy** — 151 sesiones menos en 12 horas. La fecha de la última sesión (16-mar) no cambió, es decir, no se borraron las más recientes, sino un bloque histórico. | **Posibles:** (a) un proceso automático de limpieza de sesiones "vacías" que no detectamos; (b) purga manual por otro operador; (c) cambio en el criterio de filtrado (p. ej. sesiones marcadas inválidas). **Sin certeza** — los logs del backend de hoy no mencionan operaciones de borrado. | Investigar en los logs del backend + cron del VPS qué proceso lo hizo. Mientras tanto, el reporte organizacional entregado al cliente (marzo 2026) usaba el dataset de ayer y queda consistente con esa foto; si hay que regenerarlo con el dataset nuevo, rehacerlo. | Pendiente |
| 5 | Reporte organizacional CMadrid Marzo 2026 | **Entregado hoy al cliente** tras recálculo de 90 días con la fórmula nueva de velocidad media. 55 páginas, 8 vehículos, primer PDF "verdadero" desde el fix. Limitación conocida: los últimos 5 días del mes aparecen con huecos por el firmware silenciado. | N/A — entregable cerrado. | Enviar al cliente junto con la nota explicativa de los huecos de datos a partir del 26 de marzo. | Resuelto |

## Acciones pendientes

1. **URGENTE — Verificar FTP del servidor.** Subir un archivo de prueba desde un cliente FTP externo con credenciales normales de dispositivo. Si el FTP rechaza, la causa del "0 archivos hoy" es del lado servidor y es fixable por nosotros. Si acepta, la causa está en el lado dispositivos y hay que escalar a flota/Cosigein.
2. Escalar a Cosigein la urgencia del firmware silenciado (llevamos 26 días sin datos de estabilidad de 3 dispositivos, hoy el mes cumple un periodo contractual).
3. Escalar al responsable de flota el estado del vehículo 41.11 (34 días sin datos).
4. Investigar el origen de la reducción de 151 sesiones en 41.11 (719 → 568) entre ayer y hoy.
5. Entregar al cliente el reporte organizacional de marzo con una nota explicativa de los huecos de datos desde el 26 de marzo.
