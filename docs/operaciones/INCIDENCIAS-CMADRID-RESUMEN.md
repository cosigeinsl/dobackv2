# Incidencias CMadrid — Resumen Esquemático

**Cliente:** Bomberos Comunidad de Madrid  
**Org ID:** `9d91c088-5941-40d7-8ff0-7bcd104fd563`  
**Flota:** 8 vehículos (DOBACK022 – DOBACK028 + DOBACK000 demo)  
**Fecha del documento:** 2026-04-27  
**Fuentes consolidadas:**
- `docs/operaciones/DIAGNOSTICO-FTP-CMADRID-2026-04-10.md` (conectividad FTP)
- `docs/CALIDAD/AUDIT-2026-04-11-CMAD RID-ECOSYSTEM.md` (ecosistema/pipeline)
- `docs/ANALISIS-FORENSE-CALIDAD-DATOS.md` (calidad de los datos subidos — tema viernes)

---

## Mapa de incidencias en una página

| Capa | Síntoma visible | Severidad | Estado | Dónde mirar |
|------|-----------------|-----------|--------|-------------|
| **A. Hardware / SIM** | 4/8 vehículos sin transmitir | 🔴 Alta | Pendiente revisión física | Vehículos doback022, 023, 026, 028 |
| **B. Conectividad FTP** | PASV roto post-migración | 🟢 Resuelto 9-abr | Cerrado | `/etc/vsftpd.conf` VPS |
| **C. Firmware** | Naming inconsistente, recursión, fechas 2084, doble carpeta | 🟡 Media | Mitigado con crons | `clean_ftp_recursion.sh`, `monitor_vehiculos.sh` |
| **D. Pipeline ingesta** | FileWatcher inactivo, cola BullMQ vacía | 🔴 Alta | Pendiente | `backend/src/routes/automaticUpload.ts`, workers |
| **E. Parsers / calidad de datos** | accmag 100× error, sat>32, roll/pitch fuera de rango, SI>10 | 🔴 Crítica | **Tema reunión viernes** — pendiente | `backend/src/services/parsers/Robust*.ts` |
| **F. Datos en BD** | 19,8 M registros con escala incorrecta | 🔴 Crítica | Requiere reproceso + UPDATE SQL | `StabilityMeasurement`, `GpsMeasurement` |

---

## A. Estado físico de la flota (10-abr-2026)

| Vehículo | Identifier | Sesiones BD | Última transmisión RealTime | Estado | Acción |
|----------|------------|-------------|-----------------------------|--------|--------|
| DOBACK024 | 11.11 | 521 | 10-abr 10:52 | ✅ Transmitiendo | — |
| DOBACK027 | 11.30 | 193 | 10-abr 09:55 | ✅ Transmitiendo (con huecos GPS/ROT 09-abr) | Verificar batch del día siguiente |
| DOBACK023 | 41.21 | 33 | 26-mar 08:15 | ❌ 15+ días sin transmitir | **Revisión física** (SIM / arranque) |
| DOBACK028 | 41.11 | 438* | 18-mar 13:12 | ❌ 23+ días sin transmitir | **Reiniciar dispositivo** (firmware en backoff PASV) |
| DOBACK022 | 41.30 | 0 | 24-nov-2025 | ❌ En taller (138 días) | Revisar al salir del taller |
| DOBACK026 | — | 0 | 24-nov-2025 | ❌ En taller (138 días) | Revisar al salir del taller |
| DOBACK025 | 11.21 | 0 | — | ❌ Sin datos (ID duplicado de 028) | Bug naming firmware |
| DOBACK000 | demo | 1 | — | ⚠️ Demo | — |

*La cifra de sesiones de DOBACK028 (438 sesiones forenses) corresponde al período histórico; desde 18-mar no hay nuevas.

**Conclusión:** 6/8 vehículos productivos están offline o sin datos. Solo doback024 y doback027 alimentan el sistema.

---

## B. Conectividad FTP — RESUELTO (9-abr)

**Causa raíz:** migración FileZilla → vsftpd el ~24-mar dejó `listen_ipv6=YES`, y PASV devolvía `0,0,0,0`.

| Fix aplicado | Cuándo | Verificación |
|--------------|--------|--------------|
| `listen=YES` + `listen_ipv6=NO` + `pasv_address=31.97.54.148` | 9-abr 21:00 | Doback024/027 vuelven a subir el 10-abr |
| Backup 6.3 GB | 10-abr | `/home/doback/ftp_backup/datos_doback_backup_20260410/` |
| Cron limpieza recursión 15min | 10-abr | `/home/doback/clean_ftp_recursion.sh` |
| Cron monitor vehículos 5min | 10-abr | `/home/doback/monitor_vehiculos.sh` + `/var/log/monitor_vehiculos.log` |
| Cron sync `ftp_incoming/` 5min | 10-abr | `/home/doback/sync_ftp.sh` |

