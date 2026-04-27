# Entregables — Antonio Hermoso · 2026-04-21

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

- `ssh dobacksoft-vps` — backend healthy, 2 GB de memoria (override persistente), uptime 11 min tras deploy de hoy 22:35 UTC.
- Query `Vehicle + Session` en BD producción — conteos por vehículo y última sesión.
- `find /home/doback/datos_doback/<veh>/{estabilidad,gps,rotativo,can}` — último archivo subido por tipo por dispositivo.
- Verificación explícita: **0 archivos de ningún tipo subidos hoy 2026-04-21** por ninguno de los 4 dispositivos.

## Cambios verificables respecto al día de ayer

- DOBACK024 (11.11): +23 sesiones (848 → 871).
- DOBACK023 (41.21): +3 sesiones (74 → 77).
- DOBACK027 (11.30): -2 sesiones (391 → 389).
- DOBACK028 (41.11): **-151 sesiones** (719 → 568) — causa pendiente de investigación.
- **0 archivos CAN subidos hoy por ningún dispositivo** (ayer CAN seguía subiéndose).
