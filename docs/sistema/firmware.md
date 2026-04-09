---
title: Firmware (fire-truck-app)
---

# fire-truck-app — Firmware Embebido

Firmware Python 3 para Raspberry Pi instalado en vehiculos de emergencia. Adquiere datos de 4 sensores y los transmite al servidor via FTPS.

**Repo:** [p12regaf/fire-truck-app](https://github.com/p12regaf/fire-truck-app)

## Arquitectura de hilos

```
main.py
  └─ AppController
       ├─ DataProcessor       ← consume data_queue, escribe .txt
       ├─ CANAcquirer          ← J1939 via socketcan
       │    ├─ CANRequestThread (daemon)
       │    └─ CANSamplerThread
       ├─ GPSAcquirer          ← NMEA via I2C
       ├─ IMUAcquirer          ← Serial UART 115200
       ├─ GPIOAcquirer         ← Pin digital (rotativo)
       ├─ FTPTransmitter       ← FTPS upload
       ├─ PowerMonitor         ← GPIO: detecta apagado motor
       ├─ AlarmMonitor         ← GPIO: alarma fuente alimentacion
       ├─ RebootMonitor        ← GPIO: handshake con fuente
       ├─ ConnectivityMonitor  ← Ping cada 30s
       └─ Watchdog (v2.0)     ← Detecta hilos muertos cada 15s
```

## Hardware

| Interfaz | Pin/Bus | Protocolo |
|----------|---------|----------|
| CAN Bus | can0, 250kbps | J1939 (PGN 61444: RPM, PGN 65265: velocidad) |
| GPS | I2C bus 1, addr 0x42 | NMEA (GNGGA + GNRMC) |
| IMU | /dev/ttyAMA0, 115200 | Serial custom (19 campos) |
| Rotativo | BCM pin 22 | GPIO digital (HIGH/LOW) |
| Power detect | BCM pin 16 | GPIO input (PUD_UP) |
| Alarma PSU | BCM pin 26 | GPIO input (PUD_DOWN) |
| Handshake PSU | BCM pin 12 | GPIO output |

## Gestion de energia

Cuando el motor se apaga (pin 16 → LOW):

1. Marca shutdown_event
2. Sube logs finales por FTPS
3. Espera finalizacion de hilos (timeout 60s)
4. Escribe shutdown_state.json
5. `sudo shutdown now`

## Formato de archivos

Cada tipo de dato genera un archivo diario:

```
{TIPO}_{DOBACK_NNN}_{YYYYMMDD}.txt
```

Y un archivo de tiempo real (ultima lectura):

```
{TIPO}_{DOBACK_NNN}_RealTime.txt
```

## Version 2.0 (rama firmware/v2.0-fortaleza)

Mejoras sobre la version de campo:

- Watchdog de hilos (detecta acquirers muertos)
- Geo-fence configurable (no solo España)
- Velocidad max GPS: 250 km/h (era 120)
- Ping interval: 30s (era 1s)
- GPIO import condicional (corre en dev sin RPi)
- Confirmacion en deploy.py
- FTP migrado a FTPS (TLS)
- Credenciales eliminadas del template
