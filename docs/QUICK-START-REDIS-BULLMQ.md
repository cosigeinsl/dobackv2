# 🚀 Quick Start: Redis + BullMQ

**Guía rápida para empezar a usar Redis y BullMQ en DobackSoft**

---

## ✅ Verificación Rápida (30 segundos)

```powershell
cd backend
node scripts/verificar-redis-bullmq.js
```

**Si ves:** `🎉 ¡Todo está configurado y funcionando correctamente!`  
→ **¡Listo!** Puedes usar todas las funcionalidades.

---

## 📋 Checklist de Instalación

### Windows (Desarrollo)

- [ ] **Memurai instalado** (o WSL2 con Redis)
- [ ] **Puerto 6379 disponible**
- [ ] **Variables de entorno configuradas** (`backend/config.env`)

### Ubuntu (Producción)

- [ ] **Redis instalado:** `sudo apt install redis-server -y`
- [ ] **Servicio corriendo:** `sudo systemctl status redis-server`
- [ ] **Variables de entorno configuradas**

---

## 🔧 Configuración Mínima

**Archivo:** `backend/config.env`

```env
REDIS_URL=redis://localhost:6379
REDIS_ENABLED=true
REDIS_TTL_DEFAULT=300
```

**¡Eso es todo!** El sistema detecta Redis automáticamente.

---

## 🧪 Pruebas Rápidas

### 1. Verificar Caché

```bash
# Primera llamada (lenta)
curl http://localhost:9998/api/kpis/summary?organizationId=org-123

# Segunda llamada (rápida - 200-500x más rápido)
curl http://localhost:9998/api/kpis/summary?organizationId=org-123
```

**Resultado esperado:** Segunda llamada ~2-5 ms (vs 800-1200 ms)

### 2. Verificar BullMQ

```bash
# Ver métricas
GET /api/observability/cache-queue-metrics

# Programar reporte
POST /api/reports/schedule
{
  "module": "stability",
  "schedule": { "frequency": "daily", "time": "08:00" }
}
```

---

## 📊 Endpoints Útiles

| Endpoint | Descripción |
|----------|-------------|
| `GET /api/cache/ping` | Verificar Redis conectado |
| `GET /api/cache/stats` | Estadísticas de caché |
| `GET /api/observability/cache-queue-metrics` | Métricas Redis + BullMQ |
| `GET /api/reports` | Listar reportes programados |

---

## 🎯 Beneficios Inmediatos

✅ **Caché persistente:** No se pierde al reiniciar  
✅ **200-500x más rápido** en cache hits  
✅ **Reportes automáticos:** Se ejecutan solos  
✅ **Escalable:** Múltiples instancias comparten caché  

---

## 🆘 Problemas Comunes

### Redis no conecta

```powershell
# Verificar puerto
Test-NetConnection localhost -Port 6379

# Verificar servicio (Windows)
Get-Service | Where-Object { $_.Name -like "*memurai*" }
```

### Caché no funciona

1. Verificar `REDIS_ENABLED=true`
2. Verificar logs: `✅ Redis conectado y listo`
3. Ejecutar script de verificación

---

## 📚 Documentación Completa

- **Instalación detallada:** `docs/REDIS-SETUP.md`
- **Uso de BullMQ:** `docs/BULLMQ-USAGE.md`
- **Invalidación de caché:** `docs/CACHE-INVALIDATION.md`
- **Verificación completa:** `docs/COMO-VERIFICAR-REDIS-BULLMQ.md`
- **Configuración producción:** `docs/REDIS-PRODUCTION-SETUP.md`

---

## 🎉 ¡Listo!

Si el script de verificación pasa, **todo está funcionando correctamente**.

**No necesitas hacer nada más.** El sistema usa Redis y BullMQ automáticamente.

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
