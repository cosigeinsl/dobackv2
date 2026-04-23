# Entregables — Antonio Hermoso · 2026-04-23

Paquete conforme a la **Norma de Trabajo y Entregables** del proyecto DobackSoft V3.

## Entregables canónicos según norma

| Archivo | Corresponde a | Plazo norma |
|---------|---------------|-------------|
| `diario-revision-datos.md` | **E1** — Revisión diaria de datos por vehículo | Antes de 13:00 h |

## Gestión según norma (§3)

- [x] Organizado y accesible — ruta del trabajador.
- [ ] Registrado y actualizado en Trello — pendiente sincronizar tarjeta **Entregables Diarios**.
- [N/A] Carpeta compartida externa — confirmado con dirección: no existe Drive/Dropbox; el repositorio es la fuente de verdad única.

## Evidencia recopilada hoy

- `ssh dobacksoft-vps` — backend healthy, 2 GB de memoria, uptime 16 h 48 min.
- Query `Vehicle + Session` en BD producción — conteos idénticos a ayer.
- `find /home/doback/datos_doback/<veh>/{estabilidad,gps,rotativo,can}` — último archivo por tipo.
- **Inspección forense de los 4 archivos CAN subidos ayer**: cabeceras con "Esperando datos..." + archivos retenidos de nov/dic 2025. Los dispositivos se conectan al FTP pero el bus CAN del vehículo no está entregando lecturas.
- Verificación: **0 archivos subidos entre 2026-04-23 00:00 y 08:50** por ningún dispositivo.

## Cambios verificables respecto al día de ayer (22-abr)

- **Reinterpretación de la "recuperación parcial" de ayer**: los 4 archivos CAN
  de ayer resultan ser cabeceras vacías + archivos históricos sincronizando
  tarde. No hubo captura real de datos. La mejora aparente era síncrona, no
  funcional.
- Hoy 0 archivos subidos por los 4 vehículos (vs 4 archivos CAN ayer).
- Sesiones acumuladas idénticas a ayer — ningún vehículo incrementó.
- Diagnóstico actualizado: los dispositivos 11.11 y 11.30 están **operativos
  contra el FTP**, pero el **bus CAN de sus vehículos no emite**. Se transmite
  la observación a Cosigein para revisión in-situ.

## Otros entregables referenciados (no son de norma §2)

- [`../direccion/2026-04-22-informe-11.11.md`](../direccion/2026-04-22-informe-11.11.md) — informe de ayer a dirección sobre el dispositivo del 11.11. Pendiente de respuesta.
- [`../cliente/2026-04-historico/CMadrid-Historico-Sep2025-Abr2026.pdf`](../cliente/2026-04-historico/CMadrid-Historico-Sep2025-Abr2026.pdf) — reporte histórico cliente (7 meses) con corroboración GPS. Pendiente autorización de dirección.
- [`../../../../fundamentos/adr/0018-corroboracion-gps-eventos-estabilidad.md`](../../../../fundamentos/adr/0018-corroboracion-gps-eventos-estabilidad.md) — ADR-0018 propuesto para formalizar el método.
