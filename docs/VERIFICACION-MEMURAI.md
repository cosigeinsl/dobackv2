# Verificación de Memurai (Redis para Windows)

**Fecha:** 2026-01-13  
**Estado:** Memurai instalado

---

## Verificación Rápida

### 1. Verificar Servicio

**PowerShell:**
```powershell
Get-Service | Where-Object { $_.Name -like "*memurai*" -or $_.DisplayName -like "*memurai*" }
```

**Debe mostrar:**
- Status: `Running`
- Name: `Memurai` o similar

### 2. Verificar Puerto

**PowerShell:**
```powershell
Test-NetConnection -ComputerName localhost -Port 6379
```

**Debe mostrar:**
- `TcpTestSucceeded: True`

### 3. Verificar desde Backend

**Al iniciar el backend, buscar en logs:**
```
✅ Redis conectado y listo
✅ Redis conectado y listo para BullMQ
✅ Report worker iniciado y listo para procesar trabajos
```

---

## Ubicación de Memurai

Memurai normalmente instala `redis-cli` en:
- `C:\Program Files\Memurai\redis-cli.exe`
- O en la ruta de instalación de Memurai

**Para usar redis-cli:**
```powershell
& "C:\Program Files\Memurai\redis-cli.exe" ping
```

**Debe responder:** `PONG`

---

## Configuración Actual

**Variables de entorno (`backend/config.env`):**
```env
REDIS_URL=redis://localhost:6379
REDIS_ENABLED=true
REDIS_TTL_DEFAULT=300
```

**Puerto por defecto:** `6379`

---

## Solución de Problemas

### Servicio no está corriendo

```powershell
# Iniciar servicio
Start-Service Memurai

# O desde Services (services.msc)
# Buscar "Memurai" y hacer clic en "Start"
```

### Puerto no disponible

```powershell
# Verificar qué está usando el puerto 6379
Get-NetTCPConnection -LocalPort 6379

# Si Memurai no está corriendo, iniciarlo
Start-Service Memurai
```

### Backend no se conecta

1. **Verificar servicio:**
   ```powershell
   Get-Service Memurai
   ```

2. **Verificar puerto:**
   ```powershell
   Test-NetConnection localhost -Port 6379
   ```

3. **Verificar logs del backend:**
   - Buscar: "Redis conectado"
   - O: "Redis no disponible"

4. **Verificar variables de entorno:**
   - `REDIS_URL=redis://localhost:6379`
   - `REDIS_ENABLED=true`

---

## Prueba de Conexión desde Node.js

**Crear archivo de prueba:** `test-redis.js`

```javascript
const Redis = require('ioredis');

const redis = new Redis('redis://localhost:6379');

redis.ping()
  .then(result => {
    console.log('✅ Redis conectado:', result);
    redis.quit();
  })
  .catch(error => {
    console.error('❌ Error conectando a Redis:', error.message);
    process.exit(1);
  });
```

**Ejecutar:**
```powershell
cd backend
node test-redis.js
```

**Debe mostrar:** `✅ Redis conectado: PONG`

---

## Estado Actual

✅ **Memurai instalado**  
⏳ **Verificando conexión...**

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
