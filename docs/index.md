---
title: Documentación Técnica
---

# DobackSoft V3 — Documentación Técnica

Documentación técnica completa de la plataforma de telemetría vehicular para flotas de emergencia.

[← Volver al portfolio](https://hermoso92.github.io/dobackv2/)

---

## Sistema

| Documento | Descripción |
|-----------|-------------|
| [Pipeline completo](sistema/pipeline.md) | Del sensor al dashboard — 5 stages de procesamiento |
| [Firmware](sistema/firmware.md) | fire-truck-app: 12 threads, 4 sensores, Raspberry Pi |
| [Backend](sistema/backend.md) | Express, Prisma, PostgreSQL, Redis, BullMQ, Docker |
| [Training](sistema/training.md) | Módulo de formación: RFID, evaluación, certificación |

## Normativa

| Documento | Descripción |
|-----------|-------------|
| [Reglamento completo](normativa/reglamento.md) | Especificación regulatoria: umbrales, fórmulas, reglas DGT, validación GPS |

## Seguridad

| Documento | Descripción |
|-----------|-------------|
| [Estado actual](seguridad/postura.md) | Postura de seguridad: 0 CRITICAL abiertos, medidas activas |
| [Forense VPS](seguridad/forense.md) | Análisis forense del servidor de producción (2026-04-09) |

## Operaciones

| Documento | Descripción |
|-----------|-------------|
| [PRD Fortaleza](operaciones/prd.md) | Plan de securización: 6 fases, migración VPS, TLS everywhere |

---

## El sistema en números

| Componente | Datos |
|-----------|-------|
| **Vehículos monitorizados** | 7 en producción |
| **Sensores por vehículo** | 4 (CAN, GPS, IMU, GPIO) |
| **Modelos de datos** | 99 tablas PostgreSQL |
| **Endpoints API** | 124 route files |
| **Servicios backend** | 298 |
| **Stack** | TypeScript, Express, React, PostgreSQL+PostGIS, Redis, Docker |

---

[GitHub](https://github.com/hermoso92/dobackv2) · [Portfolio](https://hermoso92.github.io/dobackv2/)
