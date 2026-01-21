# 🚀 Guía Rápida de Testing - DobackSoft

**Fecha:** 2026-01-16  
**Objetivo:** Testing rápido y completo de toda la aplicación

---

## ⚡ Inicio Rápido

### 1. Preparar el Sistema
```powershell
# Ejecutar script de inicio (regenera Prisma Client automáticamente)
.\iniciar.ps1
```

**Verificar que:**
- ✅ Backend responde en http://localhost:9998/health
- ✅ Frontend responde en http://localhost:5174
- ✅ No hay errores en las ventanas de PowerShell

### 2. Verificar Prisma Client
```powershell
cd backend
node -e "const { PrismaClient } = require('@prisma/client'); const p = new PrismaClient(); console.log('webVital:', !!p.webVital, 'metric:', !!p.metric, 'applicationLog:', !!p.applicationLog, 'errorEvent:', !!p.errorEvent, 'metricAggregation:', !!p.metricAggregation, 'performanceAlert:', !!p.performanceAlert);"
```

**Debe mostrar:** `webVital: true metric: true applicationLog: true errorEvent: true metricAggregation: true performanceAlert: true`

### 3. Ejecutar Tests Automatizados
```powershell
.\scripts\testing\test-observability.ps1
```

---

## 🧪 Testing Manual Rápido

### Backend - Health Checks (Sin autenticación)
1. Abrir navegador: http://localhost:9998/health
2. Debe mostrar: `{"status":"ok",...}`
3. Abrir: http://localhost:9998/health/live
4. Debe mostrar: `{"status":"ok"}`
5. Abrir: http://localhost:9998/health/ready
6. Debe mostrar: `{"status":"ok",...}` con checks de BD

### Frontend - Dashboard de Observabilidad
1. Abrir navegador: http://localhost:5174
2. **Login como ADMIN** (requerido para acceder a observabilidad)
3. Navegar a: **Observabilidad** en el menú
4. Verificar que carga sin errores

#### Pestaña: Salud del Sistema
- ✅ Muestra estado de salud
- ✅ Muestra checks individuales
- ✅ Botón refrescar funciona

#### Pestaña: Logs
- ✅ Muestra tabla de logs (o mensaje "No hay logs disponibles")
- ✅ Botón refrescar funciona
- ✅ Botón exportar visible

#### Pestaña: Métricas
- ✅ Muestra métricas del sistema
- ✅ Gráficas o tarjetas con datos

#### Pestaña: Alertas
- ✅ Muestra tabla de alertas (o mensaje "No hay alertas disponibles")
- ✅ Botones "Reconocer" y "Resolver" visibles (si hay alertas)
- ✅ Botón refrescar funciona

#### Pestaña: Tests
- ✅ Muestra información de tests
- ✅ Botones de ejecutar tests visibles

### Verificar Web Vitals
1. Abrir consola del navegador (F12)
2. Ir a pestaña **Network**
3. Filtrar por: `web-vitals`
4. Navegar por la aplicación
5. **Verificar:** No hay errores 500 en peticiones a `/api/observability/web-vitals`

---

## 🔍 Verificaciones en Base de Datos

### Conectar a PostgreSQL
```bash
psql -U postgres -d dobacksoft
```

### Verificar Tablas
```sql
-- Verificar que existen las tablas
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('metrics', 'metric_aggregations', 'application_logs', 'error_events', 'web_vitals', 'performance_alerts')
ORDER BY table_name;
```

**Debe retornar 6 filas.**

### Verificar Datos
```sql
-- Contar registros en cada tabla
SELECT 
    'metrics' as tabla, COUNT(*) as registros FROM metrics
UNION ALL
SELECT 'metric_aggregations', COUNT(*) FROM metric_aggregations
UNION ALL
SELECT 'application_logs', COUNT(*) FROM application_logs
UNION ALL
SELECT 'error_events', COUNT(*) FROM error_events
UNION ALL
SELECT 'web_vitals', COUNT(*) FROM web_vitals
UNION ALL
SELECT 'performance_alerts', COUNT(*) FROM performance_alerts;
```

