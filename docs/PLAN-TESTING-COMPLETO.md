# 🧪 Plan de Testing Completo - DobackSoft

**Fecha:** 2026-01-16  
**Objetivo:** Verificar que toda la aplicación funciona correctamente

---

## 📋 Pre-requisitos

### 1. **Configuración del Entorno**
```bash
# Verificar que existe .env en backend/
# Variables críticas:
- DATABASE_URL
- JWT_SECRET
- JWT_REFRESH_SECRET
- ENABLE_DB_LOGGING=true (opcional, para logging a BD)
```

### 2. **Base de Datos**
```bash
# Ejecutar script de creación de tablas de observabilidad
npx ts-node backend/src/scripts/create-observability-tables.ts
```

### 3. **Iniciar Sistema**
```powershell
# Usar el script mejorado que regenera Prisma Client automáticamente
.\iniciar.ps1
```

---

## 🧪 Checklist de Testing

### ✅ FASE 1: Verificación de Inicio

#### 1.1 Script de Inicio
- [ ] Ejecutar `.\iniciar.ps1`
- [ ] Verificar que limpia cachés correctamente
- [ ] Verificar que regenera Prisma Client
- [ ] Verificar que libera puertos 9998 y 5174
- [ ] Verificar que inicia backend y frontend
- [ ] Verificar que ambos servicios responden (Status 200)

**Comandos de verificación:**
```powershell
# Verificar puertos
Get-NetTCPConnection -LocalPort 9998
Get-NetTCPConnection -LocalPort 5174

# Verificar servicios
Invoke-WebRequest -Uri "http://localhost:9998/health"
Invoke-WebRequest -Uri "http://localhost:5174"
```

#### 1.2 Prisma Client
- [ ] Verificar que `backend/node_modules/@prisma/client` existe
- [ ] Verificar que los modelos de observabilidad están disponibles
- [ ] Probar acceso a modelos: `prisma.webVital`, `prisma.metric`, etc.

**Comando de verificación:**
```bash
cd backend
node -e "const { PrismaClient } = require('@prisma/client'); const p = new PrismaClient(); console.log('webVital:', !!p.webVital, 'metric:', !!p.metric, 'applicationLog:', !!p.applicationLog);"
```

---

### ✅ FASE 2: Testing de Backend - Observabilidad

#### 2.1 Health Checks
- [ ] `GET /health` - Debe retornar 200
- [ ] `GET /health/live` - Debe retornar 200
- [ ] `GET /health/ready` - Debe retornar 200 con checks de BD y S3

**Comandos:**
```bash
curl http://localhost:9998/health
curl http://localhost:9998/health/live
curl http://localhost:9998/health/ready
```

#### 2.2 Logs
- [ ] `GET /api/observability/logs` - Debe retornar lista de logs
- [ ] `GET /api/observability/logs?level=error` - Filtrar por nivel
- [ ] `GET /api/observability/logs?limit=10&offset=0` - Paginación
- [ ] `GET /api/observability/logs/export?format=csv` - Exportar CSV
- [ ] `GET /api/observability/logs/export?format=json` - Exportar JSON

**Verificar:**
- Respuesta tiene estructura `{ success: true, data: [...], meta: {...} }`
- Los logs tienen campos: id, timestamp, level, message, route, method, etc.
- La paginación funciona correctamente

#### 2.3 Métricas
- [ ] `GET /api/observability/metrics` - Métricas actuales
- [ ] `GET /api/observability/metrics/aggregated` - Métricas agregadas
- [ ] `GET /api/observability/metrics/percentiles` - Percentiles
- [ ] `GET /api/observability/metrics/system` - Métricas del sistema
- [ ] `GET /api/observability/metrics/performance` - Métricas de performance

**Verificar:**
- Las métricas se están capturando automáticamente
- Las agregaciones se generan correctamente
- Los percentiles se calculan correctamente

#### 2.4 Web Vitals
- [ ] `POST /api/observability/web-vitals` - Capturar Web Vital

