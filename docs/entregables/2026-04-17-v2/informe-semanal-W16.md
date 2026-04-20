# E2 — Informe semanal de actividad y estado · Semana 16

**Periodo:** 15-17 abril 2026 | **Responsable:** Antonio Hermoso
**Plazo normativo:** último día laboral antes de 14:00 h | **Formato:** 1 página

---

## Trabajo realizado

- **Servidor VPS recuperado.** Reinicios cada pocas horas por falta de memoria (contenedor 512 MB para archivos de 60 MB). Ampliada a 4 GB temporal; script de arranque corrige candado de cola Redis huérfano; despliegue verifica health-check antes de declararse exitoso.
- **Web dobackhums.com** puesta en producción con SSL (Flask + gunicorn + nginx, systemd). Formación interactiva, manuales y asistente IA.
- **PDF cliente CMadrid corregido.** Retirados falsos positivos por "límite 0 km/h"; tipos de evento humanizados; compound types soportados. 3 commits desplegados en producción.
- **Calidad de datos.** Detectada y corregida divergencia en velocidad media (mediana 17,9 %, pico 66× en 11.30 el 24-mar). Fórmula nueva ponderada por duración del intervalo, decisión formal documentada, test automático. Pendiente recálculo de 90 días históricos.
- **Limpieza de código zombi.** Retiradas ~2.720 líneas: `emergencyReports` (1.015 líneas de Math.random tras 501 frágil) y `riskZoneAnalysisService` (692 líneas nunca conectadas). Frontend ya no puede mostrar esos datos falsos por accidente.
- **Panel admin.** Diálogos crear/editar usuario y vehículo arreglados; ruta `/admin` protegida por rol; página de pruebas HUMS con 11 secciones creada.
- **Infraestructura de archivos.** 129 archivos FTP con permisos corregidos; 52 huérfanos de carpeta legacy consolidados; reingesta total 1.782 archivos en curso.
- **Auditorías técnicas.** v14 al 98 % gobernado (48/70 + 22 aceptados). v15 al ~80 % (45/~57 cerrados, 8 de esta semana).
- **Gate de seguridad CI** activo: cualquier cambio futuro que introduzca violaciones de aislamiento entre clientes bloquea el despliegue automáticamente.
- **Trello:** 8 tarjetas actualizadas con estado real; 2 tarjetas nuevas; 1 a Hecho; 1 borrada.

## Incidencias

| Incidencia | Sev | Estado |
|-----------|:---:|:------:|
| Reinicios VPS por falta de memoria | HIGH | Resuelto (temporal) |
| 129 archivos FTP ilegibles por permisos | HIGH | Resuelto (pendiente causa raíz proveedor) |
| 52 archivos huérfanos en carpeta legacy | MEDIUM | Resuelto |
| BDs local/VPS divergentes (0 sesiones en común) | HIGH | En cierre (reingesta) |
| Velocidad media divergente hasta 66× en un caso | HIGH | Resuelto (pendiente recálculo 90 d) |
| PDF con falsos positivos de velocidad | CRITICAL | Resuelto (desplegado) |
| Diálogos admin sin handler | MEDIUM | Resuelto |
| Módulos "Emergency Reports" y "Risk Analysis" sirviendo datos inventados | HIGH | Resuelto (código retirado) |
| Sesiones de formación contaminando KPIs de flota | MEDIUM | Resuelto |
| Análisis inicial "pérdida 84 % datos 41.21" | — | **Retractado** (error de mapeo identifier) |

**Totales:** 9 resueltos · 1 en cierre · 1 retractado.

## Plan de trabajo (semana 17)

1. Cerrar reingesta VPS + Local y verificación cruzada sesiones por vehículo/día.
2. **Recalcular 90 días de velocidad media** con la fórmula nueva antes del próximo PDF cliente.
3. Revertir memoria VPS a 2 GB (valor de régimen normal).
4. Enchufar script de revisión diaria al cron con alerta si drift > 5 %.
5. Reunión Training: definir prioridades (Weetfleet, certificados, live tracking).
6. Decidir si el repositorio DobackSoft se transfiere a la organización Cosigein.
7. Aclarar con el proveedor del dispositivo los permisos FTP restrictivos.
