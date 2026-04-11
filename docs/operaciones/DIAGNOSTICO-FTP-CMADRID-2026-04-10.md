# Diagnóstico Completo FTP — Bomberos Comunidad de Madrid

**Fecha:** 2026-04-10 | **Servidor:** srv844849.hstgr.cloud (31.97.54.148) | **Servicio:** vsftpd 3.0.5

---

## Servidor VPS

| Componente | Estado | Detalle |
|-----------|--------|---------|
| vsftpd | ✅ Corriendo | Puerto 21, PID 3206167 |
| Modo pasivo | ✅ OK | Puertos 50000-50100, pasv_address=31.97.54.148 |
| SSL/TLS | ✅ Disponible | Let's Encrypt (dobackhums.com), no forzado (compatibilidad firmware viejo) |
| Firewall | ✅ Abierto | UFW: 21/tcp + 50000:50100/tcp permitidos |
| Disco | ✅ OK | 80GB libres (59% de 193GB) |
| fail2ban | ✅ Sin bloqueos FTP | Solo jail SSH, 0 IPs baneadas |

**El servidor está sano. No es la causa de ningún fallo.**

---

## Rutas en el VPS

| Ruta | Uso |
|------|-----|
| `/home/doback/datosDoback/CMadrid/dobackXXX/{CAN,GPS,ROTATIVO,estabilidad}/` | Carpeta PRINCIPAL — la que usa el backend DobackSoft |
| `/home/doback/datos_doback/dobackXXX/{can,gps,rotativo,estabilidad}/` | Carpeta LEGACY — el firmware sube aquí por bug, genera recursión |
| `/home/doback/ftp_backup/datos_doback_backup_20260410/` | Backup creado hoy (6.3GB) |
| `/home/doback/sync_ftp.sh` | Cron cada 5min — mueve `ftp_incoming/datosDoback/` → `datosDoback/` |
| `/home/doback/clean_ftp_recursion.sh` | Cron cada 15min — borra recursión en `datos_doback/` |
| `/home/doback/monitor_vehiculos.sh` | Cron cada 5min — alerta si un vehículo muerto vuelve a subir |
| `/var/log/vsftpd.log` | Log FTP (desde 8-abr) |
| `/var/log/monitor_vehiculos.log` | Log de reconexiones detectadas |
| `/var/log/clean_ftp_recursion.log` | Log de limpiezas de recursión |

---

## Tipos de Datos

El firmware sube **5 tipos de datos** por vehículo:

| Tipo | Archivo diario (histórico) | Archivo RealTime (vivo) | Descripción |
|------|---------------------------|------------------------|-------------|
| CAN | `CAN_DOBACKXXX_20260409.txt` | `CAN_DOBACKXXX_RealTime.txt` | Datos bus CAN del vehículo |
| GPS | `GPS_DOBACKXXX_20260409.txt` | `GPS_DOBACKXXX_RealTime.txt` | Posición y velocidad |
| ROTATIVO | `ROTATIVO_DOBACKXXX_20260409.txt` | `ROTATIVO_DOBACKXXX_RealTime.txt` | Estado del rotativo/sirena |
| ESTABILIDAD | `ESTABILIDAD_DOBACKXXX_20260409.txt` | `ESTABILIDAD_DOBACKXXX_RealTime.txt` | Métricas de estabilidad del vehículo |
| RealTime | — | Los 4 archivos `*_RealTime.txt` | Snapshot en vivo, se sobreescribe cada ~1 minuto |

- **Diarios**: Un archivo por día por tipo. Se suben al día siguiente en batch (~09:30-09:45).
- **RealTime**: Snapshot del dato actual. Se actualiza cada minuto mientras el vehículo está encendido. Indica si el vehículo está transmitiendo AHORA.

---

## Estado de la Flota

### Datos diarios — últimos 7 días

| Fecha | doback024 CAN | GPS | ROT | EST | doback027 CAN | GPS | ROT | EST | doback023 | doback028 | doback022 | doback026 |
|-------|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| 09-abr | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | — | — | — | — |
| 08-abr | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — | — |
| 07-abr | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — | — |
| 06-abr | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — | — |
| 05-abr | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — | — |
| 04-abr | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — | — |
| 03-abr | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — | — |

