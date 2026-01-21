# Cómo Verificar que Redis y BullMQ Están Funcionando

**Fecha:** 2026-01-13  
**Guía práctica para verificar la configuración**

---

## Método 1: Script de Verificación Automática (Recomendado)

### Ejecutar Script

```powershell
cd backend
node scripts/verificar-redis-bullmq.js
```

### Resultado Esperado

```
🔍 Verificando configuración de Redis y BullMQ...

1️⃣ Verificando conexión Redis básica...
   ✅ Redis conectado correctamente
   ✅ PING exitoso

2️⃣ Verificando operaciones Redis...
   ✅ SET funcionando
   ✅ GET funcionando
   ✅ DEL funcionando
   ✅ KEYS funcionando
   ✅ EXISTS funcionando
   ✅ TTL funcionando
   ✅ Todas las operaciones Redis funcionan correctamente

3️⃣ Verificando BullMQ...
   ✅ Conexión BullMQ establecida
   ✅ Cola de reportes accesible
   📊 Estadísticas de cola:
      - Waiting: 0
      - Active: 0
      - Completed: 0
      - Failed: 0
      - Delayed: 0
   ✅ Trabajo de prueba añadido
   ✅ Trabajo de prueba eliminado
   ✅ BullMQ funcionando correctamente

4️⃣ Verificando configuración...
   📋 Variables de entorno:
      - REDIS_URL: redis://localhost:6379
      - REDIS_ENABLED: true
      - REDIS_TTL_DEFAULT: 300 segundos
   ✅ Redis habilitado en configuración

📊 RESUMEN:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ Redis: Funcionando correctamente
✅ BullMQ: Funcionando correctamente
✅ Configuración: Correcta

🎉 ¡Todo está configurado y funcionando correctamente!
```

---

## Método 2: Verificar desde los Logs del Backend

### Al Iniciar el Backend

**Buscar en los logs:**

```
✅ Redis conectado y listo
✅ Redis conectado y listo para BullMQ
✅ Report worker iniciado y listo para procesar trabajos
```

**Si ves estos mensajes:** ✅ Todo está funcionando

**Si NO ves estos mensajes:**
- Busca: `Redis no disponible`
- Busca: `Error conectando a Redis`
- Verifica que Memurai esté corriendo

---

## Método 3: Verificar desde la API

### Endpoint de Métricas

**Request:**
```bash
GET /api/observability/cache-queue-metrics
Authorization: Bearer YOUR_TOKEN
```

**Response Esperada:**
```json
{
  "success": true,
  "data": {
    "redis": {
      "connected": true,
      "dbSize": 0,
      "usedMemory": "2.5M",
      "hitRate": "85.5%"
    },
    "queue": {
      "waiting": 0,
      "active": 0,
      "completed": 0,
      "failed": 0,
      "delayed": 0,
      "available": true
    },
    "kpiCache": {
      "entries": 0,
      "totalSize": 0
    }
  }
}
```

**Si `redis.connected: true`:** ✅ Redis funcionando  
**Si `queue.available: true`:** ✅ BullMQ funcionando

---

## Método 4: Verificar Caché Funcionando

### Test de Velocidad

**1. Primera llamada (sin caché):**
```bash
curl -w "\nTime: %{time_total}s\n" \
  -H "Authorization: Bearer TOKEN" \
  http://localhost:9998/api/kpis/summary?organizationId=org-123
```

**Resultado esperado:**
- Tiempo: ~800-1200 ms
- Header: `X-Cache: MISS`

**2. Segunda llamada (con caché):**
```bash
curl -w "\nTime: %{time_total}s\n" \
  -H "Authorization: Bearer TOKEN" \
  http://localhost:9998/api/kpis/summary?organizationId=org-123
```

**Resultado esperado:**
- Tiempo: ~2-5 ms (200-500x más rápido)
- Header: `X-Cache: HIT`

**Si la segunda llamada es rápida:** ✅ Caché funcionando

---

## Método 5: Verificar BullMQ Funcionando

### Programar un Reporte de Prueba

**Request:**
```bash
POST /api/reports/schedule
Authorization: Bearer YOUR_TOKEN
Content-Type: application/json

{
  "module": "stability",
  "template": "daily-summary",
  "schedule": {
    "frequency": "daily",
    "time": "08:00",
    "timezone": "Europe/Madrid"
  }
}
```

**Response Esperada:**
```json
{
  "success": true,
  "data": {
    "id": "report-job-id",
    "status": "pending"
  }
}
```

**Luego verificar métricas:**
```bash
GET /api/observability/cache-queue-metrics
```

**Si `queue.delayed > 0`:** ✅ BullMQ programó el trabajo

---

## Método 6: Verificar desde PowerShell

### Verificar Puerto

```powershell
Test-NetConnection -ComputerName localhost -Port 6379
```

**Debe mostrar:**
- `TcpTestSucceeded: True`

### Verificar Proceso Memurai

```powershell
Get-Process | Where-Object { $_.ProcessName -like "*memurai*" }
```

**Si hay procesos:** ✅ Memurai está corriendo

---

## Checklist de Verificación

### ✅ Redis

- [ ] Script de verificación pasa todas las pruebas
- [ ] Logs muestran "Redis conectado y listo"
- [ ] API `/api/observability/cache-queue-metrics` muestra `redis.connected: true`
- [ ] Puerto 6379 está abierto
- [ ] Operaciones básicas funcionan (SET, GET, DEL)

### ✅ BullMQ

- [ ] Script de verificación pasa todas las pruebas
- [ ] Logs muestran "Report worker iniciado"
- [ ] API muestra `queue.available: true`
- [ ] Se pueden programar reportes
- [ ] Estadísticas de cola son accesibles

### ✅ Caché

- [ ] Primera llamada es lenta (sin caché)
- [ ] Segunda llamada es rápida (con caché)
- [ ] Headers `X-Cache: HIT/MISS` funcionan
- [ ] Mejora de velocidad 200-500x

---

## Problemas Comunes

### Redis no conecta

**Síntomas:**
- Script falla en paso 1
- Logs muestran "Redis no disponible"
- API muestra `redis.connected: false`

**Solución:**
1. Verificar Memurai corriendo:
   ```powershell
   Get-Service | Where-Object { $_.Name -like "*memurai*" }
   ```
2. Iniciar Memurai si no está corriendo
3. Verificar puerto 6379:
   ```powershell
   Test-NetConnection localhost -Port 6379
   ```

### BullMQ no funciona

**Síntomas:**
- Script falla en paso 3
- API muestra `queue.available: false`
- No se pueden programar reportes

**Solución:**
1. Verificar que Redis esté conectado primero
2. Verificar variables de entorno:
   ```env
   REDIS_URL=redis://localhost:6379
   REDIS_ENABLED=true
   ```
3. Reiniciar backend

### Caché no mejora velocidad

**Síntomas:**
- Segunda llamada sigue siendo lenta
- Header `X-Cache: MISS` siempre

**Solución:**
1. Verificar que Redis esté conectado
2. Verificar que `REDIS_ENABLED=true`
3. Verificar logs para errores de caché

---

## Comandos Rápidos

### Verificar Todo

```powershell
# 1. Script completo
cd backend
node scripts/verificar-redis-bullmq.js

# 2. Verificar puerto
Test-NetConnection localhost -Port 6379

# 3. Verificar desde API (requiere token)
curl -H "Authorization: Bearer TOKEN" http://localhost:9998/api/observability/cache-queue-metrics
```

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
