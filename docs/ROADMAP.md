# DobackSoft V3 — Roadmap & Status

> Documento vivo. Última actualización: 13 abril 2026.

---

## Qué es DobackSoft

Plataforma de telemetría vehicular para flotas de emergencia. Hoy la usa Bomberos de la Comunidad de Madrid — 8 dispositivos Doback en camiones, midiendo estabilidad (10Hz), GPS, CAN bus. Pipeline completo desde sensor hasta dashboard.

---

## Timeline — Lo que se construyó

### 2025 (Sep–Dic) — Fundación
- Stack inicial: Node.js + Express + Prisma + PostgreSQL + React + Vite
- Primeros dispositivos instalados (DOBACK022-028)
- Pipeline de ingesta FTP → parser → sesiones → mediciones
- Dashboard básico con estabilidad y GPS
- Módulo de formación (Training) con auth separada (RFID kiosk)

### 2026 Q1 (Ene–Mar) — Crecimiento
- Eventos de estabilidad con Lens (umbrales configurables + versionado)
- Violaciones de velocidad con Valhalla map matching
- Geocercas PostGIS (enter/exit + rules)
- KPIs avanzados (AdvancedVehicleKPI, 40+ campos)
- FleetMind RAG pipeline (GPT-4o + embeddings — backend completo)
- Command Center (WebSocket real-time)
- 12 auditorías de código (v1-v12)
- CI/CD con GitHub Actions + deploy VPS self-hosted
- 676 commits, 94 modelos Prisma, ~1,800 sesiones procesadas

### 2026 Abr — Sprint v4.0.0 (sesión maratón)
- **CI/CD restaurado** (6 fixes — estaba roto)
- **Reingest from scratch**: 34.1M estabilidad, 3.2M GPS, 1,355 sesiones
- **385,774 vías OSM** importadas (speed limits)
- **7 CRITICALs de seguridad cerrados** (refresh token, path traversal, port, SI, cross-tenant, CSRF, Zod)
- **Forense vehículo 11.11**: diagnóstico baseline offset firmware → MIN_EPISODE_SAMPLES fix
- **Admin panel**: 12 tabs unificados (de 6 fragmentados)
- **FleetMind conectado** al dashboard AI (falta API key en prod)
- **Mock data eliminado** de producción (4 widgets)
- **Responsive**: maps clamp, fonts mínimo 10px, overflow-x
- **Backup automático**: sidecar diario pg_dump
- **Audit v12 cerrada** + primera auditoría 4 capas (v13)
- **Skill audit-dobacksoft v11.0-INTEGRAL** (14 agentes, 4 capas)
- **Score: 4.2 → 6.2/10**
- **Release v4.0.0** publicada

---

## Producción HOY (13 abril 2026)

| Dato | Valor |
|------|-------|
| Sesiones | 1,355 |
| Mediciones estabilidad | 34.1M |
| Mediciones GPS | 3.2M |
| Mediciones rotativo | 3.2M |
| Speed violations | ~22K (regenerándose con OSM) |
| Stability events | ~8K (regenerándose con MIN_EPISODE) |
| Vías OSM | 385,774 |
| Dispositivos activos | 4 (DOBACK023, 024, 027, 028) |
| VPS | srv844849.hstgr.cloud (2GB RAM, 193GB disco, 65% libre) |
| Score auditoría | 6.2/10 |
| CI/CD | Verde, deploy automático |
| Backup | Diario 03:00 UTC, 7 días retención |

---

## Próximos Pasos — v4.1.0 (abril–mayo 2026)

### Prioridad 1 — Producto visible

| # | Qué | Por qué | Esfuerzo |
|---|-----|---------|----------|
| 1 | **Activar FleetMind en producción** | RAG pipeline LISTO, solo falta API key. Feature diferenciadora para cliente. | 1 día |
| 2 | **Navigation refactor** | 16+ items flat, duplicados, 12 páginas orphan. Admin no encuentra funciones. | 2-3 días |
| 3 | **Verificar regeneración** | Documentar impacto real del MIN_EPISODE en 11.11 + violaciones con OSM. | 1 hora |

