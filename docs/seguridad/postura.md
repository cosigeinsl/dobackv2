---
title: Estado de seguridad
---

# Postura de Seguridad — Abril 2026

!!! success "0 CRITICAL abiertos"
    Ultimo analisis: 2026-04-09. Auditoria forense completa del sistema end-to-end.

## Resumen

| Componente | Estado | CRITICAL | HIGH |
|-----------|--------|----------|------|
| DobackSoft Backend | :material-check-circle: VERDE | 0 | 1 (plan) |
| DobackSoft Frontend | :material-check-circle: VERDE | 0 | 0 |
| Firmware | :material-progress-wrench: EN PROGRESO | 0 (arreglados) | 2 (rama v2.0) |
| Infraestructura VPS | :material-shield-check: HARDENED | 0 | 0 |

## Medidas activas

### Autenticacion
- JWT (HS256) con revocacion de tokens
- Password auth SSH **deshabilitado** (solo key-based)
- Fail2ban activo (3 intentos max, ban 2h)
- CSRF en todas las rutas state-changing
- Training: JWT independiente + RFID

### Multi-tenancy
- `requireOrg` v2.0: orgId del token, NUNCA del request
- Acceso cross-org logueado en AuditLog
- WebSocket scoped por organizacion
- Broadcast sin scope bloqueado en produccion

### Cifrado
- HTTPS (Let's Encrypt, auto-renewal)
- WSS para WebSocket
- FTPS para firmware (TLS opcional, compatibilidad con firmware viejo)
- Redis con requirepass
- Secrets validados por Zod al arranque

### Red
- Firewall UFW: solo puertos 22, 80, 443 necesarios
- Puertos internos (DB, Redis, Valhalla) solo en localhost
- Docker network aislada

## Historial de auditorias

| Fecha | Tipo | Resultado |
|-------|------|----------|
| 2026-04-09 | Forense VPS + firmware + backend | 0 CRITICAL abiertos post-remediacion |
| 2026-03-31 | Auditoria forense DobackSoft v9.0 | Completada, plan de remediacion |
| 2026-03-31 | Auditoria firmware v1.0 | ROJO → remediado en v2.0 |
| 2026-03-28 | Review adversarial de seguridad | Rate limiting, multi-tenant fixes |

## Hallazgos resueltos (seleccion)

- Credenciales FTP en repo → eliminadas + template con placeholders
- FTP sin TLS → FTPS con Let's Encrypt
- Rate limiting dead code → activo en produccion
- WebSocket sin auth → JWT + API Key + tickets uso unico
- Redis sin password → requirepass activo
- Password auth SSH → deshabilitado + fail2ban
- PASV 0.0.0.0 → IP real configurada
- Collation mismatch PostgreSQL → refreshed
