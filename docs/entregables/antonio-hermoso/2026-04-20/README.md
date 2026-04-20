# Entregables — Antonio Hermoso · 2026-04-20

Paquete generado con la skill `dobacksoft-entregables` siguiendo la
**Norma de Trabajo y Entregables** del proyecto DobackSoft V3.

## Entregables canónicos según norma

| Archivo | Corresponde a | Plazo norma |
|---------|---------------|-------------|
| `diario-revision-datos.md` | **E1** — Revisión diaria de datos por vehículo | Antes de 13:00 h |

## Gestión según norma (§3)

- [x] Organizado y accesible — ruta del trabajador creada en el repo.
- [ ] Registrado y actualizado en Trello — pendiente sincronizar tarjeta **Entregables Diarios**.
- [ ] Subido a carpeta compartida externa (si existe además del repo) — pendiente confirmar con dirección si hay Drive/Dropbox además de Git.

## Evidencia recopilada hoy (para trazabilidad §6)

- `git log --since="2026-04-20"` — 2 commits hoy (reestructura entregables + fix test).
- `ssh dobacksoft-vps` — servidor sano, 4 días uptime, 2 GB usados de 15 GB, todos los contenedores healthy.
- Query `Vehicle + Session` en BD producción — mapeo identifier ↔ matrícula y sesiones por vehículo verificadas hoy.
- `find /home/doback/datos_doback` — conteo de archivos raw y fecha del último por vehículo.
- Query `AdvancedVehicleKPI` — último recálculo 2026-04-18 10:01.