### Prioridad 2 — Calidad

| # | Qué | Por qué | Esfuerzo |
|---|-----|---------|----------|
| 4 | **Mobile responsive** | App no usable en < 768px. Views principales sin adaptación. | 1 semana |
| 5 | **Body validation restante** | 253/308 rutas POST/PUT sin Zod. Security score 6→7. | 1 semana |
| 6 | **Error boundaries** | Solo 3 puntos. Crash en un componente = pantalla blanca. | 4 horas |

### Prioridad 3 — Deuda técnica

| # | Qué | Por qué | Esfuerzo |
|---|-----|---------|----------|
| 7 | **Prisma onDelete** | 177 relations sin onDelete explícito. Delete operations pueden fallar. | 1 día |
| 8 | **switch-role + rate limits** | Endpoints sensibles sin rate limiting. | 2 horas |
| 9 | **Testing coverage 12% → 30%** | Sin tests = sin red de seguridad. | 2 semanas |

---

## Visión 3 meses (mayo–julio 2026) — v5.0

| Objetivo | Qué incluye | Score target |
|----------|-------------|:----------:|
| **Admin completo** | 12 tabs funcionales, navigation lógica, mobile responsive | +0.5 |
| **FleetMind live** | AI activa en dashboard, predicciones reales, citations | +0.5 |
| **Testing sólido** | 30%+ coverage, Playwright E2E en CI, PLASMA tests habilitados | +0.5 |
| **Reportes programados** | Envío automático semanal/mensual por email al cliente | Valor cliente |
| **Mapa live de vehículos** | WebSocket → Leaflet, posiciones real-time en dashboard | Valor cliente |
| **Target score** | | **7.5/10** |

---

## Visión 1 año (abril 2027) — v6.0

| Objetivo | Descripción |
|----------|-------------|
| **Multi-cliente** | 3+ organizaciones (bomberos Madrid, otra comunidad, empresa privada) |
| **Perfiles de conductor** | Scoring individual por conductor, no solo por vehículo |
| **Consumo y costes** | Tracking combustible, coste por km, ROI real (no mock) |
| **Alertas push** | WebSocket → notificaciones al coordinador en tiempo real |
| **App móvil** | PWA o React Native para coordinadores en campo |
| **Certificación** | Auditoría externa para presentar a licitaciones públicas |
| **SaaS** | Modelo de suscripción, onboarding automático de nuevas orgs |
| **Target score** | **8.5/10** |

---

## Métricas de salud del proyecto

| Métrica | v3.0 (pre-sesión) | v4.0 (hoy) | v5.0 (target) | v6.0 (target) |
|---------|:--:|:--:|:--:|:--:|
| Score auditoría | 4.2 | **6.2** | 7.5 | 8.5 |
| CRITICALs open | 2 | **0** | 0 | 0 |
| HIGHs open | 6 | **3** | 0 | 0 |
| Test coverage | ~5% | ~15% | 30% | 60% |
| Routes with Zod | 13 | **45** | 150 | 308 |
| CI/CD | Roto | **Verde** | Verde + E2E | Verde + E2E + perf |
| Deploy | Manual | **Automático** | Automático | Blue/green |
| Backup | Manual | **Diario auto** | Diario + offsite | Multi-region |
| Clientes | 1 | 1 | 1-2 | 3+ |

---

## Documentación del proyecto

| Documento | Dónde | Qué contiene |
|-----------|-------|-------------|
| ROADMAP.md | `docs/` | Este documento — visión, timeline, estado |
| PIPELINE-INGESTA-PROCESAMIENTO.md | `docs/` | Pipeline técnico completo (6 fases) |
| AUDIT-v12-FULL/ | `docs/CALIDAD/` | Última auditoría cerrada (6 documentos) |
| AUDIT-2026-04-12-EXPRESS.md | `docs/` | Auditoría express (40 findings) |
| AGENTS.md | raíz | Reglas multi-tenant, auth, DoD, Prisma |
| CLAUDE.md | raíz | Convenciones del proyecto, skills |

---

*Documento mantenido por Antonio Hermoso González — DobackSoft*