**Payload de prueba:**
```json
{
  "name": "lcp",
  "value": 2500,
  "route": "/dashboard"
}
```

**Verificar:**
- Retorna `{ success: true }`
- El Web Vital se guarda en BD
- No hay errores 500

#### 2.5 Errores
- [ ] `POST /api/observability/errors` - Capturar error
- [ ] `GET /api/observability/errors` - Lista de errores
- [ ] `POST /api/observability/errors/:id/resolve` - Resolver error

**Payload de prueba:**
```json
{
  "message": "Test error",
  "stack": "Error: Test\n    at test.js:1:1",
  "route": "/test",
  "method": "GET"
}
```

**Verificar:**
- Los errores se agrupan correctamente
- El contador se incrementa para errores similares
- La resolución funciona

#### 2.6 Alertas
- [ ] `GET /api/observability/alerts` - Lista de alertas
- [ ] `GET /api/observability/alerts/:id` - Detalle de alerta
- [ ] `POST /api/observability/alerts/:id/acknowledge` - Reconocer alerta
- [ ] `POST /api/observability/alerts/:id/resolve` - Resolver alerta

**Verificar:**
- Las alertas se generan automáticamente (cron job cada 5 min)
- El reconocimiento actualiza `acknowledged: true`
- La resolución actualiza `resolved: true` y `resolvedAt`

#### 2.7 Estadísticas
- [ ] `GET /api/observability/stats` - Estadísticas generales

**Verificar:**
- Retorna métricas consolidadas
- Incluye información de logs, métricas, errores, alertas

---

### ✅ FASE 3: Testing de Frontend - Observabilidad

#### 3.1 Acceso al Dashboard
- [ ] Navegar a `/observability`
- [ ] Verificar que solo ADMIN puede acceder
- [ ] Verificar que MANAGER no puede acceder (debe redirigir o mostrar error)

#### 3.2 Pestaña: Salud del Sistema
- [ ] Verificar que carga datos de `/api/observability/health`
- [ ] Verificar que muestra estado de salud
- [ ] Verificar que muestra checks individuales
- [ ] Verificar botón de refrescar

#### 3.3 Pestaña: Logs
- [ ] Verificar que carga logs de `/api/observability/logs`
- [ ] Verificar que muestra tabla con logs
- [ ] Verificar filtros (si están implementados)
- [ ] Verificar paginación
- [ ] Verificar botón de exportar
- [ ] Verificar botón de refrescar
- [ ] Verificar estado vacío cuando no hay logs

#### 3.4 Pestaña: Métricas
- [ ] Verificar que muestra métricas del sistema
- [ ] Verificar gráficas (si están implementadas)
- [ ] Verificar que los datos se actualizan

#### 3.5 Pestaña: Alertas
- [ ] Verificar que carga alertas de `/api/observability/alerts`
- [ ] Verificar que muestra tabla con alertas
- [ ] Verificar botón "Reconocer" (solo si no reconocida)
- [ ] Verificar botón "Resolver" (solo si no resuelta)
- [ ] Verificar que las acciones funcionan (recargar después)
- [ ] Verificar estado vacío cuando no hay alertas

#### 3.6 Pestaña: Tests
- [ ] Verificar que muestra información de tests
- [ ] Verificar botones de ejecutar tests

#### 3.7 Performance Monitoring
- [ ] Verificar que Web Vitals se capturan automáticamente
- [ ] Verificar en consola del navegador que no hay errores 500
- [ ] Verificar en Network tab que las peticiones a `/web-vitals` son exitosas

---

### ✅ FASE 4: Testing de Automatización

#### 4.1 Cron Jobs
- [ ] Verificar que se inicializan correctamente al arrancar backend
- [ ] Verificar logs: "✅ Cron jobs de agregación de métricas configurados"
- [ ] Verificar logs: "✅ Cron job de evaluación de alertas configurado"

**Verificar en logs del backend:**
```
✅ Cron jobs de agregación de métricas configurados
✅ Cron job de evaluación de alertas configurado (cada 5 minutos)
```

