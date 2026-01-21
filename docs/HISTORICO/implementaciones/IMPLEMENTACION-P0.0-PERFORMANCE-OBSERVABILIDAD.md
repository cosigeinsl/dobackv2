# 🔴 P0.0: PERFORMANCE & OBSERVABILIDAD - IMPLEMENTACIÓN DETALLADA

**Prioridad:** P0.0 (GATE - Requisito Previo)  
**Esfuerzo:** 2-3 semanas  
**Estado:** ⚠️ **DEBE COMPLETARSE ANTES DE NUEVAS FEATURES**

---

## 🎯 OBJETIVO

Establecer observabilidad completa y baseline de performance del sistema antes de agregar nuevas funcionalidades. Sin esto, no podemos medir el impacto de cambios ni optimizar efectivamente.

---

## ⚠️ POR QUÉ ES GATE

**Sin observabilidad:**
- ❌ No sabes si nuevas features rompen performance
- ❌ No puedes optimizar sin datos
- ❌ Problemas pasan desapercibidos
- ❌ Escalabilidad es ciega

**Con observabilidad:**
- ✅ Detectas problemas antes de que afecten usuarios
- ✅ Optimizas basado en datos reales
- ✅ Mides impacto de cada cambio
- ✅ Escalas con confianza

---

## 📋 COMPONENTES A IMPLEMENTAR

### 1. Backend Observability

#### 1.1 Métricas con Prometheus

**Objetivo:** Exponer métricas de performance del backend

**Implementación:**
```typescript
// backend/src/middleware/metrics.ts
import promClient from 'prom-client';

// Registrar métricas
const httpRequestDuration = new promClient.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.1, 0.5, 1, 2, 5]
});

const httpRequestTotal = new promClient.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status']
});

// Middleware para capturar métricas
export const metricsMiddleware = (req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = (Date.now() - start) / 1000;
    httpRequestDuration.observe({
      method: req.method,
      route: req.route?.path || req.path,
      status: res.statusCode
    }, duration);
    
    httpRequestTotal.inc({
      method: req.method,
      route: req.route?.path || req.path,
      status: res.statusCode
    });
  });
  
  next();
};

// Endpoint para Prometheus
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', promClient.register.contentType);
  res.end(await promClient.register.metrics());
});
```

**Métricas Clave:**
- Latencia p50, p95, p99 por endpoint
- Throughput (requests/segundo)
- Tasa de errores (4xx, 5xx)
- Tiempo de respuesta de base de datos
- Cache hit rate

---

#### 1.2 Tracing con OpenTelemetry

**Objetivo:** Trazar requests end-to-end para identificar bottlenecks

**Implementación:**
```typescript
// backend/src/instrumentation/tracing.ts
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-otlp-http';

const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter({
    url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT
  }),
  instrumentations: [getNodeAutoInstrumentations()],
});

sdk.start();
```

**Traces a Capturar:**
- Requests HTTP completos
- Queries de base de datos
- Llamadas a servicios externos (S3, OpenAI, TomTom)
- Operaciones de procesamiento

---

#### 1.3 Logging Estructurado Mejorado

**Objetivo:** Logs estructurados con contexto para debugging

**Implementación:**
```typescript
// backend/src/utils/logger.ts (mejorar existente)
import winston from 'winston';

const logger = winston.createLogger({
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: {
    service: 'dobacksoft-backend',
    environment: process.env.NODE_ENV
  },
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});

// Helper para logging con contexto
export const logWithContext = (level: string, message: string, context: object) => {
  logger.log(level, message, {
    ...context,
    requestId: context.requestId,
    userId: context.userId,
    organizationId: context.organizationId,
    timestamp: new Date().toISOString()
  });
};
```

**Contexto a Incluir:**
- Request ID (para correlación)
- User ID
- Organization ID
- Endpoint
- Método HTTP
- Status code
- Duración

---

#### 1.4 Health Checks Avanzados

**Objetivo:** Endpoints de salud para monitoring y load balancers

**Implementación:**
```typescript
// backend/src/routes/health.ts
router.get('/health', async (req, res) => {
  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks: {
      database: await checkDatabase(),
      s3: await checkS3(),
      redis: await checkRedis()
    }
  };
  
  const allHealthy = Object.values(health.checks).every(c => c.status === 'ok');
  res.status(allHealthy ? 200 : 503).json(health);
});

router.get('/ready', async (req, res) => {
  // Verificar que el servicio está listo para recibir tráfico
  const ready = await checkReadiness();
  res.status(ready ? 200 : 503).json({ ready });
});

router.get('/live', (req, res) => {
  // Verificar que el proceso está vivo
  res.status(200).json({ alive: true });
});
```

---

### 2. Frontend Observability

#### 2.1 Error Tracking (Sentry)

**Objetivo:** Capturar y rastrear errores de frontend

