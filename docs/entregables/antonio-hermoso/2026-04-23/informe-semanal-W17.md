# E2 — Informe semanal de actividad y estado · Semana 17

**Periodo:** 20-23 abril 2026 (corte adelantado por petición) | **Responsable:** Antonio Hermoso
**Plazo normativo:** último día laboral antes de 14:00 h | **Formato:** 1 página

## Trabajo realizado

- **Diagnóstico del dispositivo 11.11 cerrado.** El 11.11 acumulaba muchas más
  incidencias (4.340) que el resto (83-1.076). Se probaron 6 métodos para
  recuperar su histórico; el sexto funciona: cruzar las señales del dispositivo
  con el GPS en una ventana de ±2 segundos y dejar sólo las coincidentes. Los 4
  vehículos quedan en el mismo rango (31,9 %-50,4 %); el 11.11 al 39,7 %. Los
  casos graves del 11.11 se confirman al 78 %, igual que el resto.
- **Decisiones de dirección aprobadas (4 de 4).** Reemplazo del dispositivo
  11.11, regeneración del reporte al cliente con la metodología nueva, fijarla
  como estándar permanente, y comunicar al cliente con transparencia total.
  Borradores de carta y solicitud a Cosigein preparados.
- **Origen del fallo en CAN identificado.** Los archivos CAN que llegaban
  tenían cabecera vacía y sincronizaban material antiguo; el bus del vehículo
  no entrega lecturas cuando el dispositivo inicia sesión. Documentado para
  Cosigein: es un problema físico del vehículo, no del servidor.
- **Reporte al cliente listo.** PDF del histórico completo de CMadrid aplicando
  la metodología nueva. Pendiente de firma de dirección y envío.
- **Panel de ingesta saneado.** El panel de "Resumen Diario" mostraba subidas
  fallidas falsas; corregido el origen de datos. Saneados 261 registros
  antiguos confusos y recuperadas 7 sesiones de un dispositivo.
- **Herramienta de validación forense.** Nueva pantalla en administración:
  sube un archivo manualmente y lo contrasta contra la base de datos con línea
  temporal de 24 h, diferencias por severidad y enlace al archivo crudo.
- **Modelo de incidencias unificado.** El catálogo se consolidó en 4 tipos
  operativos con nombres en español; los textos de los informes quedan alineados.
- **Auditoría interna.** Avance en cobertura de pruebas y cierre del grupo de
  incumplimientos de separación por organización (62 → 0).

## Incidencias

| Incidencia | Sev | Estado |
|-----------|:---:|:------:|
| Dispositivo 41.11 totalmente caído (36 días) | CRITICAL | Pendiente Cosigein |
| Dispositivo 11.11 caído en estabilidad/GPS/rotativo (29 días) | HIGH | En curso (reemplazo aprobado) |
| Dispositivo 11.30 caído en estabilidad/GPS/rotativo (29 días) | HIGH | Pendiente Cosigein |
| Dispositivo 41.21 caído en estabilidad/GPS/rotativo (29 días) | HIGH | Pendiente Cosigein |
| Archivos CAN con cabecera vacía (11.30, 41.21) | MEDIUM | En curso (escalado a Cosigein) |
| Panel "Resumen Diario" mostraba fallos falsos | MEDIUM | Resuelto |
| Registros antiguos confusos en la base de datos (261) | LOW | Resuelto |

**Totales:** 2 resueltos · 3 en curso · 2 pendientes externos.

## Plan de trabajo (semana 18)

1. Enviar a Cosigein solicitud de reemplazo del 11.11 y revisión in-situ de los
   cableados CAN de los 4 vehículos.
2. Enviar al cliente el PDF del histórico con la carta firmada.
3. Activar el proceso automático diario de confirmación GPS de incidencias.
4. Completar la siguiente tanda de auditoría interna (cobertura y 2 hallazgos
   pendientes de scope).
5. Vigilar si el 41.21 mantiene el CAN continuo o vuelve a parar.
