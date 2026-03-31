# Auditoría DobackSoft V3 — Antonio Hermoso

**Fecha**: 2026-03-31
**Rama**: audit/antonio-hermoso-2026-03-31
**Modo**: Control Total Extremo

---

## Sobre Mí

- **Nombre**: Antonio Hermoso
- **Rol**: Senior Developer / Tech Lead — Cosigein SL
- **Experiencia**: Arquitectura de software, full-stack TypeScript, plataformas multi-tenant
- **Objetivo de esta auditoría**: Evaluar el estado completo de DobackSoft V3 antes de producción. Identificar vulnerabilidades reales, deuda técnica acumulada, y establecer un plan de remediación priorizado para los 10 empleados del equipo.

---

## Resumen Ejecutivo

DobackSoft V3 es un sistema de **1,959 archivos TypeScript** con **92 modelos Prisma**, **69 controllers** y **267 servicios**. La plataforma tiene funcionalidad sólida pero arrastra deuda técnica significativa: **strict mode desactivado**, **CI completamente advisory**, **WebSockets sin autenticación**, y **SQL injection vectors activos**. El módulo de Training es el componente mejor implementado (7/10), mientras que Testing (2/10) y CI/CD (2/10) son los puntos más débiles.

### Métricas Clave

| Métrica | Valor |
|---------|-------|
| Archivos totales | 1,959 TS/TSX |
| Líneas de código (schema) | 2,502 |
| % TypeScript | ~87% |
| Modelos Prisma | 92 |
| Controllers | 69 |
| Services | 267 |
| Tests | 28 archivos (~8-12% coverage) |
| Score Seguridad | 3/10 |
| Score Calidad | 3.5/10 |
| Score Global | 3.8/10 |

---

## Hallazgos Principales

### CRITICAL (9 findings)

| # | ID | Descripción | Impacto |
|---|-----|-------------|---------|
| 0 | SEC-001 | **SECRETOS DE PRODUCCIÓN EN GIT** (JWT, Grafana, Gmail, Google Maps, DB) | Compromiso total del sistema |
| 1 | DATA-001 | SQL injection en IndexingService (cursor interpolation) | Exposición total BD |
| 2 | DATA-002 | SQL injection en DatabaseOptimizationService (table names) | Patrón peligroso |
| 3 | DATA-004 | DELETE FROM stability_events sin filtro de organización | Borra datos de todos los tenants |
| 4 | CQ-001 | Backend tsconfig strict:false + 26 archivos excluidos | 898 archivos sin type checking |
| 5 | TEST-001 | CI pipeline 100% advisory — nada bloquea merges | Código roto llega a prod |
| 6 | TEST-002 | 5 test suites con describe.skip permanente | Falsa cobertura |
| 7 | TEST-003 | 0 tests para pipeline de ingesta (2500+ líneas) | Core business sin protección |
| 8 | OPS-004 | AlertWebSocket broadcast cross-tenant | Fuga de alertas entre orgs |

### HIGH (15+ findings)

Los más urgentes:
- **OPS-003**: WebSocket `/ws` sin autenticación — cualquiera se conecta
- **AI-002/003**: 15+ endpoints de AI sin rate limiting ni budget — riesgo de cost explosion
- **DATA-005**: 92 relaciones Prisma sin onDelete — orphan records masivos
- **GH-001/002**: Build y tests advisory en CI — pipeline decorativo

### MEDIUM (17+ findings)

Principales: N+1 queries (8 servicios), prompt injection en FleetMind RAG, kiosk codes sin rotación, Puppeteer memory leaks, bus factor de 1.

---

## Qué Resolví

*Esta sección se completa conforme se aplican fixes en la rama de auditoría.*

| # | Finding | Archivo(s) Modificado(s) | Commit | Solución |
|---|---------|--------------------------|--------|----------|
| — | Pendiente | — | — | Ejecutar Sprint 1 del plan de remediación |

