# DobackSoft — Plan Definitivo
**Abril 2026 → Enero 2027**

> Este documento reemplaza ROADMAP.md, ROADMAP-V5-V6.md, y RELEASE-HISTORY.md
> como fuente única de verdad para planificación.

---

## Dónde estamos HOY (13 abril 2026)

**Releases publicadas:**

| Release | Cuándo | Horas reales | Qué |
|---------|--------|:------------:|-----|
| v3.0.0 | Oct 2025 – 11 Abr 2026 | ~310h | Plataforma completa from scratch |
| v4.0.0 | 12 Abr 2026 (1 sesión) | ~10h | Security + pipeline rebuild |
| v5.0.0 | 13 Abr 2026 (1 sesión) | ~5h | Audit fixes + KPI consolidation |
| **Total** | **6 meses calendario** | **~325h** | **Producción con 1 cliente** |

**Métricas de producción:**
- 34.1M mediciones, 1,355 sesiones, 385K vías OSM
- 4 camiones activos (Bomberos CMadrid, parques Alcobendas + Rozas)
- Score auditoría: **6.2/10**
- CI/CD verde, backup diario automático, deploy automático

**Problemas reales (honestidad):**
- CI se rompió 3 veces en 48h por commits sin verificar (3 AIs en paralelo)
- Test coverage 15% — insuficiente para la velocidad de desarrollo
- Frontend no responsive en 14" ni mobile
- 1 solo developer — riesgo operativo

---

## Las 2 prioridades (lo que REALMENTE importa)

### 1. Firmware: testing con vehículo real

**Qué:** Antonio tiene un dispositivo Doback con firmware nuevo en su coche personal (DOBACK000, Córdoba). Va a generar datos reales de conducción controlada para:
- Categorizar cada tipo de evento (frenada, curva, aceleración, badén)
- Ajustar umbrales de detección con datos REALES, no teóricos
- Validar el fix del MIN_EPISODE_SAMPLES (falsos positivos del 11.11)
- Probar el firmware nuevo vs viejo

**Por qué es crítico:** Hoy los umbrales se definieron teóricamente. Un vehículo (11.11) tenía 12x más alertas que los demás por mala calibración. Con datos de conducción controlada se pueden calibrar todos los dispositivos.

**Esfuerzo:** 2-3 sesiones de conducción + análisis → ~20h
**Resultado:** Umbrales calibrados, categorías de eventos definidas, firmware validado

### 2. Training: 200 usuarios diarios, auditable

**Qué:** El módulo de formación será usado por aspirantes a bombero en pruebas de conducción. Cada sesión de práctica queda registrada y evaluada. De eso depende que alguien entre o no al cuerpo.

**Por qué es crítico:** No es un dashboard de 4 camiones. Son 200 personas al día. Todo tiene que ser:
- **Auditable** — cada evaluación rastreable hasta los datos raw
- **Fiable** — no puede haber datos falsos ni mock data
- **Escalable** — 200 sesiones simultáneas, no 4
- **Seguro** — auth RFID + kiosk, sin posibilidad de manipulación

**Lo que ya existe:** Auth separada (JWT training), RFID kiosk flow, evaluaciones, case studies, rutas de entrenamiento. 38 endpoints protegidos. 18 páginas frontend.

**Lo que falta verificar:**
- Load test con 200 usuarios concurrentes (hoy no se ha probado)
- Audit trail COMPLETO (hoy solo cubre 7 call sites)
- Data isolation TOTAL (training data NO puede contaminar KPIs de flota — fix ya aplicado, pero verificar)
- Kiosk UX para bomberos (no para developers)

**Esfuerzo:** ~40-60h en 3-4 semanas
**Resultado:** Módulo de formación production-ready para 200 usuarios diarios

---

## Roadmap por trimestre

### Q2 2026 (Abril – Junio): CONSOLIDAR

**Principio: No construir nada nuevo. Hacer que lo existente funcione PERFECTO.**