`—` = Vehículo no conecta. No hay datos de ningún tipo.

### RealTime — última transmisión en vivo

| Vehículo | CAN RealTime | GPS RealTime | ROTATIVO RealTime | ESTABILIDAD RealTime | Estado |
|----------|-------------|-------------|-------------------|---------------------|--------|
| doback024 | Hoy 10:52 | Hoy 10:52 | Hoy 10:52 | Hoy 10:52 | ✅ Transmitiendo |
| doback027 | Hoy 09:55 | Hoy 09:55 | Hoy 09:55 | Hoy 09:55 | ✅ Transmitiendo |
| doback023 | 26-mar 08:15 | 26-mar 08:15 | 26-mar 08:15 | 26-mar 08:15 | ❌ 15 días sin transmitir |
| doback028 | 18-mar 13:12 | 18-mar 13:12 | 18-mar 13:12 | 18-mar 13:12 | ❌ 23 días sin transmitir |
| doback022 | 24-nov-2025 | 24-nov-2025 | 24-nov-2025 | 24-nov-2025 | ❌ En taller (138 días) |
| doback026 | 24-nov-2025 | 24-nov-2025 | 24-nov-2025 | 24-nov-2025 | ❌ En taller (138 días) |

### Último archivo por vehículo — rutas completas

**doback024 — ✅ ACTIVO**

| Tipo | Último diario | RealTime |
|------|--------------|----------|
| CAN | `/home/doback/datosDoback/CMadrid/doback024/CAN/CAN_DOBACK024_20260409.txt` | `CAN_DOBACK024_RealTime.txt` (10:52) |
| GPS | `/home/doback/datosDoback/CMadrid/doback024/GPS/GPS_DOBACK024_20260409.txt` | `GPS_DOBACK024_RealTime.txt` (10:52) |
| ROTATIVO | `/home/doback/datosDoback/CMadrid/doback024/ROTATIVO/ROTATIVO_DOBACK024_20260409.txt` | `ROTATIVO_DOBACK024_RealTime.txt` (10:52) |
| ESTABILIDAD | `/home/doback/datosDoback/CMadrid/doback024/estabilidad/ESTABILIDAD_DOBACK024_20260409.txt` | `ESTABILIDAD_DOBACK024_RealTime.txt` (10:52) |

Diarios completos 26-mar → 09-abr, sin huecos. 4/4 tipos. RealTime activo.

**doback027 — ✅ ACTIVO (con huecos)**

| Tipo | Último diario | RealTime | Fallo |
|------|--------------|----------|-------|
| CAN | `/home/doback/datosDoback/CMadrid/doback027/CAN/CAN_DOBACK027_20260409.txt` | `CAN_DOBACK027_RealTime.txt` (09:55) | — |
| GPS | `/home/doback/datosDoback/CMadrid/doback027/GPS/GPS_DOBACK027_20260408.txt` | `GPS_DOBACK027_RealTime.txt` (09:55) | ❌ Falta 09-abr |
| ROTATIVO | `/home/doback/datosDoback/CMadrid/doback027/ROTATIVO/ROTATIVO_DOBACK027_20260408.txt` | `ROTATIVO_DOBACK027_RealTime.txt` (09:55) | ❌ Falta 09-abr |
| ESTABILIDAD | `/home/doback/datosDoback/CMadrid/doback027/estabilidad/ESTABILIDAD_DOBACK027_20260409.txt` | `ESTABILIDAD_DOBACK027_RealTime.txt` (09:55) | — |

GPS y ROTATIVO llegan hasta 08-abr. Faltan `GPS_DOBACK027_20260409.txt` y `ROTATIVO_DOBACK027_20260409.txt`. Pueden subirse mañana con el batch. Verificar el 11-abr.

**doback023 — ❌ MUERTO (15 días)**

| Tipo | Último archivo | Ruta completa |
|------|---------------|---------------|
| CAN | 20260326 | `/home/doback/datosDoback/CMadrid/doback023/CAN/CAN_DOBACK023_20260326.txt` |
| GPS | RealTime 26-mar | `/home/doback/datosDoback/CMadrid/doback023/GPS/GPS_DOBACK023_RealTime.txt` |
| ROTATIVO | RealTime 26-mar | `/home/doback/datosDoback/CMadrid/doback023/ROTATIVO/ROTATIVO_DOBACK023_RealTime.txt` |
| ESTABILIDAD | RealTime 26-mar | `/home/doback/datosDoback/CMadrid/doback023/estabilidad/ESTABILIDAD_DOBACK023_RealTime.txt` |

