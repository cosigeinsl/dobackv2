# Entregables — Antonio Hermoso

Carpeta compartida del trabajador según la **Norma de Trabajo y Entregables**
del proyecto DobackSoft V3 (§3).

## Estructura

Una subcarpeta por fecha de entrega `YYYY-MM-DD`. Cada una contiene:

- **Canónicos según norma (§2):**
  - `diario-revision-datos.md` — E1, antes de 13:00 h (diario).
  - `informe-semanal-W<NN>.md` — E2, último día laboral antes de 14:00 h (semanal).
- **Anexos informativos** con prefijo `anexo-*.md` (no exigidos por la norma; trazabilidad).
- **`README.md` del paquete** con checklist §3 (Trello, carpeta compartida, organización).

## Generación

Todos los paquetes se generan con la skill `dobacksoft-entregables`
(`~/.claude/skills/dobacksoft-entregables/`), que asegura conformidad con:

- §2 contenido (7 columnas E1, 4 secciones E2).
- §3 gestión (ruta física + sincronización Trello automática).
- §6 verificabilidad (cada afirmación rastreable a commits, logs, queries o filesystem).

## Índice — entregables internos de norma

| Fecha | Tipo | Archivo | Estado Trello | Observaciones |
|-------|------|---------|--------------|---------------|
| 2026-04-17 | E1 + E2 W16 | [`2026-04-17/`](2026-04-17/) | ✅ registrado | Cierre de auditoría v15 (anexo) |
| 2026-04-20 | E1 | [`2026-04-20/`](2026-04-20/) | ✅ registrado | Hallazgo crítico: firmware silenciado en 3 dispositivos (estabilidad/GPS/rotativo desde 25-26 mar). Recálculo 90 d de velocidad media completado (195 KPIs, 0 errores). |
| 2026-04-21 | E1 | [`2026-04-21/`](2026-04-21/) | ✅ registrado | Empeoramiento: 0 archivos al FTP hoy (el CAN también ha parado). Sin respuesta de Cosigein ni flota. DOBACK028 perdió 151 sesiones en 12 h (719→568) — causa pendiente. |
| 2026-04-22 | E1 | [`2026-04-22/`](2026-04-22/) | ⏳ pendiente Trello | Recuperación parcial del CAN en 11.11 y 11.30 (2 archivos c/u). Informe a dirección sobre dispositivo 11.11 entregado con método de corroboración GPS adoptado. Reporte histórico cliente (7 meses) generado, pendiente autorización. |
| 2026-04-23 | E1 | [`2026-04-23/`](2026-04-23/) | ⏳ pendiente Trello | Forense de ayer: los 4 archivos CAN del 22-abr eran cabeceras vacías + archivos de nov/dic 2025 sincronizando tarde. Dispositivos se conectan al FTP pero el bus CAN del vehículo no entrega lecturas — se deriva a Cosigein para revisión in-situ. 0 archivos hoy. |

## Reportes al cliente CMadrid (PDFs)

Reportes organizacionales formales para entrega al cliente (no son entregables
de norma §2; aquí por trazabilidad).

| Periodo | Archivo | Generado |
|---------|---------|----------|
| Marzo 2026 | [`cliente/2026-03/CMadrid-Marzo-2026.pdf`](cliente/2026-03/CMadrid-Marzo-2026.pdf) | 2026-04-21 (primer reporte tras fix velocidad media) |
| Sep 2025 – Abr 2026 (histórico completo, corroboración GPS) | [`cliente/2026-04-historico/CMadrid-Historico-Sep2025-Abr2026.pdf`](cliente/2026-04-historico/CMadrid-Historico-Sep2025-Abr2026.pdf) | 2026-04-22 — **aprobado 2026-04-23** con transparencia total. Adjuntar [`carta-cliente.pdf`](cliente/2026-04-historico/carta-cliente.pdf). |

## Tarjetas Trello canónicas

- **Entregables Diarios (E1) - Antonio Hermoso** — lista "En curso" del board principal. Cada entrega E1 se registra como comentario fechado.
- **Entregables Semanales (E2) - Antonio Hermoso** — lista "En curso" del board principal. Cada entrega E2 se registra como comentario fechado con la semana ISO.

## Carpeta compartida externa

**Confirmado con dirección (2026-04-20):** no existe carpeta externa tipo
Drive/Dropbox asignada al trabajador. El repositorio es la fuente de verdad
única. Los checklists §3 de los paquetes marcan ese ítem como `N/A` con
esta nota.

## Calendario operativo

| Día | Entrega obligatoria | Plazo |
|-----|---------------------|-------|
| Lunes–Jueves | E1 diario | 13:00 h |
| Viernes (o último día laboral) | E1 diario + **E2 semanal** | 14:00 h |

Festivos o vacaciones: el E2 semanal se mueve al último día laboral efectivo de la semana.