**Plan inmediato (Sprint 1 — ~12h)**:
1. Parameterizar SQL en IndexingService y DatabaseOptimizationService
2. Agregar WHERE orgId en uploadOps.ts DELETE
3. JWT auth en WebSocketService y AlertWebSocket
4. Cambiar process.exit a logger.error en unhandledRejection
5. Remover continue-on-error de unit tests en CI

---

## Qué Aprendí

### Descubrimientos clave

1. **El multi-tenant fue añadido post-facto**: Muchos modelos y WebSockets se diseñaron sin considerar aislamiento de tenants. Esto explica por qué 30+ modelos no tienen `organizationId` y por qué AlertWebSocket hace broadcast global.

2. **La deuda se acumula exponencialmente**: `strict:false` → `:any` prolifera → bugs de tipos → más skips en CI → más `|| true`. Cada shortcut facilita el siguiente.

3. **El módulo Training es el gold standard**: Input validation con Zod en todos los endpoints, tenant isolation consistente, dev login con doble guard. Es el modelo a seguir para el resto del backend.

4. **Los tests existen pero no protegen**: 28 archivos de tests que nunca bloquean CI es lo mismo que no tener tests. La inversión en tests sin enforcement es desperdicio.

5. **FleetMind RAG tiene potencial pero está incompleto**: Pipeline de 12 pasos bien diseñado, pero function tools declarados sin execution loop y sin sanitización de respuestas.

---

## Plan de Remediación Propuesto

### Sprint 1 — CRITICAL (Esta semana, ~17h)
- **ROTAR TODOS LOS SECRETOS + limpiar historial git** (SEC-001) — PRIORIDAD #0
- SQL injection fixes (DATA-001, DATA-002, DATA-003)
- Cross-tenant DELETE fix (DATA-004)
- WebSocket auth + tenant isolation (OPS-003, OPS-004)
- Server crash prevention (OPS-002)
- Route protection fixes (SEC-005, SEC-006)
- CI enforcement mínimo (TEST-001)

### Sprint 2 — HIGH (2 semanas, ~62h)
- AI rate limiting + budget (AI-002, AI-003)
- Prisma onDelete en 20 relaciones top (DATA-005)
- TypeScript strict incremental (CQ-001)
- RFID hashing (TRN-001)
- Controller consolidation (CQ-004)
- Ingestion pipeline tests (TEST-003)

### Sprint 3 — MEDIUM (1 mes, ~70h)
- organizationId en 10 modelos (DATA-007)
- AI sanitization + RAG fencing (AI-004, AI-005)
- Puppeteer pooling (OPS-006)
- Branch protection (GH-006)
- TODO triage (CQ-007)
- Multi-tenancy + E2E test rewrite (TEST-005, TEST-006)

---

## Apéndice: Evidencias

### SQL Injection — IndexingService:85
```typescript
// VULNERABLE
const cursorClause = cursor ? `AND "id" > '${cursor}'` : '';
const result = await prisma.$queryRawUnsafe(`SELECT ... ${cursorClause}`);
```

### Cross-Tenant DELETE — uploadOps.ts:537
```typescript
// VULNERABLE — borra datos de TODAS las organizaciones
await prisma.$executeRawUnsafe('DELETE FROM stability_events');
```

### AlertWebSocket Broadcast — alertWebSocket.ts:149-155
```typescript
// VULNERABLE — envía a todos los clientes sin filtrar por org
broadcastToOrganization(orgId, data) {
    // "Por ahora, enviamos a todos los clientes"
    this.clients.forEach(client => client.send(data));
}
```

### CI Advisory — ci.yml
```yaml
# DECORATIVO — nunca bloquea
- run: npm run build || true
  continue-on-error: true
- run: npm test
  continue-on-error: true
```

---

*Generado con audit-dobacksoft v5.0 — Control Total Extremo*
*Auditor: Antonio Hermoso · Fecha: 2026-03-31*