Todo paró el 26-mar 08:15 — mismo día de la migración FileZilla→vsftpd. 0 intentos de conexión desde 8-abr. Causa probable: vehículo no arrancado o SIM sin datos.

**doback028 — ❌ MUERTO (23 días)**

| Tipo | Último archivo | Ruta completa |
|------|---------------|---------------|
| CAN | RealTime 18-mar | `/home/doback/datosDoback/CMadrid/doback028/CAN/CAN_DOBACK028_RealTime.txt` |
| GPS | RealTime 18-mar | `/home/doback/datosDoback/CMadrid/doback028/GPS/GPS_DOBACK028_RealTime.txt` |
| ROTATIVO | RealTime 18-mar | `/home/doback/datosDoback/CMadrid/doback028/ROTATIVO/ROTATIVO_DOBACK028_RealTime.txt` |
| ESTABILIDAD | RealTime 18-mar | `/home/doback/datosDoback/CMadrid/doback028/estabilidad/ESTABILIDAD_DOBACK028_RealTime.txt` |

También se identifica como doback025 (naming bug). Como "025" intentó conectar el 8-9 abr desde IPs 79.117.64.46, 79.117.68.46, 79.116.246.147, pero PASV estaba roto. Tras el fix (9-abr 21:00) no volvió. Causa probable: firmware en backoff tras fallos repetidos.

**doback022 — ❌ EN TALLER (138 días)**

| Tipo | Último archivo | Ruta completa |
|------|---------------|---------------|
| CAN | RealTime nov-2025 | `/home/doback/datosDoback/CMadrid/doback022/CAN/CAN_DOBACK022_RealTime.txt` |
| GPS | RealTime nov-2025 | `/home/doback/datosDoback/CMadrid/doback022/GPS/GPS_DOBACK022_realTime.txt` |
| ROTATIVO | RealTime nov-2025 | `/home/doback/datosDoback/CMadrid/doback022/ROTATIVO/ROTATIVO_DOBACK022_REALTIME.txt` |
| ESTABILIDAD | RealTime nov-2025 | `/home/doback/datosDoback/CMadrid/doback022/estabilidad/ESTABILIDAD_DOBACK022_realTime.txt` |

Solo RealTime, sin archivos diarios. Naming viejo (`realTime`, `REALTIME` en vez de `RealTime`). Firmware más antiguo.

**doback026 — ❌ EN TALLER (138 días)**

| Tipo | Último archivo | Ruta completa | Fallo |
|------|---------------|---------------|-------|
| CAN | 20250926 | `/home/doback/datosDoback/CMadrid/doback026/CAN/CAN_DOBACK026_20250926.txt` | — |
| GPS | 20251026 | `/home/doback/datosDoback/CMadrid/doback026/GPS/GPS_DOBACK027_20251026.txt` | ⚠️ Archivo de DOBACK027 |
| ROTATIVO | RealTime nov-2025 | `/home/doback/datosDoback/CMadrid/doback026/ROTATIVO/ROTATIVO_DOBACK026_RealTime.txt` | — |
| ESTABILIDAD | RealTime nov-2025 | `/home/doback/datosDoback/CMadrid/doback026/estabilidad/ESTABILIDAD_DOBACK026_realTime.txt` | — |

Naming viejo. Tiene archivos de doback027 en su carpeta GPS (`GPS_DOBACK027_20251026.txt`, `ROTATIVO_DOBACK027_20251115.txt`).

---

## IPs Identificadas por Vehículo

