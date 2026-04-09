---
title: DobackSoft V3
---

# DobackSoft V3

**Plataforma de telemetria vehicular para flotas de emergencia**

Construida para **Bomberos de Comunidad de Madrid**. Un sistema end-to-end que adquiere datos de sensores vehiculares, los procesa con normativa verificable, y certifica conductores de emergencia.

---

## El sistema en numeros

| Componente | Datos |
|-----------|-------|
| **Vehiculos monitorizados** | 7 en produccion |
| **Sensores por vehiculo** | 4 (CAN, GPS, IMU, GPIO) |
| **Modelos de datos** | 94+ tablas PostgreSQL |
| **Endpoints API** | 90+ rutas |
| **Servicios backend** | 275 |
| **Stack** | TypeScript, Express, React, PostgreSQL+PostGIS, Redis, Docker |

## Pipeline de datos

```
Vehiculo (RPi)     →  FTPS (TLS)  →  Servidor (VPS)
  CAN bus (J1939)                      IngestionService
  GPS (NMEA/I2C)                       StabilityProcessor
  IMU (Serial)                         SpeedAnalyzer
  GPIO (rotativo)                      KPI Calculator
                                       ↓
                    Frontend  ←  API REST + WebSocket
                    Dashboard, Alertas, Reportes PDF,
                    Training, Command Center
```

## Documentacion

- [Pipeline completo](sistema/pipeline.md) — Del sensor al dashboard
- [Normativa](normativa/reglamento.md) — Todas las reglas del sistema
- [Estado de seguridad](seguridad/postura.md) — Auditoria y postura actual
- [PRD Operacion Fortaleza](operaciones/prd.md) — Plan de securizacion

## Links

- [Portfolio visual](https://hermoso92.github.io/dobackv2/reports/portfolio/) — Presentacion del proyecto
- [GitHub](https://github.com/hermoso92/dobackv2) — Codigo fuente
