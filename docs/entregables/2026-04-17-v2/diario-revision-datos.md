# E1 — Revisión diaria de datos por vehículo

**Fecha:** 2026-04-17 | **Organización:** CMadrid | **Entorno:** Producción + Local
**Responsable:** Antonio Hermoso | **Plazo normativo:** antes de 13:00 h

---

## Estado por vehículo

| Vehículo | Subida | Tamaño | Estabilidad | Eventos | GPS | Rotativo | CAN | Estado |
|----------|:------:|:------:|:-----------:|:-------:|:---:|:--------:|:---:|:------:|
| 11.11 (DOBACK024) | OK (188 arch.) | OK | Revisar (en reingesta) | Revisar (5.246 tras regenerar, antes 436) | Revisar (en reingesta) | OK | OK (143 arch.) | **Revisar** |
| 41.11 (DOBACK027) | OK (187 arch.) | OK | Revisar (en reingesta) | Revisar (en reingesta) | Revisar (en reingesta) | OK | — | **Revisar** |
| 11.30 (DOBACK023) | OK (62 arch.) | OK | Revisar (en reingesta) | Revisar (en reingesta) | Revisar (velocidad media sesgada hasta el 24-mar) | OK | — | **Revisar** |
| 41.21 (DOBACK028) | OK (155 arch.) | OK | Revisar (14 sesiones cargadas, resto en reingesta) | Revisar | Revisar (en reingesta) | OK | OK (127 arch.) | **Revisar** |
| 41.30 | — | — | — | — | — | — | — | Sin actividad |
| 11.21 | — | — | — | — | — | — | — | Sin actividad |

> **Criterio de estado:** OK = verificado y sin desviación. Revisar = operación en curso o métrica pendiente de validación cruzada. Error = incidencia que impide cerrar la revisión.
> Todos los "Revisar" de hoy se deben a la reingesta controlada en curso, no a fallos del dispositivo.

---

## Incidencias del día

| # | Vehículo | Incidencia | Posible causa | Acción | Estado |
|---|----------|-----------|---------------|--------|--------|
| 1 | Todos | Velocidad media del informe divergía hasta 66× la velocidad real del GPS (caso 11.30, 24-mar: informe 32 km/h vs GPS 0,48 km/h) | El sistema reconstruía velocidad desde distancia/tiempo y pesaba igual un tramo de 10 s que uno de 20 min | Fórmula corregida + test automático añadido; pendiente recalcular 90 días históricos antes del próximo PDF | Resuelto (pendiente recálculo histórico) |
| 2 | Todos | 3 pantallas del panel mostraban números inventados (estadísticas de tiempo, velocidad, geocercas) | Lógica real nunca implementada; quedaron restos de demostración | Endpoints devuelven "no implementado" explícito; el panel ya no muestra datos falsos | Resuelto |
| 3 | Todos | Sesiones de formación (DobackElite) mezcladas en los KPIs operativos | Falta de filtro en 4 puntos de entrada de datos de flota | Filtro añadido; tests añadidos para que no se caiga en cambios futuros | Resuelto |
| 4 | Todos | Módulo "Reportes de Emergencia" servía datos inventados por debajo del aviso "deshabilitado" | Código zombi de una demo antigua | Servicio retirado del servidor (~1.000 líneas); frontend lo marca como "inactivo" | Resuelto |
| 5 | Todos | Servidor VPS se reiniciaba por falta de memoria | Contenedor con 512 MB frente a archivos de 60 MB + procesamiento Node | Memoria ampliada a 4 GB (temporal para reingesta); revert a 2 GB pendiente | Resuelto (temporal) |
| 6 | Todos | 129 archivos FTP no se podían leer | Permisos 600 al subirlos el dispositivo | `chmod o+r` ejecutado; pendiente aclarar con el proveedor | Resuelto |
| 7 | doback025 | 52 archivos huérfanos en carpeta legacy `datos_doback` | Pipeline sólo mira `datosDoback` | Archivos consolidados a la carpeta activa | Resuelto |
| 8 | Todos | Base de datos local y VPS divergentes (0 sesiones en común) | Cada entorno crecía con ingestas independientes | Reingesta simultánea desde cero en ambos | En curso |

## Acciones pendientes

1. Verificar fin de reingesta y contar sesiones por vehículo/día en ambos entornos.
2. Recalcular 90 días de velocidad media con la fórmula nueva antes del próximo PDF cliente.
3. Revertir memoria del servidor de 4 GB a 2 GB.
4. Enchufar la revisión diaria al cron (script ya creado) para automatizar este control.