| Vehículo | IPs en el log (8-10 abril) | Última conexión | Actividad |
|----------|---------------------------|----------------|-----------|
| doback024 | 79.116.145.14, .122.103, .115.180, .120.217, 79.117.84.125, .87.199, .92.50, .97.80, 47.61.61.254 | 10-abr 10:52 | Subiendo OK |
| doback027 | 79.116.240.23, .99.23, .109.13, .111.23, 79.117.90.217 | 10-abr 09:55 | Subiendo OK |
| doback025 (=028) | 79.117.64.46, .68.46, 79.116.246.147 | 9-abr 10:38 | PASV roto → QUIT |
| doback023 | Ninguna | — | 0 conexiones |
| doback022 | Ninguna | — | 0 conexiones |
| doback026 | Ninguna | — | 0 conexiones |
| Otros | 150.214.231.146 (Fernando, UCO), 85.51.61.92 (CSGWeb/Tickets) | 10-abr 14:25 | Navegación manual |

Todos los vehículos usan datos móviles — las IPs cambian con cada conexión (rango 79.116-117.x.x, operador español).

---

## Cronología del Problema

| Fecha | Evento |
|-------|--------|
| Nov 2025 | doback022 y doback026 dejan de transmitir — entran a taller |
| 12-mar-2026 | doback025 (=028) último dato como "025" |
| 18-mar-2026 | doback028 último dato — deja de conectar |
| ~24-mar-2026 | Migración FileZilla Server → vsftpd en el VPS. `listen_ipv6=YES` causa que PASV devuelva `0,0,0,0` |
| 26-mar-2026 | doback023 último dato — paró el mismo día de la migración, nunca volvió |
| 8-abr-2026 | doback024/027/025(=028) conectan pero PASV roto → no suben nada |
| 9-abr-2026 | **Operación Fortaleza**: fix PASV (`listen=YES`, `listen_ipv6=NO`, `pasv_address=31.97.54.148`) a las 21:00 |
| 10-abr-2026 | doback024 y doback027 suben datos OK. doback023/028 no vuelven. Diagnóstico completo realizado. |

---

## Bugs de Firmware Detectados

| Bug | Afecta | Evidencia | Impacto |
|-----|--------|-----------|---------|
| Naming 025 vs 028 | doback028 | `CAN_DOBACK025_*` en carpeta de doback028 | Datos con ID incorrecto |
| Archivos cruzados | doback026 | `GPS_DOBACK027_20251026.txt` en carpeta doback026/GPS/ | Datos de otro vehículo |
| Fecha 2084 | doback027 | `ROTATIVO_DOBACK027_20840821_1..6.txt` | RTC corrupto, fecha imposible |
| Naming inconsistente | doback022/026 | `realTime`, `REALTIME`, `RealTime` — 3 variantes | Parsing frágil |
| `CWD /datos_doback` absoluto | Todos | Firmware usa ruta absoluta inexistente → recursión 456 niveles | 7.9GB basura (limpiado) |
| Doble carpeta simultánea | Todos | Sube a `datosDoback/CMadrid/` Y `datos_doback/` a la vez | Datos duplicados + recursión |

---

## Acciones Completadas (10-abr-2026)

| Acción | Detalle |
|--------|---------|
| Consolidación de datos | 751 archivos copiados de `datos_doback/` → `datosDoback/CMadrid/` (196 doback027 + 555 doback028) |
| Renaming | Archivos DOBACK025 renombrados a DOBACK028 en la copia |
| Limpieza recursión | 456 niveles eliminados en `datos_doback/doback024` y `doback027` (1.6GB recuperados) |
| Backup | 6.3GB en `/home/doback/ftp_backup/datos_doback_backup_20260410/` |
| Cron anti-recursión | `/home/doback/clean_ftp_recursion.sh` cada 15 min |
| Monitor reconexión | `/home/doback/monitor_vehiculos.sh` cada 5 min, log en `/var/log/monitor_vehiculos.log` |

---

## Pendiente

| Prioridad | Acción | Detalle |
|-----------|--------|---------|
| ALTA | Revisión física doback023 | Verificar si el vehículo arranca. Si tiene SIM y enciende, debería reconectar solo |
| ALTA | Reinicio doback028 | Firmware en backoff tras fallos PASV. Un reinicio del dispositivo resetea el backoff |
| MEDIA | Verificar doback027 mañana | Confirmar que sube `GPS_DOBACK027_20260409.txt` y `ROTATIVO_DOBACK027_20260409.txt` |
| BAJA | doback022 y doback026 | Revisar cuando salgan de taller. Firmware más viejo, naming distinto |
| BAJA | Rotar contraseña FTP | Requiere acceso físico a todos los vehículos para actualizar config |