Servidor sano: vsftpd OK, firewall abierto (21 + 50000-50100), TLS disponible (no forzado por compatibilidad firmware viejo), 80 GB libres, fail2ban sin bloqueos FTP.

---

## C. Bugs de firmware detectados — VIVOS

| # | Bug | Vehículo afectado | Evidencia | Riesgo |
|---|-----|-------------------|-----------|--------|
| C1 | Naming `025` ↔ `028` | doback028 | Archivos `CAN_DOBACK025_*` en carpeta de doback028 | Datos asignados a vehículo equivocado |
| C2 | Archivos cruzados | doback026 | `GPS_DOBACK027_20251026.txt` dentro de `doback026/GPS/` | Datos de otro vehículo |
| C3 | Fecha 2084 (RTC corrupto) | doback027 | `ROTATIVO_DOBACK027_20840821_*.txt` | Time travel en BD |
| C4 | Naming `realTime` / `REALTIME` / `RealTime` | doback022, doback026 | 3 variantes en mismo árbol | Parser frágil |
| C5 | `CWD /datos_doback` absoluto | Toda la flota | Recursión 456 niveles, 7.9 GB basura (ya limpiada) | Llenado de disco |
| C6 | Doble carpeta simultánea | Toda la flota | Sube a `datosDoback/CMadrid/` **y** a `datos_doback/` | Datos duplicados |

**Mitigación actual:** crons en VPS limpian/sincronizan. **Fix definitivo:** flashear firmware nuevo (pendiente de planificar).

---

## D. Pipeline de ingesta — PENDIENTE

Auditoría 11-abr — pipeline parcialmente parado:

| Componente | Estado | Problema |
|------------|--------|----------|
| Valhalla (8002) | ✅ Activo | — |
| Redis (6379) | ✅ Activo | Cola BullMQ vacía, no hay jobs PENDING |
| Postgres + PostGIS | ✅ Estable | 101 tablas, integridad OK |
| FileWatcher | ❌ No corre | No hay container/systemd activo → no detecta archivos nuevos |
| BullMQ workers | ⚠️ Inactivos | Sin jobs por falta de FileWatcher upstream |
| `UnifiedFileProcessorV2` | ⚠️ Manual | Requiere disparo a mano |

**Síntoma observable:** archivos llegan al VPS, pero **no se procesan** automáticamente. Los datos de doback024 y doback027 que sí transmiten quedan acumulados.

**Acciones inmediatas (Sprint 1):**
1. Activar FileWatcher como servicio (systemd o Docker).
2. Script de reprocesamiento para sesiones acumuladas desde 9-abr.
3. Investigar por qué la cola está vacía (¿el watcher se cayó tras la migración del 24-mar?).

---

## E. Calidad de los datos subidos — TEMA VIERNES

**Origen:** análisis forense del 31-mar sobre 1.185 sesiones, 2,67 M GPS, 29,2 M Stability.

### E.1 Top problemas

| # | Problema | Registros afectados | % | Severidad |
|---|----------|---------------------|---|-----------|
| E1 | `accmag` con escala 100× (mg sin convertir a m/s²) | 19.852.606 | ~68 % | 🔴 Crítico |
| E2 | Roll fuera de rango físico (−180/+180) | 66.800 | — | 🔴 Crítico |
| E3 | Pitch fuera de rango físico (−90/+90) | 26.561 | — | 🔴 Crítico |
| E4 | GPS satélites > 32 (imposible físico) | 1.622 | — | ⚠️ Alto |
| E5 | SI extremo (>10, máx visto: 1174) | 3 | — | ⚠️ Alto |

### E.2 Causa raíz (código)

| Bug | Archivo | Línea | Detalle |
|-----|---------|-------|---------|
| E1 | `backend/src/services/parsers/RobustStabilityParser.ts` | 593 | `accmag: valores[16]` debería ser `valores[16] / SCALE_FACTOR` (= 100). Sí divide ax/ay/az pero olvida accmag. |
| E2/E3 | `backend/src/services/parsers/RobustStabilityParser.ts` | 235, 334, 580 | `roll`, `pitch`, `yaw` se guardan sin validación ni conversión rad→°. |
| E4 | `backend/src/services/parsers/RobustGpsParser.ts` | — | Falta validación `if (satellites > 32) satellites = null`. |
| E5 | (consecuencia de E1) | — | `SI = √(accmag² + (roll/45)² + (pitch/45)²)` se dispara cuando accmag está 100×. |

