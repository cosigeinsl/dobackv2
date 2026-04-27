# E2 — Informe semanal de actividad y estado · Semana 16

**Periodo:** 13-17 abril 2026 | **Responsable:** Antonio Hermoso
**Plazo normativo:** último día laboral antes de 14:00 h | **Formato:** 1 página

---

## Trabajo realizado

- **Servidor VPS recuperado.** Reinicios por falta de memoria (512 MB frente a archivos de 60 MB) y candado de cola sin liberar. Memoria ampliada a 4 GB temporal, arranque limpia el candado, despliegue verifica *health-check* antes de cerrarse como exitoso.
- **Web dobackhums.com publicada** con SSL: formación interactiva, manuales y asistente IA.
- **PDF cliente CMadrid corregido:** retirados falsos positivos de velocidad (límite 0 km/h) y humanizados los tipos de evento. Tres correcciones en producción.
- **Velocidad media — fallo grave corregido.** Divergencia vs GPS hasta 66× (caso 11.30 el 24-mar). Medido sobre 23 días en producción: mediana 17,9 %, pico 6.723 %. Causa: reconstrucción GPS sin ponderar por duración del intervalo. Fórmula corregida, test automático, decisión registrada como estándar.
- **Código zombi retirado:** ~2.720 líneas (módulos "Reportes de Emergencia" y "Análisis de Zonas de Riesgo") que servían datos ficticios bajo un aviso inconsistente de "deshabilitado".
- **Panel admin operativo:** diálogos crear/editar usuario y vehículo, `/admin` protegida por rol, página de pruebas HUMS con 11 secciones.
- **Auditorías:** v14 al 98 % gobernado; v15 al ~80 %, con gate automático de aislamiento entre clientes activado en la publicación.
- **Infraestructura:** 129 archivos FTP con permisos corregidos, 52 huérfanos consolidados; reingesta de 1.782 archivos en curso.
- **Gestión:** 8 tarjetas Trello actualizadas, 2 nuevas, 1 a Hecho. Módulo Training auditado (43 endpoints).

## Incidencias

| Incidencia | Sev | Estado |
|-----------|:---:|:------:|
| Servidor VPS reinicios por falta de memoria + candado de cola | HIGH | Resuelto (temporal) |
| BD local y servidor divergentes (0 sesiones en común) | HIGH | En curso (reingesta) |
| PDF cliente con falsos positivos de velocidad | CRITICAL | Resuelto |
| Velocidad media divergente vs GPS hasta 66× | HIGH | Resuelto (pendiente recálculo 90 d) |
| Módulos Emergencia y Zonas de Riesgo con datos inventados | HIGH | Resuelto (retirados) |
| 129 archivos FTP con permisos ilegibles | HIGH | Resuelto (pendiente proveedor) |
| 52 archivos huérfanos fuera del pipeline | MEDIUM | Resuelto |
| Sesiones de formación contaminando KPIs de flota | MEDIUM | Resuelto |
| Diálogos admin sin handler | MEDIUM | Resuelto |
| "Pérdida 84 % datos 41.21" por mapeo identificador | — | Retractado |

**Totales:** 8 resueltos · 1 en curso · 1 retractado · 0 pendientes.

## Plan de trabajo (semana 17)

1. Cerrar reingesta + verificación cruzada sesiones por vehículo/día entre servidor y local.
2. **Recalcular 90 días de velocidad media** con la fórmula corregida antes del próximo PDF cliente.
3. Contactar responsable de flota por 41.11 (un mes sin datos) y 11.30 (sin sesiones desde 01-abr).
4. Revertir memoria VPS a 2 GB tras cierre de reingesta.
5. Enchufar script de revisión diaria al cron con alerta si desfase > 5 %.
6. Aclarar con proveedor del dispositivo los permisos FTP restrictivos.
7. Reunión Training para priorizar pendientes (Weetfleet, certificados, seguimiento en vivo).
