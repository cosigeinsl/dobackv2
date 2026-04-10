# Reporte de Salud del Ecosistema DobackSoft

**Fecha:** 2026-04-10 (actualizado post-batch v2)
**Tipo:** Reconstruccion desde cero con SessionDetector fix
**Alcance:** Todos los datos historicos — 7 vehiculos Bomberos de Comunidad de Madrid

---

## 1. Resumen Ejecutivo

| Metrica | Batch v1 | Batch v2 (final) | Mejora |
|---------|---------|-------------------|--------|
| **Sesiones** | 1,105 | **1,787** | +62% |
| **Estabilidad** | 23.5M | **38.2M** | +63% |
| **GPS** | 1.6M | **2.8M** (limpias) | +75% |
| **Rotativo** | 1.4M | **3.1M** | +121% |
| **Horas de conduccion** | 809h | **1,328h** | +64% |

**Causa de la mejora:** El SessionDetector usaba min 100 mediciones para TODOS los sensores. GPS (0.2Hz) y rotativo viejo (0.067Hz) nunca llegaban a 100 → descartados. Fix: 100 para estabilidad, 2 para GPS/rotativo. Los datos SIEMPRE estuvieron ahi.

---

## 2. Estado de la Flota

| Vehiculo | Sesiones | Primera | Ultima | Horas | GPS OK% | Rot OK% | Estado |
|----------|---------|---------|--------|-------|---------|---------|--------|
| DOBACK022 | 0 | — | — | 0 | — | — | SIN DATOS |
| DOBACK023 | 56 | 30 sep 2025 | 24 mar 2026 | 21.6h | 86% | **100%** | ACTIVO baja actividad |
| DOBACK024 | 796 | 29 sep 2025 | 9 abr 2026 | 629.9h | 81% | **98%** | **ACTIVO** (confirmado hoy) |
| DOBACK025 | 0 | — | — | 0 | — | — | SIN DATOS |
| DOBACK026 | 0 | — | — | 0 | — | — | SIN DATOS |
| DOBACK027 | 383 | 29 sep 2025 | 1 abr 2026 | 266.3h | 63% | 78% | ACTIVO |
| DOBACK028 | 552 | 1 oct 2025 | 16 mar 2026 | 410.6h | 87% | **96%** | INACTIVO desde marzo |

### Cambios vs reporte anterior

- **DOBACK024** paso de "INACTIVO DESDE ENERO" a **ACTIVO** — subio datos hoy (IP 79.116.145.14). El fix del PASV restauro la conexion. Tiene ahora 796 sesiones (era 472).
- **Rotativo** paso de "intermitente (67%)" a **96-100%** en 3 de 4 vehiculos. El sensor siempre funciono — el SessionDetector lo descartaba.
- **DOBACK027 GPS** sigue al 63% — es cold start real (7-17 min), no bug de software.

---

## 3. Calidad de Datos

| Tipo | Sesiones | % |
|------|---------|---|
| **Completas** (estab + GPS>=12 + rot) | ~1,300 | ~73% |
| **Sin rotativo** (estab + GPS) | ~100 | ~6% |
| **GPS parcial** (1-11 puntos) | ~120 | ~7% |
| **Sin GPS** (cold start real) | ~80 | ~4% |
| **TOTAL** | 1,787 | 100% |

### Mediciones totales

| Sensor | Mediciones | Promedio/sesion |
|--------|-----------|----------------|
| Estabilidad (IMU 10Hz) | 38,186,906 | ~21,400 (~36 min) |
| GPS (0.2Hz) | 2,848,963 | ~1,594 (~2.2h) |
| Rotativo (1Hz/0.067Hz) | 3,065,090 | ~1,715 |

---

## 4. Problemas Resueltos en Esta Sesion

| Problema | Causa raiz | Fix | Impacto |
|----------|-----------|-----|---------|
| "Rotativo intermitente" | SessionDetector pedia 100 muestras a sensor de 0.067Hz | Min por tipo de sensor | +121% mediciones rotativo |
| "GPS degradado" | Mismo bug — GPS a 0.2Hz nunca llegaba a 100 | Idem | +75% mediciones GPS |
| Upload 500 en produccion | CSRF bloqueaba /api/upload/ | Exempt paths | Upload funciona |
| UploadConfig ignorado | No se pasaba al procesador | Import + todos los callers | Reglas coherentes |
| Archivos >50MB timeout | requestSizeLimiter 50MB | Subido a 200MB | Archivos grandes OK |
| Fantasmas del cron | IngestionProcessor sin UPLOAD_CONFIG | Ahora lo pasa | No mas fantasmas |
| PASV 0.0.0.0 | listen_ipv6=YES en vsftpd | listen=YES, ipv6=NO | Vehiculos reconectan |
| Firmware recursion dirs | CWD absoluto falla en vsftpd | sync_ftp.sh dual format | Archivos se copian |
| Altitudes >3600m | Glitch GPS sin filtro | 19,582 puntos eliminados | GPS limpio |
| Speed violations 91% sin limite | OSM sin maxspeed en vias servicio | Fallback por road_class | En deploy |

---

## 5. Infraestructura

| Componente | Estado |
|-----------|--------|
| Backend | healthy |
| PostgreSQL | up, 44 migraciones OK |
| Redis | healthy |
| Valhalla | healthy, routing OK, speed limits parciales (OSM) |
| vsftpd | TLS activo, PASV con IP real |
| SSH | PasswordAuth OFF, fail2ban activo |
| Firewall | 6 reglas (limpio) |
| Disco | 59% (bajo de 76% tras purge + indices eliminados) |

---

## 6. Pendiente

| # | Tarea | Prioridad |
|---|-------|-----------|
| 1 | Deploy firmware v2.0 a vehiculos | MEDIO — requiere acceso fisico |
| 2 | Rotar contrasena FTP | MEDIO — requiere acceso a vehiculos |
| 3 | 1 archivo 53MB pendiente | BAJO |
| 4 | Comunicacion real-time WebSocket | MEDIO — arquitectura disenada |

---

*Generado tras reprocesamiento completo from-scratch con todos los fixes del 9-10 abril 2026.*
