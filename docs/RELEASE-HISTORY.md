# DobackSoft — Release History & Velocity

> Cuánto tardó cada versión, qué se hizo, y cuándo llega la siguiente.

---

## v3.0.0 — La Fundación

**Duración:** 6 meses (10 oct 2025 → 11 abr 2026)
**Commits:** 822
**Desarrollador:** Antonio Hermoso (solo)

### Lo que se construyó desde CERO

| Mes | Commits | Qué se hizo |
|-----|:-------:|-------------|
| Oct 2025 | 23 | Primer commit. Stack inicial. Express + Prisma + PostgreSQL. Primeros parsers. |
| Nov 2025 | 163 | Pipeline de ingesta completo. Parsers EST/GPS/ROT. SessionDetector. Dashboard inicial. |
| Dic 2025 | 57 | Eventos de estabilidad. KPIs básicos. Geocercas PostGIS. Training module (RFID). |
| Ene 2026 | 22 | Estabilización. Fixes de pipeline. Valhalla map matching. |
| Feb 2026 | 101 | Speed violations. FleetMind RAG (GPT-4o). Lens/thresholds. Command Center WebSocket. |
| Mar 2026 | 214 | CI/CD pipeline. Docker production. VPS deploy. 12 auditorías. Security hardening. |
| Abr 1-11 | 42 | Mission Control. Admin dashboard. FTP diagnostics. Pipeline audit platform. |

### Resultado v3.0.0
- **94 modelos Prisma** (de 0)
- **~650 archivos TypeScript** backend + frontend
- **34.1M mediciones** procesadas
- **1 cliente en producción** (Bomberos CMadrid)
- **Score auditoría: 4.2/10** — funcional pero con deuda significativa
- CI roto, deploy manual, 2 CRITICALs de seguridad abiertos

---

## v4.0.0 — El Sprint de Cierre

**Duración:** 1 sesión (~10 horas, 12-13 abril 2026)
**Commits:** 32
**Herramientas:** Claude Code (Opus) + OpenCode en paralelo

### Lo que se hizo en 10 HORAS

| Hora | Qué |
|------|-----|
| 0-1 | Diagnóstico CI roto → 6 fixes (env, test, Dockerfile, deps) |
| 1-2 | Deploy restaurado. Purge BD producción. Scan 1,719 archivos. |
| 2-4 | Procesamiento 1,710 jobs (34.1M mediciones). 0 fallos. |
| 4-5 | Investigación forense vehículo 11.11 — diagnóstico corregido 2 veces. |
| 5-6 | OSM import (385K vías). Regeneración lanzada. Auditoría v12-FULL completa. |
| 6-7 | Sprint 1+2 security: 7 CRITICALs cerrados, Zod en 45 rutas. |
| 7-8 | FleetMind conectado. Error handler. Responsive maps/fonts. Mock data eliminado. |
| 8-9 | Auditoría v13 (4 capas). Responsive fixes. Admin panel verificado. |
| 9-10 | VPS disco limpio (0→69GB). Release v4.0.0. Issues. Roadmap. |

### Resultado v4.0.0
- **Score: 4.2 → 6.2/10** (+2.0 en 10 horas)
- **7 CRITICALs → 0**
- **28 findings cerrados**
- **~9,000 líneas eliminadas** (dead code, mocks, legacy)
- **45+ rutas con Zod** (de 13)
- **12 tabs admin** (de 6 fragmentados)
- **Backup automático** corriendo
- **Skill audit v11.0-INTEGRAL** (4 capas, 14 agentes)

---

## v5.0.0 — Estimación: 1 semana

**Estimación:** 5-7 días de trabajo
**Por qué 1 semana:** Todo lo pesado ya está construido. Lo que falta es CONECTAR, no construir.

### Desglose por día

