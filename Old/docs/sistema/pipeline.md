---
title: Pipeline completo
---

# Pipeline End-to-End

Del sensor fisico en el vehiculo hasta la decision auditable en el dashboard.

## Arquitectura

```
VEHICULO (Raspberry Pi)              SERVIDOR (VPS)                    CLIENTE
┌─────────────────────┐     FTPS    ┌──────────────────────┐   HTTPS  ┌──────────┐
│ CAN Bus (J1939)     │────────────>│ vsftpd (TLS)         │         │ React 18 │
│ GPS (NMEA/I2C)      │  cada 30s   │   ↓ sync_ftp.sh      │         │ Dashboard│
│ IMU (Serial 115200) │             │ IngestionService      │<───────>│ Alertas  │
│ GPIO (rotativo)     │             │ StabilityProcessor    │  REST   │ Reportes │
│                     │             │ SpeedAnalyzer         │   +     │ Training │
│ 12 hilos Python     │             │ KPI Calculator        │  WSS    │ Maps     │
│ FTPTransmitter      │             │ BullMQ Workers        │         │          │
└─────────────────────┘             │ PostgreSQL 17+PostGIS │         └──────────┘
                                    │ Redis 7 (cache+queue) │
                                    └──────────────────────┘
```

## Etapas

### 1. Adquisicion (Firmware)

| Sensor | Protocolo | Frecuencia | Dato |
|--------|----------|-----------|------|
| CAN Bus | J1939/socketcan 250kbps | Registro cada 10s | RPM motor, velocidad vehiculo |
| GPS | NMEA via I2C | Continuo (~0.2Hz valido) | Lat, lon, alt, velocidad, satelites |
| IMU | Serial UART 115200 | ~10Hz | ax, ay, az, gx, gy, gz, roll, pitch, yaw + 10 campos |
| Rotativo | GPIO digital | Cada 1s | ON/OFF (sirena/luces emergencia) |

Los datos se escriben en archivos `.txt` con formato CSV (separador `;`) y cabeceras por sesion.

### 2. Transmision

- **Protocolo:** FTPS (FTP sobre TLS) con certificado Let's Encrypt
- **Archivos historicos:** Cada 5 minutos
- **Archivos RealTime:** Cada 30 segundos (ultima lectura de cada sensor)
- **Fallback:** Si no hay red, los datos se acumulan localmente

### 3. Ingesta (Backend)

1. `sync_ftp.sh` (cron cada 5 min) copia archivos FTP al directorio del backend
2. `IngestionService` detecta archivos nuevos
3. Parsers robustos extraen datos (ESTABILIDAD, GPS, ROTATIVO, CAN)
4. `SessionCorrelationRules` agrupa archivos en sesiones (ventana: 300s)
5. Validacion: ESTABILIDAD + ROTATIVO obligatorios, GPS opcional

### 4. Procesamiento

- **StabilityProcessor v2:** Calcula SI, LTR, DRS, SSF, RSC (ventana de 10 muestras, mediana)
- **SpeedAnalyzer:** Compara velocidad GPS vs limites DGT por tipo de via
- **ImpactDetector:** Detecta baches por aceleracion vertical (>=1.5g leve, >=2.5g severo)
- **SlopeDetector:** Detecta pendientes por pitch (>=12° subida, <=-8° bajada)
- **EventDetectorWithGPS:** Deteccion de anomalias de sensor con reconstruccion SI

### 5. Decision

- **KPIs** por vehiculo, periodo y conductor (estabilidad, km, rotativo, eventos)
- **Alertas** con escalamiento automatico (CRITICAL: 2 min, HIGH: 5 min)
- **Reportes PDF** generados por BullMQ workers (concurrencia 3, 10/min)
- **Training:** Evaluacion APTO/SUSPENSO contra umbrales configurables
- **Audit trail** completo (AuditLog + AuditContext con requestId)
