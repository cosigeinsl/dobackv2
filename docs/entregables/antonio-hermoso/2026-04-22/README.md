# Entregables — Antonio Hermoso · 2026-04-22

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

- `ssh dobacksoft-vps` — backend healthy, 2 GB de memoria (override persistente), uptime 2 h 18 min tras arranque 10:10 UTC.
- Query `Vehicle + Session` en BD producción — conteos por vehículo y última sesión.
- `find /home/doback/datos_doback/<veh>/{estabilidad,gps,rotativo,can}` — último archivo subido por tipo por dispositivo.
- Verificación explícita de archivos subidos entre 2026-04-22 00:00 y 12:30: **2 CAN (11.11), 2 CAN (11.30), 0 todo lo demás**.

## Cambios verificables respecto al día de ayer (21-abr)

- **CAN reactivado** en 11.11 y 11.30 (ayer 0 archivos, hoy 2 c/u) — rompe la hipótesis de "parón total del FTP".
- **41.21 sin archivos hoy** tras subir CAN ayer — vigilar intermitencia.
- **41.11** sigue sin cambios (caído completo desde 18-mar).
- +6 sesiones nuevas en total (todas de 11.11 y 41.21, derivadas del CAN que siguió entrando).

## Otros entregables del día (trazabilidad, no son de norma §2)

- [`../direccion/2026-04-22-informe-11.11.md`](../direccion/2026-04-22-informe-11.11.md) — informe a dirección sobre el dispositivo del 11.11 con 4 decisiones requeridas. Método de corroboración GPS adoptado.
- [`../cliente/2026-04-historico/CMadrid-Historico-Sep2025-Abr2026.pdf`](../cliente/2026-04-historico/CMadrid-Historico-Sep2025-Abr2026.pdf) — reporte organizacional histórico para el cliente (7 meses) con la metodología nueva aplicada. **Pendiente de autorización de dirección** antes de entregar al cliente.