| Semana | Foco | Horas | Resultado |
|--------|------|:-----:|-----------|
| Abr 14-20 | Firmware testing sesión 1 + verificar regeneración | 15h | Datos reales de DOBACK000 |
| Abr 21-27 | Training audit profundo + load test | 15h | Training validado para 200 usuarios |
| May 5-11 | Firmware testing sesión 2 + calibración umbrales | 15h | Umbrales calibrados |
| May 12-18 | Training fixes + audit trail completo | 15h | Audit trail 100% |
| May 19-25 | Test coverage 25% + responsive mobile | 15h | Tests + mobile |
| Jun 2-8 | FleetMind live + navigation refactor | 10h | AI activa, menú lógico |
| Jun 9-15 | Zod validation restante + error boundaries | 10h | Security score 7+ |
| Jun 16-22 | **Release v6.0** + verificación integral | 10h | Score target: **7.5/10** |

**Total Q2:** ~125h en ~10 semanas
**Score Q2 target:** 6.2 → **7.5/10**

### Q3 2026 (Julio – Septiembre): ESCALAR

**Principio: El producto funciona. Ahora escalamos a más usuarios y clientes.**

| Mes | Foco | Horas | Resultado |
|-----|------|:-----:|-----------|
| Julio | Mapa live de vehículos + reportes automáticos email | 40h | Features cliente |
| Agosto | Segundo cliente onboarding + performance tuning | 40h | 2 clientes |
| Septiembre | Perfiles conductor + alertas push | 40h | Scoring individual |

**Total Q3:** ~120h
**Score Q3 target:** 7.5 → **8.0/10**

### Q4 2026 (Octubre – Diciembre): PROFESIONALIZAR

**Principio: Preparar para presentar a licitaciones y clientes enterprise.**

| Mes | Foco | Horas | Resultado |
|-----|------|:-----:|-----------|
| Octubre | Test coverage 50% + audit trail completo | 40h | Calidad enterprise |
| Noviembre | Documentación API (Swagger) + SLA monitoring | 30h | Profesional |
| Diciembre | 3er cliente + **Release v7.0** | 30h | Plataforma validada |

**Total Q4:** ~100h
**Score Q4 target:** 8.0 → **8.5/10**

---

## La cuenta real

| Período | Horas | Score | Clientes |
|---------|:-----:|:-----:|:--------:|
| Oct 2025 – Abr 2026 (hecho) | 325h | 6.2 | 1 |
| Q2 2026 (consolidar) | 125h | 7.5 | 1 |
| Q3 2026 (escalar) | 120h | 8.0 | 2 |
| Q4 2026 (profesionalizar) | 100h | 8.5 | 3 |
| **Total a Dic 2026** | **670h** | **8.5** | **3** |

670 horas totales para una plataforma con 3 clientes y score 8.5/10. Eso es lo que normalmente cuesta **1 mes** de un equipo de 4 personas — pero distribuido en **14 meses** de trabajo sostenible de 1 persona.

---

## Lo que NO vamos a hacer (por ahora)

| Feature | Por qué NO |
|---------|-----------|
| SSO/SAML | No tenemos clientes enterprise que lo pidan |
| Multi-region | 1 VPS es suficiente para 3 clientes |
| TypeScript strict:true | 600 archivos a migrar, riesgo de regresión masiva |
| App móvil nativa | PWA es suficiente si arreglamos responsive |
| Penetration testing externo | Lo hacemos internamente con la skill de auditoría |

Estas features se re-evalúan cuando haya demanda real, no antes.

---

## Decisión para dirección

DobackSoft está en un punto de inflexión. El producto funciona. La tecnología está probada con datos reales de 6 meses. Las dos prioridades inmediatas — calibración de firmware y formación para 200 usuarios — son las que determinan si esto es un proyecto interno o un producto de mercado.

**La inversión para llegar a 3 clientes es de ~345 horas más** (Q2+Q3+Q4). Si cada cliente paga 30€/vehículo/mes con 50 vehículos, son 54.000€/año de revenue potencial.

**El riesgo es operativo, no técnico.** 1 persona, velocidad alta, tests insuficientes. La recomendación: dedicar Q2 a consolidar (no construir nuevo), y escalar solo cuando la base sea sólida.

---

*Antonio Hermoso González — Abril 2026*