### Verificar Logs Recientes
```sql
-- Ver últimos 10 logs
SELECT id, level, message, route, method, timestamp 
FROM application_logs 
ORDER BY timestamp DESC 
LIMIT 10;
```

### Verificar Web Vitals Recientes
```sql
-- Ver últimos 10 Web Vitals
SELECT id, name, value, route, timestamp 
FROM web_vitals 
ORDER BY timestamp DESC 
LIMIT 10;
```

### Verificar Alertas Activas
```sql
-- Ver alertas no resueltas
SELECT id, type, severity, message, metric, currentValue, threshold, createdAt 
FROM performance_alerts 
WHERE resolved = false 
ORDER BY createdAt DESC;
```

---

## 🐛 Troubleshooting Rápido

### Error: "Cannot read properties of undefined"
**Solución:**
1. Ejecutar `.\iniciar.ps1` (regenera Prisma Client)
2. O manualmente: `cd backend && npx prisma generate --schema=../prisma/schema.prisma`
3. Reiniciar backend

### Error: 500 en `/web-vitals`
**Solución:**
1. Verificar que Prisma Client tiene `webVital`
2. Reiniciar backend
3. Verificar en logs del backend el error específico

### Dashboard muestra "No hay datos"
**Solución:**
1. Verificar que hay datos en BD (consultas SQL arriba)
2. Verificar en Network tab que las peticiones son exitosas (200)
3. Verificar que el usuario tiene rol ADMIN
4. Hacer algunas acciones en la app para generar datos

### Error: "handleRefresh is not defined"
**Solución:** Ya corregido. Si persiste, recargar la página.

---

## ✅ Checklist de Testing Completo

### Pre-Testing
- [ ] Sistema iniciado con `.\iniciar.ps1`
- [ ] Backend responde en puerto 9998
- [ ] Frontend responde en puerto 5174
- [ ] Prisma Client regenerado correctamente
- [ ] Tablas de observabilidad creadas en BD

### Testing Backend
- [ ] Health checks funcionan (3 endpoints)
- [ ] Endpoints de observabilidad requieren autenticación
- [ ] GET /api/observability/logs retorna datos
- [ ] GET /api/observability/metrics retorna datos
- [ ] GET /api/observability/alerts retorna datos
- [ ] GET /api/observability/errors retorna datos
- [ ] POST /api/observability/web-vitals funciona
- [ ] GET /api/observability/stats retorna datos

### Testing Frontend
- [ ] Dashboard de observabilidad carga
- [ ] Solo ADMIN puede acceder
- [ ] Todas las pestañas cargan
- [ ] Datos se muestran o estados vacíos apropiados
- [ ] Botones de acción funcionan
- [ ] No hay errores en consola del navegador
- [ ] Web Vitals se capturan sin errores

### Testing Automatización
- [ ] Cron jobs se inicializan correctamente
- [ ] Logs muestran: "✅ Cron jobs de agregación de métricas configurados"
- [ ] Logs muestran: "✅ Cron job de evaluación de alertas configurado"

### Testing Base de Datos
- [ ] Todas las tablas existen
- [ ] Se están insertando datos
- [ ] Las consultas retornan datos esperados

---

## 📊 Generar Datos de Prueba

### Generar Métricas
```bash
# Hacer varias peticiones HTTP al backend
curl http://localhost:9998/health
curl http://localhost:9998/api/dashboard/vehicles
# etc.
```

### Generar Web Vitals
```bash
# Navegar por el frontend
# Los Web Vitals se capturan automáticamente
```

### Generar Logs
```bash
# Si ENABLE_DB_LOGGING=true, los logs se guardan automáticamente
# Hacer acciones en la aplicación
```

### Generar Alertas
```bash
# Esperar 5 minutos para que el cron job evalúe reglas
# O forzar ejecución manualmente
```

---

## 🎯 Resultado Esperado

Al completar el testing:

- ✅ **Backend:** Todos los endpoints funcionan correctamente
- ✅ **Frontend:** Dashboard carga y muestra datos
- ✅ **Base de Datos:** Datos se guardan y consultan correctamente
- ✅ **Automatización:** Cron jobs se ejecutan correctamente
- ✅ **Sin Errores:** No hay errores en logs ni consola

---

**Última actualización:** 2026-01-16
