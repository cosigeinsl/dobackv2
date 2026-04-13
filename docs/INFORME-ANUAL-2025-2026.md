# DobackSoft — Informe Anual
**Período:** Octubre 2025 – Abril 2026 (6 meses)
**Autor:** Antonio Hermoso González
**Rol:** Desarrollador principal, arquitecto, DevOps

---

## Resumen Ejecutivo

En 6 meses se diseñó, construyó y desplegó una plataforma completa de telemetría vehicular para flotas de emergencia. El sistema está en **producción activa** con Bomberos de la Comunidad de Madrid, procesando datos de 8 dispositivos en camiones de bomberos las 24 horas del día.

La plataforma analiza en tiempo real la estabilidad de los vehículos (riesgo de vuelco), detecta excesos de velocidad contra los límites reales de cada calle, genera KPIs operativos por vehículo y día, y permite la gestión completa de la flota desde un panel web.

---

## Lo Que Se Construyó

### Plataforma de datos — desde cero

| Componente | Detalle |
|-----------|---------|
| **Backend** | API REST con 803 endpoints, Node.js + Express + TypeScript |
| **Frontend** | SPA React 18 + Vite, dashboard con mapas, gráficas, reportes |
| **Base de datos** | PostgreSQL 17 + PostGIS, 99 modelos, ~580K líneas de código |
| **Infraestructura** | Docker Compose, CI/CD con GitHub Actions, VPS con deploy automático |
| **IA** | FleetMind — copiloto RAG con GPT-4o, embeddings, citations |

### Datos en producción (hoy)

| Métrica | Volumen |
|---------|:-------:|
| Mediciones de estabilidad | **34.1 millones** |
| Mediciones GPS | **3.2 millones** |
| Sesiones de conducción | **1,355** |
| Eventos de estabilidad detectados | **7,908** |
| Violaciones de velocidad | **22,036** |
| Límites de velocidad mapeados (OSM) | **385,774 vías** |
| Período operativo | Sep 2025 – Abr 2026 (193 días) |

### Módulos funcionales (15)

| Módulo | Estado |
|--------|:------:|
| Pipeline de ingesta (FTP → parser → sesiones) | Producción |
| Detección de eventos de estabilidad (SI < 0.50) | Producción |
| Violaciones de velocidad (Valhalla + OSM) | Producción |
| KPIs avanzados (40+ métricas por vehículo/día) | Producción |
| Geocercas PostGIS (enter/exit + rules) | Producción |
| Dashboard ejecutivo | Producción |
| Panel admin unificado (12 tabs) | Producción |
| Reportes PDF | Producción |
| Módulo de formación (auth RFID, kiosk, evaluaciones) | Producción |
| Command Center (WebSocket real-time) | Producción |
| FleetMind AI (RAG GPT-4o) | Construido, pendiente activar |
| Alertas y notificaciones | Producción |
| Sistema de backup automático | Producción |
| Análisis de velocidad con map matching | Producción |
| Lens (umbrales configurables + versionado) | Producción |

---

## Métricas de Desarrollo

| Métrica | Valor |
|---------|:-----:|
| Commits | **855** |
| Archivos en el repositorio | **3,633** |
| Líneas de código | **~580,000** |
| Modelos de base de datos | **99** |
| Endpoints API | **803** |
| Tests automatizados | **450 archivos** |
| Releases publicadas | **2** (v3.0.0, v4.0.0) |
| Horas estimadas de desarrollo | **~320** |
| Equipo | **1 persona** + herramientas AI |

### Velocidad de desarrollo

| Release | Horas | Commits | Qué se hizo |
|---------|:-----:|:-------:|-------------|
| v3.0.0 | ~310h | 822 | Plataforma completa from scratch |
| v4.0.0 | ~10h | 32 | Security hardening, audit, pipeline rebuild |

---

## Calidad y Seguridad

### Auditorías realizadas

Se ejecutaron **13 ciclos de auditoría** forense durante el desarrollo, culminando en la auditoría v12-FULL que cerró formalmente con exit criteria cumplidos.

| Auditoría | Hallazgos | Cerrados | Score |
|-----------|:---------:|:--------:|:-----:|
| v1-v11 (Oct–Abr) | ~200+ acumulados | Progresivo | 2.8 → 4.2 |
| v12-FULL (12 Abr) | 30 | 19 | 4.2 → 5.9 |
| v13-INTEGRAL (13 Abr) | 22 | 13 | 5.9 → 6.2 |