**Implementación:**
```typescript
// frontend/src/utils/errorTracking.ts
import * as Sentry from '@sentry/react';

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.MODE,
  tracesSampleRate: 0.1,
  beforeSend(event, hint) {
    // Filtrar errores no críticos
    if (event.exception) {
      const error = hint.originalException;
      if (error?.message?.includes('ResizeObserver')) {
        return null; // Ignorar errores conocidos no críticos
      }
    }
    return event;
  }
});

// Contexto adicional
Sentry.setUser({ id: user?.id, email: user?.email });
Sentry.setTag('organization', user?.organizationId);
```

---

#### 2.2 Performance Monitoring

**Objetivo:** Métricas de rendimiento del frontend

**Implementación:**
```typescript
// frontend/src/utils/performance.ts
import { getCLS, getFID, getFCP, getLCP, getTTFB } from 'web-vitals';

// Core Web Vitals
function sendToAnalytics(metric) {
  // Enviar a backend para almacenar
  api.post('/api/analytics/web-vitals', {
    name: metric.name,
    value: metric.value,
    id: metric.id,
    delta: metric.delta,
    navigationType: metric.navigationType
  });
}

getCLS(sendToAnalytics);
getFID(sendToAnalytics);
getFCP(sendToAnalytics);
getLCP(sendToAnalytics);
getTTFB(sendToAnalytics);

// Métricas de componentes React
import { Profiler } from 'react';

function onRenderCallback(id, phase, actualDuration) {
  if (actualDuration > 100) { // Componente lento
    console.warn(`Slow component: ${id} took ${actualDuration}ms`);
    // Enviar a analytics
  }
}

// Envolver componentes críticos
<Profiler id="Dashboard" onRender={onRenderCallback}>
  <Dashboard />
</Profiler>
```

**Métricas a Capturar:**
- Core Web Vitals (CLS, FID, FCP, LCP, TTFB)
- Tiempo de carga de componentes
- Tiempo de renderizado
- Tamaño de bundle

---

### 3. Infraestructura

#### 3.1 Grafana Dashboards

**Objetivo:** Visualización de métricas y alertas

**Dashboards a Crear:**
1. **Backend Performance**
   - Latencia por endpoint (p50, p95, p99)
   - Throughput (requests/segundo)
   - Tasa de errores
   - Uso de recursos (CPU, memoria)

2. **Base de Datos**
   - Queries lentas (>100ms)
   - Conexiones activas
   - Tamaño de tablas
   - Índices no utilizados

3. **Frontend Performance**
   - Core Web Vitals
   - Tiempo de carga de páginas
   - Errores JavaScript
   - Tamaño de bundles

4. **Sistema General**
   - Uptime
   - Health checks
   - Alertas activas
   - Tendencias

---

#### 3.2 Alertas Configuradas

**Objetivo:** Notificar automáticamente cuando algo va mal

**Alertas Críticas:**
```yaml
# Grafana Alert Rules
- alert: HighLatency
  expr: http_request_duration_seconds{quantile="0.95"} > 1
  for: 5m
  annotations:
    summary: "Endpoint con latencia alta"
    description: "{{ $labels.route }} tiene latencia p95 > 1s"

- alert: HighErrorRate
  expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.05
  for: 5m
  annotations:
    summary: "Tasa de errores alta"
    description: "Tasa de errores > 5%"

- alert: HighCPU
  expr: cpu_usage_percent > 80
  for: 5m
  annotations:
    summary: "CPU alta"
    description: "CPU > 80% por más de 5 minutos"

- alert: DatabaseSlowQueries
  expr: db_query_duration_seconds > 0.1
  for: 5m
  annotations:
    summary: "Queries lentas en BD"
    description: "Queries > 100ms detectadas"
```

**Canales de Notificación:**
- Email (crítico)
- Slack (equipo desarrollo)
- PagerDuty (producción, si aplica)

---

#### 3.3 Logs Centralizados

**Objetivo:** Logs centralizados para búsqueda y análisis

**Opciones:**
1. **ELK Stack** (Elasticsearch, Logstash, Kibana)
2. **Loki + Grafana** (más ligero)
3. **CloudWatch** (si están en AWS)

**Implementación (Loki):**
```typescript
// Enviar logs a Loki
import { createLogger, format, transports } from 'winston';
import LokiTransport from 'winston-loki';

const logger = createLogger({
  transports: [
    new LokiTransport({
      host: process.env.LOKI_HOST,
      labels: { app: 'dobacksoft-backend' },
      json: true,
      format: format.json()
    })
  ]
});
```

---

## 📊 MÉTRICAS CLAVE A ESTABLECER

### Backend

| Métrica | Objetivo | Alerta Si |
|---------|----------|-----------|
| Latencia p95 | <500ms | >1s |
| Latencia p99 | <1s | >2s |
| Tasa de errores | <1% | >5% |
| Throughput | >100 req/s | <50 req/s |
| CPU | <70% | >80% |
| Memoria | <80% | >90% |
| Queries BD lentas | <50ms | >100ms |
| Cache hit rate | >80% | <60% |

