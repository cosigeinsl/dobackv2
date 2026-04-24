# Informe histórico consolidado — CMadrid

**Organización:** CMadrid · **Responsable:** Antonio Hermoso
**Periodo cubierto:** 29 septiembre 2025 – 23 abril 2026 (≈ 7 meses)
**Generado:** 2026-04-23

Este informe recoge el estado histórico global de la flota CMadrid en el
sistema. No es un entregable de norma (la norma contempla E1 diario y E2
semanal); se genera a petición para tener una foto completa del proyecto.

## Resumen de un vistazo

| Indicador | Valor |
|-----------|------:|
| Vehículos dados de alta | 8 (5 con datos, 3 sin actividad en el periodo) |
| Sesiones registradas | 1.930 |
| Incidencias de estabilidad detectadas | 10.044 |
| Incidencias confirmadas por GPS | 3.902 (39 %) |
| Cálculos de KPI almacenados | 890 (1 por vehículo y día con datos) |
| Rango temporal efectivo | 29-sep-2025 → 23-abr-2026 |

## Evolución mensual de sesiones

Medida del volumen de actividad capturada mes a mes. Una sesión = un periodo
continuo de conducción con el dispositivo encendido.

| Mes | Sesiones | Observación |
|-----|---------:|-------------|
| Septiembre 2025 | 14 | Arranque del proyecto (últimos días del mes) |
| Octubre 2025 | 353 | Primer mes completo · ritmo normal de flota |
| Noviembre 2025 | 319 | Ritmo sostenido |
| Diciembre 2025 | 331 | Ritmo sostenido |
| Enero 2026 | 275 | Ligero descenso (festividades, clima) |
| Febrero 2026 | 279 | Estable |
| Marzo 2026 | 241 | Descenso — empiezan los silenciamientos de dispositivos |
| Abril 2026 (parcial) | 118 | Mes en curso · impacto claro por fallos de dispositivos |

**Lectura:** el ritmo habitual de la flota está entre 275 y 350 sesiones/mes. La
caída se inicia a finales de marzo, cuando tres de los cuatro dispositivos en
campo dejan de subir datos de estabilidad/GPS/rotativo (entre el 25 y el 26 de
marzo) y el cuarto está totalmente caído desde el 18 de marzo.

## Estado por vehículo (acumulado histórico)

| Vehículo | Sesiones | Eventos | Confirmadas GPS | % conf. | Último dato útil | Estado actual |
|----------|---------:|--------:|----------------:|--------:|:----------------|:--------------|
| 11.11 (DOBACK024) | 884 | 8.360 | 3.266 | 39,1 % | Sesiones nuevas 22-abr (CAN) · ficheros estabilidad 26-mar | Parcial — reemplazo aprobado |
| 41.11 (DOBACK028) | 570 | 473 | 227 | 48,0 % | 18-mar | Totalmente caído (36 días) |
| 11.30 (DOBACK027) | 389 | 1.076 | 343 | 31,9 % | 26-mar (estabilidad) · hoy 23-abr cabecera CAN vacía | Silenciado en canales reales |
| 41.21 (DOBACK023) | 80 | 115 | 58 | 50,4 % | 26-mar (estabilidad) · hoy 23-abr CAN recuperado | Silenciado en canales reales |
| DOBACK000 (interno) | 3 | 20 | 8 | 40,0 % | 22-abr | Dispositivo interno de pruebas |
| DOBACK022, 025, 026 | 0 | 0 | 0 | — | — | Sin actividad en el periodo |

**Lectura de los porcentajes de confirmación GPS:** cuando una incidencia de
estabilidad se detecta, el sistema cruza su timestamp con el GPS del vehículo
en una ventana de ±2 segundos. Si el GPS también muestra un cambio compatible
(frenada, giro, aceleración), la incidencia queda "confirmada". Los 4
vehículos quedan en la franja 31,9 %-50,4 %, que es consistente entre sí. Este
porcentaje se estableció como estándar el 23-abr (ADR-0018 aceptado por
dirección).

## Distribución de KPIs por vehículo

Un KPI es un cálculo diario agregado (velocidad media, velocidad máxima,
conducción eficiente, etc.) que se almacena para ese día y ese vehículo.