### Seguridad — 7 vulnerabilidades críticas cerradas

1. Refresh token bypass de logout (7 días de ventana)
2. Path traversal en endpoints de datos vehiculares
3. Puerto backend expuesto al internet (bypass nginx)
4. Doble normalización de SI que invertía severidad
5. Datos cross-tenant en borrado de pipeline
6. CSRF exempt list demasiado amplia
7. Validación de body en 45+ rutas críticas (prevención mass assignment)

### Metodología de auditoría propia

Se desarrolló `audit-dobacksoft v11.0-INTEGRAL` — un sistema de auditoría con:
- **4 capas**: Código, Integración, Datos, Producto
- **14 agentes técnicos** + 3 estratégicos
- **Judgment Day** como gate obligatorio (elimina falsos positivos)
- **Playwright** tests automatizados para auditoría visual
- **Conocimiento específico del proyecto** embebido en la skill

---

## Hallazgo Técnico Destacado

### Investigación forense del vehículo 11.11

El vehículo 11.11 (BRP Alcobendas, matrícula 0696MXZ) reportaba **12.5x más eventos de estabilidad** que vehículos comparables del mismo tipo.

**Investigación:**
- Hipótesis inicial (ruido de sensor) → **descartada** tras análisis de distribución SI
- Ambos vehículos comparados son BRP → descarta diferencia de tipo
- Diagnóstico final: **offset de firmware** — el dispositivo DOBACK024 produce SI baseline 0.87 vs 0.93 normal, con giroscopio offset 7x mayor
- 80% de los eventos eran puntos aislados (>5s entre sí), no maniobras reales

**Solución implementada:** Filtro de duración sostenida — SI debe mantenerse por debajo del umbral durante 5 muestras consecutivas (500ms a 10Hz). Reduce ~9% de eventos falsos sin afectar detecciones reales.

**Impacto:** Los reportes de la flota ahora reflejan la realidad operativa, no artefactos del sensor.

---

## Infraestructura

| Componente | Estado |
|-----------|--------|
| **VPS** | Hostinger, 2GB RAM, 193GB disco (65% libre) |
| **CI/CD** | GitHub Actions → Build GHCR → Deploy VPS automático |
| **Base de datos** | PostgreSQL 17 + PostGIS, backup diario automático |
| **Cache** | Redis 7 con autenticación |
| **Map matching** | Valhalla con datos OSM Madrid |
| **Containerización** | Docker Compose (7 servicios) |
| **Monitoreo** | Health checks, logging Winston, cron jobs |

---

## Cliente Actual

**Bomberos de la Comunidad de Madrid**
- 8 dispositivos Doback instalados en camiones
- 4 vehículos activos con datos continuos (BRP, Autoescala, Forestal)
- 2 parques: Alcobendas y Rozas
- 193 días de operación continua
- Módulo de formación activo con RFID y kiosks

---

## Próximos Pasos

### Corto plazo — v5.0 (~45h, 2-3 semanas)
- Activar FleetMind AI en producción
- Reorganizar navegación del panel admin
- Mobile responsive
- Ampliar validación de body (Zod)
- Score target: **7.5/10**

### Medio plazo — v6.0 (~150h, 3-4 meses)
- Mapa live de vehículos (WebSocket → Leaflet)
- Reportes programados automáticos
- Perfiles de conductor
- Alertas push en tiempo real
- Testing 60%+ coverage
- Segundo cliente
- Score target: **8.5/10**

### Largo plazo — v7.0 (1 año)
- Modelo SaaS (billing, onboarding automático)
- Multi-vertical (ambulancias, transporte urbano, logística)
- App móvil para coordinadores
- Certificación para licitaciones públicas

---

## Conclusión

En 6 meses y ~320 horas de desarrollo, DobackSoft pasó de un `git init` a una plataforma de telemetría vehicular en producción con 34 millones de mediciones, 15 módulos funcionales, y un cliente real operando 24/7.

El producto está en un punto de inflexión: la tecnología funciona. La pregunta ya no es "¿se puede construir?" sino "¿cuántos clientes puede servir?"

---

*Antonio Hermoso González*
*Abril 2026*