#### 4.2 Agregación de Métricas
- [ ] Esperar 1 hora y verificar que se crean agregaciones horarias
- [ ] Verificar en BD: `SELECT * FROM metric_aggregations WHERE period = 'hour' ORDER BY timestamp DESC LIMIT 5;`
- [ ] Esperar hasta las 01:00 y verificar agregaciones diarias
- [ ] Verificar en BD: `SELECT * FROM metric_aggregations WHERE period = 'day' ORDER BY timestamp DESC LIMIT 5;`

#### 4.3 Evaluación de Alertas
- [ ] Esperar 5 minutos y verificar que se evalúan reglas
- [ ] Verificar en logs: "Evaluando reglas de alerta de performance"
- [ ] Si hay métricas que exceden umbrales, verificar que se crean alertas
- [ ] Verificar en BD: `SELECT * FROM performance_alerts ORDER BY createdAt DESC LIMIT 5;`

#### 4.4 Limpieza de Métricas
- [ ] Verificar que se ejecuta los domingos a las 02:00
- [ ] Verificar que elimina métricas >30 días

---

### ✅ FASE 5: Testing de Integración

#### 5.1 Flujo Completo de Observabilidad
1. [ ] Hacer varias peticiones HTTP al backend
2. [ ] Verificar que se capturan métricas automáticamente
3. [ ] Verificar que se crean logs en BD
4. [ ] Navegar por el frontend
5. [ ] Verificar que se capturan Web Vitals
6. [ ] Verificar que aparecen en el dashboard

#### 5.2 Flujo de Alertas
1. [ ] Generar condiciones que disparen alertas (métricas altas)
2. [ ] Esperar evaluación de cron job (5 minutos)
3. [ ] Verificar que se crea alerta en BD
4. [ ] Verificar que aparece en dashboard
5. [ ] Reconocer alerta desde frontend
6. [ ] Verificar que se actualiza en BD
7. [ ] Resolver alerta desde frontend
8. [ ] Verificar que se actualiza en BD

#### 5.3 Flujo de Errores
1. [ ] Generar error en frontend (ErrorBoundary)
2. [ ] Verificar que se captura en backend
3. [ ] Verificar que aparece en `/api/observability/errors`
4. [ ] Resolver error desde frontend
5. [ ] Verificar que se actualiza en BD

---

### ✅ FASE 6: Testing de Rendimiento

#### 6.1 Carga de Datos
- [ ] Cargar dashboard con muchos logs (>1000)
- [ ] Verificar que la paginación funciona
- [ ] Verificar que no hay timeouts
- [ ] Verificar que la respuesta es rápida (<2s)

#### 6.2 Agregaciones
- [ ] Verificar que las agregaciones no bloquean el servidor
- [ ] Verificar que se ejecutan en background
- [ ] Verificar que no afectan las peticiones HTTP

---

### ✅ FASE 7: Testing de Seguridad

#### 7.1 Autenticación
- [ ] Verificar que todas las rutas requieren autenticación
- [ ] Verificar que sin token retorna 401
- [ ] Verificar que con token inválido retorna 401

#### 7.2 Autorización
- [ ] Verificar que solo ADMIN puede acceder a `/observability`
- [ ] Verificar que MANAGER no puede acceder
- [ ] Verificar que los datos se filtran por `organizationId`

#### 7.3 Validación de Datos
- [ ] Verificar que `captureWebVital` valida datos requeridos
- [ ] Verificar que retorna 400 si faltan datos
- [ ] Verificar que sanitiza datos de entrada

---

## 🐛 Errores Conocidos y Soluciones

### Error: `Cannot read properties of undefined (reading 'create')`
**Causa:** Prisma Client no regenerado o backend no reiniciado  
**Solución:**
1. Ejecutar `.\iniciar.ps1` (regenera Prisma Client automáticamente)
2. O manualmente: `npx prisma generate` desde backend/
3. Reiniciar backend