| Día | Branch | Qué | Issue |
|-----|--------|-----|:-----:|
| **Lunes** | `feature/fleetmind-activate` | API key en prod + verificar FleetMind E2E + AIPredictionsWidget real | #162 |
| **Martes-Miércoles** | `feature/navigation-refactor` | Nav → 5 categorías, eliminar duplicados, conectar 12 orphan pages | #163 |
| **Jueves** | `fix/body-validation-batch2` | Zod en 50 rutas más (alerts, reports, sessions) | #165 |
| **Viernes** | `feature/mobile-responsive` | GlobalFiltersBar + SessionsAndRoutesView + login responsive | #164 |
| **Sábado** | `chore/testing-boost` | Tests para speedAnalyzer, KPI services, event detection | #168 |
| **Domingo** | Verificar regeneración + docs + **release v5.0.0** | | #166 |

### Target v5.0.0

| Métrica | v4.0 | v5.0 target |
|---------|:----:|:-----------:|
| Score | 6.2 | **7.5** |
| Zod routes | 45 | **100+** |
| Test coverage | ~15% | **25%+** |
| FleetMind | Desconectado | **Live** |
| Mobile | Roto | **Funcional** |
| Nav orphan pages | 12 | **0** |

---

## v6.0.0 — Estimación: 2-3 meses (julio 2026)

| Feature | Esfuerzo | Impacto |
|---------|----------|---------|
| Mapa live de vehículos (WebSocket → Leaflet) | 2 semanas | Core para operaciones |
| Reportes programados (cron + email PDF) | 1 semana | Valor cliente automático |
| Perfiles de conductor (scoring individual) | 2 semanas | Análisis por persona |
| Alertas push (WebSocket → notificación coordinador) | 1 semana | Seguridad operativa |
| Testing 60%+ coverage | 3 semanas | Red de seguridad |
| Prisma onDelete completo (177 relations) | 1 día | Integridad datos |
| Segundo cliente (onboarding) | 2 semanas | Revenue |
| **Target score** | | **8.5/10** |

---

## Velocidad del proyecto

| Release | Duración | Commits | Score delta | Lo que cambió |
|---------|----------|:-------:|:-----------:|---------------|
| **v3.0.0** | 6 meses | 822 | 0 → 4.2 | Todo from scratch — 1 persona, stack completo, 1 cliente en producción |
| **v4.0.0** | 10 horas | 32 | 4.2 → 6.2 | Sprint de cierre — security, pipeline, admin, auditoría. AI como copiloto. |
| **v5.0.0** | ~1 semana | ~50 est. | 6.2 → 7.5 | Conectar lo que ya existe — FleetMind, nav, mobile, validation |
| **v6.0.0** | ~3 meses | ~200 est. | 7.5 → 8.5 | Features nuevas — mapa live, reportes auto, conductores, segundo cliente |

### La lección

v3 tardó 6 meses porque se construyó TODO desde cero — stack, pipeline, modelos, dashboard, auth, training.

v4 tardó 10 horas porque NO se construyó nada nuevo — se CERRÓ lo que estaba abierto. Security, bugs, mock data, deploy roto. El código ya existía; faltaba CALIDAD.

v5 tardará 1 semana porque lo que falta es CONECTAR — FleetMind ya existe, los admin tabs ya existen, los endpoints ya existen. Solo hay que wiréar frontend ↔ backend y pulir UX.

v6 es donde vuelve la CONSTRUCCIÓN — features nuevas que no existen todavía. Por eso tarda meses, no días.

---

## La decisión grande

Hoy DobackSoft es un producto REAL con 1 cliente en producción y 6 meses de datos. La pregunta no es técnica — es de negocio:

1. **¿Segundo cliente?** — El pipeline funciona. El onboarding es: instalar Doback devices + crear org + FTP. 2 semanas.
2. **¿SaaS?** — Requiere multi-tenant robusto (ya existe), billing (no existe), onboarding UI (no existe). 3-6 meses.
3. **¿Licitación pública?** — Requiere auditoría externa certificada. La audit-dobacksoft v11.0 es el 80% del camino.
4. **¿Otro vertical?** — Transporte urbano, logística, ambulancias. El pipeline es genérico — solo cambian los thresholds.

Estas decisiones determinan si v6 es "más features para CMadrid" o "plataforma para el mercado."

---

*Documento creado: 13 abril 2026*
*Antonio Hermoso González — DobackSoft*