### Frontend

| Métrica | Objetivo | Alerta Si |
|---------|----------|-----------|
| LCP (Largest Contentful Paint) | <2.5s | >4s |
| FID (First Input Delay) | <100ms | >300ms |
| CLS (Cumulative Layout Shift) | <0.1 | >0.25 |
| Tiempo de carga inicial | <3s | >5s |
| Errores JavaScript | <0.1% | >1% |

---

## 🚀 PLAN DE IMPLEMENTACIÓN

### Semana 1: Backend Observability

**Día 1-2: Métricas con Prometheus**
- Instalar `prom-client`
- Crear middleware de métricas
- Exponer endpoint `/metrics`
- Instrumentar endpoints críticos

**Día 3-4: Tracing con OpenTelemetry**
- Configurar OpenTelemetry
- Instrumentar automáticamente
- Configurar exportador
- Verificar traces

**Día 5: Logging Mejorado**
- Mejorar logger existente
- Agregar contexto estructurado
- Configurar rotación de logs
- Verificar formato JSON

---

### Semana 2: Frontend Observability

**Día 1-2: Error Tracking**
- Configurar Sentry
- Capturar errores de React
- Agregar contexto de usuario
- Configurar filtros

**Día 3-4: Performance Monitoring**
- Implementar Core Web Vitals
- Profiler de componentes React
- Métricas de carga
- Envío a backend

**Día 5: Integración**
- Verificar que todo funciona
- Probar en diferentes navegadores
- Documentar métricas

---

### Semana 3: Dashboards y Alertas

**Día 1-2: Grafana Setup**
- Instalar/configurar Grafana
- Conectar con Prometheus
- Crear dashboards básicos
- Configurar usuarios/permisos

**Día 3: Alertas**
- Configurar AlertManager
- Crear reglas de alerta
- Configurar canales (email, Slack)
- Probar alertas

**Día 4: Logs Centralizados**
- Configurar Loki (o ELK)
- Enviar logs desde backend/frontend
- Configurar búsqueda
- Crear dashboards de logs

**Día 5: Baseline y Documentación**
- Establecer baseline de performance
- Documentar métricas
- Crear runbook de alertas
- Validar que todo funciona

---

## ✅ CRITERIOS DE VALIDACIÓN

**Antes de considerar P0.0 completo:**

- ✅ Prometheus exponiendo métricas en `/metrics`
- ✅ OpenTelemetry generando traces
- ✅ Logs estructurados con contexto
- ✅ Health checks funcionando (`/health`, `/ready`, `/live`)
- ✅ Sentry capturando errores de frontend
- ✅ Core Web Vitals siendo medidos
- ✅ Grafana con dashboards básicos
- ✅ Alertas configuradas y funcionando
- ✅ Logs centralizados accesibles
- ✅ Baseline de performance documentado

**Solo después de esto:** Proceder con P0.1 (Notificaciones)

---

## 📚 DEPENDENCIAS Y HERRAMIENTAS

### Backend

```json
{
  "dependencies": {
    "prom-client": "^15.0.0",
    "@opentelemetry/api": "^1.7.0",
    "@opentelemetry/sdk-node": "^0.45.0",
    "@opentelemetry/auto-instrumentations-node": "^0.40.0",
    "@opentelemetry/exporter-otlp-http": "^0.45.0",
    "winston": "^3.11.0",
    "winston-daily-rotate-file": "^4.7.1"
  }
}
```

### Frontend

```json
{
  "dependencies": {
    "@sentry/react": "^7.80.0",
    "web-vitals": "^3.5.0"
  }
}
```

### Infraestructura

- Prometheus (métricas)
- Grafana (visualización)
- Loki o ELK (logs)
- AlertManager (alertas)

---

## 🎯 RESULTADO ESPERADO

**Después de completar P0.0:**

1. **Visibilidad completa** del sistema
2. **Métricas en tiempo real** de performance
3. **Alertas automáticas** cuando algo va mal
4. **Baseline establecido** para comparar cambios futuros
5. **Capacidad de optimizar** basado en datos reales

**Esto permite:**
- Medir impacto de nuevas features
- Detectar problemas antes de que afecten usuarios
- Optimizar basado en datos, no suposiciones
- Escalar con confianza

---

## ⚠️ IMPORTANTE

**P0.0 es un GATE (puerta/barrera).**

- ❌ **NO proceder con nuevas funcionalidades** sin completar esto
- ✅ **Validar que todo funciona** antes de continuar
- ✅ **Establecer baseline** para comparar cambios futuros
- ✅ **Documentar métricas** y cómo interpretarlas

**Solo después de P0.0:** Proceder con P0.1, P0.2, etc.

---

**Última actualización:** 2026-01-15  
**Prioridad:** 🔴 Crítica (GATE)  
**Estado:** Pendiente implementación