| Vehículo | KPIs | Primer día | Último día |
|----------|-----:|:-----------|:-----------|
| 11.11 (DOBACK024) | 296 | 29-sep-2025 | 23-abr-2026 |
| 11.30 (DOBACK027) | 258 | 29-sep-2025 | 1-abr-2026 |
| 41.11 (DOBACK028) | 258 | 30-sep-2025 | 16-mar-2026 |
| 41.21 (DOBACK023) | 76 | 30-sep-2025 | 21-abr-2026 |
| DOBACK000 (interno) | 2 | 16-abr | 21-abr |

**Lectura:** el 11.30 deja de tener KPI nuevos el 1 de abril y el 41.11 desde
mediados de marzo. El 11.11 es el único que mantiene KPIs hasta hoy (gracias a
las sesiones que siguen generándose por el CAN del dispositivo).

## Incidencias históricas relevantes

1. **Abril 2026: silenciamiento masivo (impacto al reporte al cliente).** Tres
   dispositivos dejan de subir datos de estabilidad/GPS/rotativo entre el 25 y
   el 26 de marzo; un cuarto lleva caído desde el 18 de marzo. Síntoma en el
   frontend: el 11.11 aparecía con muchas más incidencias que el resto de la
   flota (ratio anómalo detectado por el cliente).
2. **Solución adoptada el 22 de abril.** Metodología de confirmación GPS. Tras
   probar 6 aproximaciones técnicas distintas, se adopta la del cruce GPS
   (método 6). Los 4 vehículos quedan en el mismo rango (31,9 %-50,4 %) y los
   casos graves al 78 % de confirmación (homogéneo entre vehículos).
3. **23 de abril: dirección aprueba las 4 decisiones.** Reemplazo dispositivo
   11.11 + regeneración de reporte cliente con la metodología nueva + fijar
   método como estándar permanente + comunicación al cliente con transparencia.
4. **23 de abril: origen del fallo del CAN identificado.** El bus CAN del
   vehículo no entrega lecturas cuando el dispositivo inicia sesión — es un
   problema físico, no del servidor ni del sistema. Documentado para Cosigein.
5. **20 de abril: recálculo completo de velocidad media (90 días).** Se
   regeneran 195 KPIs con la fórmula nueva tras una corrección previa; el
   reporte del cliente de marzo se emitió después de este paso.
6. **Hallazgos de calidad del código cerrados en el periodo.** Cierre de la
   separación entre organizaciones (62 incumplimientos → 0), corrección del
   panel "Resumen Diario" (mostraba subidas fallidas falsas), saneamiento de
   261 registros antiguos confusos, recuperación de 7 sesiones perdidas.

## Infraestructura (estado sostenido)

- Servidor en producción: 2 GB asignados · uso típico 170-190 MB (9 %) · cero
  reinicios inesperados sostenidos las últimas 2 semanas.
- Base de datos y servicio auxiliar de cola saludables durante todo el periodo.
- Ingesta automática operativa. El pipeline detecta archivos subidos por FTP y
  los procesa en minutos. Desde el 23-abr queda activado el saneamiento
  automático de registros ambiguos (no más jobs "zombie silenciosos").

## Acciones externas pendientes al cierre de este informe

1. Cosigein — solicitud de reemplazo del dispositivo 11.11 y revisión in-situ
   del cableado CAN de los 4 vehículos (redactada, pendiente envío formal).
2. Cliente — envío del PDF del histórico completo con carta de acompañamiento
   (pendiente firma de dirección).
3. 41.11 — 36 días totalmente caído, incluido en la solicitud a Cosigein.
4. 41.21 — vigilar si el CAN se mantiene estable o vuelve a parar (recuperado
   hoy tras 2 días sin subir).

## Archivos relacionados

- Entregables diarios (E1) y semanales (E2) internos: `docs/entregables/antonio-hermoso/`.
- Reporte organizacional para el cliente (PDF, método confirmación GPS):
  `docs/entregables/antonio-hermoso/cliente/2026-04-historico/CMadrid-Historico-Sep2025-Abr2026.pdf`.
- Reporte marzo 2026 (primer PDF tras la corrección de velocidad media):
  `docs/entregables/antonio-hermoso/cliente/2026-03/CMadrid-Marzo-2026.pdf`.