### E.3 Impacto en producto

- **Eventos de estabilidad falsos positivos/negativos** (los thresholds de SI se calibran con datos sucios).
- **Dashboard ejecutivo** muestra agregados sesgados.
- **Reportes PDF** con cifras que no se corresponden con la realidad física.
- **FleetMind/IA** entrenada/RAG sobre datos contaminados.

### E.4 Plan de remediación

| Paso | Acción | Owner sugerido |
|------|--------|----------------|
| 1 | Fix parser: añadir `/SCALE_FACTOR` en línea 593 + validaciones rango | Backend |
| 2 | Validación GPS satélites en RobustGpsParser | Backend |
| 3 | Tests unitarios con valores físicos conocidos (g↔m/s², °↔rad) | Backend |
| 4 | UPDATE SQL retroactivo: `accmag = accmag/100 WHERE accmag > 100` | DBA |
| 5 | UPDATE GPS: `satellites = NULL WHERE satellites > 32 OR satellites < 0` | DBA |
| 6 | Reproceso de sesiones afectadas (recálculo SI + eventos) | Backend |
| 7 | Notificar a CMadrid sobre la corrección histórica | Operaciones |

> SQL de fix completo en `docs/ANALISIS-FORENSE-CALIDAD-DATOS.md` §8.

---

## F. Dónde hacer hincapié — checklist de revisión

Por orden de impacto sobre el cliente:

1. **🔴 Parsers (E.1–E.4)** — bloquea la fiabilidad del producto entero. El error de `accmag/100` es una línea de código. Hacerlo primero.
2. **🔴 FileWatcher / BullMQ (D)** — sin esto, ningún fix de parser ayuda porque los datos no entran.
3. **🔴 Reproceso histórico** — sin SQL retroactivo + reproceso, el dashboard sigue mostrando basura.
4. **🟡 Revisión física doback023 y doback028** — único modo de recuperar 4 vehículos offline (los otros 2 están en taller).
5. **🟡 Firmware (C1–C6)** — naming, recursión, fecha 2084. Mitigado por crons pero es deuda técnica que crece.
6. **🟢 FTP (B)** — cerrado, solo monitorizar `/var/log/vsftpd.log` y `/var/log/monitor_vehiculos.log`.

---

## G. Métricas de seguimiento sugeridas

| KPI | Cómo medirlo | Objetivo |
|-----|--------------|----------|
| Vehículos transmitiendo en últimas 24 h | `monitor_vehiculos.sh` | 6/8 (excluyendo taller) |
| `accmag` con escala correcta | `% rows WHERE accmag BETWEEN 0 AND 20` | > 99 % tras reproceso |
| GPS válidos | `% rows WHERE satellites BETWEEN 0 AND 32` | 100 % tras fix parser |
| Cola BullMQ con jobs en backlog | Redis `LLEN bull:ingestion:wait` (ver namespace en `docs/RUNBOOK.md`) | 0 (procesando al día) |
| Sesiones procesadas / sesiones subidas | comparar `ls VPS` vs `Session.count` | ratio 1:1 |

---

## H. Cronología consolidada

| Fecha | Evento |
|-------|--------|
| Nov-2025 | doback022 y doback026 entran a taller |
| 12-mar-2026 | doback025/028 último dato como "025" |
| 18-mar-2026 | doback028 deja de conectar |
| ~24-mar-2026 | Migración FileZilla → vsftpd. PASV roto |
| 26-mar-2026 | doback023 último dato |
| 31-mar-2026 | Análisis forense detecta accmag 100×, roll/pitch fuera de rango, sat>32 |
| 6-abr-2026 | Incidente: login + FTP + web caídos 5h, valhalla huérfano |
| 9-abr-2026 | Operación Fortaleza: fix PASV (21:00) |
| 10-abr-2026 | doback024/027 suben OK. Diagnóstico FTP completo |
| 11-abr-2026 | Auditoría ecosistema CMadrid: pipeline parado, FileWatcher off |
| 24-abr-2026 (vi) | Reunión: tema "subidas de datos" → calidad de parsers |
| **27-abr-2026** | **Este documento — consolidación** |

---

*Mantener este archivo como single-source-of-truth de incidencias CMadrid. Cualquier nuevo hallazgo debe añadirse aquí (con fecha) y enlazarse desde el changelog correspondiente.*
