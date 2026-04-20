# E1 — Revisión diaria de datos por vehículo

**Fecha:** 2026-04-17 | **Organización:** CMadrid | **Entorno:** Producción
**Responsable:** Antonio Hermoso | **Plazo normativo:** antes de 13:00 h

---

## Estado por vehículo

| Vehículo | Subida | Tamaño | Estabilidad | Eventos | GPS | Rotativo | CAN | Estado |
|----------|:------:|:------:|:-----------:|:-------:|:---:|:--------:|:---:|:------:|
| 11.11 (DOBACK024) | OK (16 sesiones procesadas en la semana; última 15-abr) | OK | Revisar (reingesta en curso) | Revisar | Revisar | OK | OK | **Revisar** |
| 41.21 (DOBACK023) | OK (3 sesiones procesadas en la semana; última 15-abr) | OK | Revisar (reingesta en curso) | Revisar | Revisar | OK | — | **Revisar** |
| 11.30 (DOBACK027) | Error (0 sesiones procesadas en la semana; última 01-abr, 16 días sin nuevas) | Error | Error | Error | Error | OK | — | **Error** |
| 41.11 (DOBACK028) | Error (0 sesiones procesadas en la semana; última 16-mar, un mes sin datos) | Error | Error | Error | Error | — | — | **Error** |
| 41.30 (DOBACK022) | — | — | — | — | — | — | — | Sin actividad |
| 11.21 (DOBACK025) | — | — | — | — | — | — | — | Sin actividad |

> **Criterio de estado:** OK = verificado y sin desviación. Revisar = operación en curso o métrica pendiente de validación cruzada. Error = incidencia que impide cerrar la revisión.
> **Nota sobre mapeo identificador ↔ matrícula** (verificado contra base de datos): DOBACK022=41.30, DOBACK023=41.21, DOBACK024=11.11, DOBACK025=11.21, DOBACK027=11.30, DOBACK028=41.11. El "Revisar" de 11.11 y 41.21 refleja que la reingesta completa desde cero lanzada esta semana aún estaba en curso al cierre del día.

---

## Incidencias del día

| # | Vehículo | Incidencia | Posible causa | Acción | Estado |
|---|----------|-----------|---------------|--------|--------|
| 1 | 41.11 (DOBACK028) | Sin sesiones nuevas desde el 16 de marzo (un mes completo). El dispositivo tampoco subió archivos raw nuevos en la semana. | **Posibles:** dispositivo apagado, conexión FTP caída, vehículo fuera de servicio. **Sin certeza** — requiere contacto con responsable de flota. | Avisar al responsable de flota para verificar estado físico del dispositivo. | Pendiente |
| 2 | 11.30 (DOBACK027) | Sin sesiones procesadas desde el 1 de abril (16 días). | **Posibles:** pipeline no procesa archivos de este vehículo o dispositivo no sube archivos nuevos. Requiere distinguir ambos casos cruzando archivos raw y cola de ingesta. | Revisar logs de la cola de ingesta y verificar si llegan archivos raw para este vehículo. | Pendiente |
| 3 | Servidor VPS | El contenedor del backend se reiniciaba cada pocas horas por falta de memoria. | **Certeza:** contenedor con 512 MB frente a archivos de ingesta de hasta 60 MB; el sistema operativo mataba el proceso por falta de memoria. Segunda causa confirmada: el sistema de colas dejaba un candado sin liberar tras cada crash que bloqueaba el siguiente arranque. | Memoria ampliada temporalmente a 4 GB para absorber la reingesta masiva; script de arranque corrige el candado automáticamente; verificación post-despliegue añadida. | Resuelto (revertir a 2 GB tras reingesta) |
| 4 | Todos | 129 archivos recientes del FTP no se podían leer desde el backend. | **Certeza:** tenían permisos 600 (sólo dueño). El servicio backend no podía abrirlos. | `chmod o+r` ejecutado sobre los 129 archivos. Causa raíz (por qué el FTP sube así) pendiente de aclarar con el proveedor del dispositivo. | Resuelto (pendiente causa raíz) |
| 5 | doback025 (11.21) | 52 archivos huérfanos en carpeta legacy `datos_doback/` no se procesaban. | **Certeza:** el pipeline sólo mira la carpeta `datosDoback/`. | Archivos consolidados en `datosDoback/doback025/`. Incluidos en la reingesta masiva en curso. | Resuelto |
| 6 | Todos | Base de datos local y base de datos del servidor completamente divergentes (0 sesiones en común). | **Certeza:** cada entorno creció con ingestas independientes a lo largo del tiempo. Sin base común es difícil auditar discrepancias. | Reingesta completa desde cero lanzada simultáneamente en servidor y entorno local (1.782 archivos raw en cola). | En curso |
| 7 | Todos (velocidad media en informes) | Velocidad media reportada diverge de la velocidad real del GPS hasta 66 veces (caso extremo: 11.30 el 24-mar, informe 32 km/h vs GPS 0,48 km/h). Medido sobre 23 días representativos de los últimos 3 meses en producción; mediana 17,9 %, 8 de 23 días superan el 100 %. | **Descartada:** hipótesis inicial de que fuera una fórmula ponderada especial — el historial del código muestra que siempre fue promedio aritmético simple. **Certeza:** el sistema reconstruía la velocidad a partir de la distancia entre puntos GPS y todos los tramos pesaban igual (10 segundos valían lo mismo que 20 minutos), sesgando la media. | Fórmula corregida: ahora la media se pondera por duración del intervalo. Test automático añadido. Decisión registrada formalmente como estándar del producto. | Resuelto (pendiente recálculo 90 días históricos) |

## Acciones pendientes

1. Cerrar la reingesta en servidor y entorno local, verificar que ambos ven las mismas sesiones por vehículo/día.
2. Contactar al responsable de flota por el dispositivo 41.11 (DOBACK028) — un mes sin datos.
3. Investigar el estado del vehículo 11.30 (DOBACK027) — sin sesiones desde 01-abr.
4. Recalcular los 90 últimos días de velocidad media con la fórmula corregida antes del próximo PDF al cliente.
5. Revertir la memoria del servidor de 4 GB a 2 GB (valor normal) una vez cerrada la reingesta.
6. Aclarar con el proveedor del dispositivo los permisos FTP restrictivos.