### Error: `500 Internal Server Error` en `/web-vitals`
**Causa:** Modelo `webVital` no disponible  
**Solución:** Reiniciar backend después de regenerar Prisma Client

### Error: `handleRefresh is not defined`
**Causa:** Función no definida en componente  
**Solución:** Ya corregido con `useCallback`

### Dashboard muestra "No hay datos"
**Causa:** No hay datos en BD o error en carga  
**Solución:**
1. Verificar que hay datos en BD
2. Verificar que `ENABLE_DB_LOGGING=true` si quieres logs
3. Hacer algunas peticiones para generar métricas
4. Verificar en Network tab que las peticiones son exitosas

---

## 📊 Métricas de Éxito

### Backend
- ✅ Todos los endpoints retornan 200 o códigos apropiados
- ✅ No hay errores en logs del backend
- ✅ Prisma Client tiene todos los modelos disponibles
- ✅ Cron jobs se ejecutan correctamente

### Frontend
- ✅ Dashboard carga sin errores
- ✅ Todas las pestañas muestran datos o estados vacíos apropiados
- ✅ Las acciones (reconocer/resolver) funcionan
- ✅ No hay errores en consola del navegador
- ✅ Web Vitals se capturan sin errores 500

### Base de Datos
- ✅ Todas las tablas de observabilidad existen
- ✅ Se están insertando datos correctamente
- ✅ Las consultas retornan datos esperados

---

## 🚀 Comandos Rápidos de Testing

### Verificar Prisma Client
```bash
cd backend
node -e "const { PrismaClient } = require('@prisma/client'); const p = new PrismaClient(); console.log('Modelos:', Object.keys(p).filter(k => !k.startsWith('$')).sort().join(', '));"
```

### Verificar Tablas en BD
```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('metrics', 'metric_aggregations', 'application_logs', 'error_events', 'web_vitals', 'performance_alerts')
ORDER BY table_name;
```

### Verificar Datos
```sql
-- Verificar métricas
SELECT COUNT(*) FROM metrics;

-- Verificar logs
SELECT COUNT(*) FROM application_logs;

-- Verificar Web Vitals
SELECT COUNT(*) FROM web_vitals;

-- Verificar alertas
SELECT COUNT(*) FROM performance_alerts WHERE resolved = false;
```

### Testing con curl
```bash
# Health check
curl http://localhost:9998/health

# Logs (requiere token)
curl -H "Authorization: Bearer YOUR_TOKEN" http://localhost:9998/api/observability/logs

# Web Vitals (requiere token)
curl -X POST -H "Authorization: Bearer YOUR_TOKEN" -H "Content-Type: application/json" -d '{"name":"lcp","value":2500,"route":"/test"}' http://localhost:9998/api/observability/web-vitals
```

---

## 📝 Reporte de Testing

### Plantilla de Reporte

```
Fecha: [FECHA]
Tester: [NOMBRE]
Versión: [VERSIÓN]

RESUMEN:
- Tests ejecutados: [X/Y]
- Tests pasados: [X]
- Tests fallidos: [Y]
- Errores encontrados: [LISTA]

DETALLES:
[Detalles de cada test ejecutado]

ERRORES:
[Descripción de errores encontrados]

RECOMENDACIONES:
[Recomendaciones para mejorar]
```

---

## ✅ Checklist Final

Antes de considerar el testing completo:

- [ ] Todos los endpoints de observabilidad funcionan
- [ ] El dashboard frontend carga correctamente
- [ ] Los datos se muestran o estados vacíos apropiados
- [ ] Las acciones (reconocer/resolver) funcionan
- [ ] Los cron jobs se ejecutan correctamente
- [ ] No hay errores en logs del backend
- [ ] No hay errores en consola del navegador
- [ ] Web Vitals se capturan sin errores
- [ ] La seguridad funciona (solo ADMIN accede)
- [ ] Los datos se filtran por organización

---

**Última actualización:** 2026-01-16
