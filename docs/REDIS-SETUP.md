# Guía de Instalación de Redis

**Fecha:** 2026-01-13  
**Objetivo:** Instalar Redis en Windows (desarrollo) y Ubuntu (producción)

---

## Windows (Desarrollo/Testing)

### Opción A: Memurai (Recomendado)

**Memurai** es un port nativo de Redis para Windows, más fácil de instalar.

**Pasos:**

1. **Descargar Memurai:**
   - Visitar: https://www.memurai.com/
   - Descargar "Memurai Developer Edition" (gratis)

2. **Instalar:**
   - Ejecutar el instalador
   - Seguir el asistente de instalación
   - Memurai se iniciará automáticamente como servicio

3. **Verificar instalación:**
   ```powershell
   redis-cli ping
   # Debe responder: PONG
   ```

**Alternativa con Chocolatey:**
```powershell
choco install memurai-developer
```

### Opción B: WSL2 con Ubuntu

Si prefieres usar el entorno Linux completo:

1. **Instalar WSL2:**
   ```powershell
   wsl --install
   ```

2. **Reiniciar el sistema**

3. **Seguir instrucciones de Ubuntu** (ver sección Ubuntu más abajo)

---

## Ubuntu (Producción - VPS)

### Instalación Nativa

**Pasos:**

1. **Actualizar paquetes:**
   ```bash
   sudo apt update
   ```

2. **Instalar Redis:**
   ```bash
   sudo apt install redis-server -y
   ```

3. **Iniciar Redis:**
   ```bash
   sudo systemctl start redis-server
   ```

4. **Habilitar al inicio:**
   ```bash
   sudo systemctl enable redis-server
   ```

5. **Verificar estado:**
   ```bash
   sudo systemctl status redis-server
   ```

**Verificación rápida:**
```bash
redis-cli ping
# Debe responder: PONG
```

### Configuración de Seguridad (Producción)

**Recomendado para producción:**

1. **Editar configuración:**
   ```bash
   sudo nano /etc/redis/redis.conf
   ```

2. **Añadir contraseña:**
   - Buscar línea `# requirepass foobared`
   - Descomentar y cambiar:
   ```conf
   requirepass tu_password_seguro_aqui
   ```

3. **Configurar bind (solo localhost):**
   - Buscar línea `bind 127.0.0.1 ::1`
   - Asegurar que está descomentada:
   ```conf
   bind 127.0.0.1
   ```

4. **Deshabilitar comandos peligrosos (opcional):**
   ```conf
   rename-command FLUSHDB ""
   rename-command FLUSHALL ""
   rename-command CONFIG ""
   ```

5. **Reiniciar Redis:**
   ```bash
   sudo systemctl restart redis-server
   ```

6. **Verificar con contraseña:**
   ```bash
   redis-cli -a tu_password_seguro_aqui ping
   # Debe responder: PONG
   ```

---

## Configuración de Variables de Entorno

### Desarrollo (Windows)

**Archivo:** `backend/config.env`

```env
# Redis Configuration
REDIS_URL=redis://localhost:6379
REDIS_ENABLED=true
REDIS_TTL_DEFAULT=300
```

### Producción (Ubuntu)

**Archivo:** `backend/config.env`

**Si Redis tiene contraseña:**
```env
REDIS_URL=redis://:tu_password_seguro@localhost:6379
REDIS_ENABLED=true
REDIS_TTL_DEFAULT=300
```

**Si Redis NO tiene contraseña:**
```env
REDIS_URL=redis://localhost:6379
REDIS_ENABLED=true
REDIS_TTL_DEFAULT=300
```

---

## Verificación Final

### Test de Conexión

**Desde Node.js:**
```typescript
import { redisService } from './services/redisService';

async function testRedis() {
  await redisService.connect();
  await redisService.set('test', 'value', { ttl: 60 });
  const value = await redisService.get('test');
  console.log('Redis funcionando:', value === 'value');
  await redisService.disconnect();
}

testRedis();
```

**Desde terminal:**
```bash
# Windows (Memurai)
redis-cli ping

# Ubuntu
redis-cli ping
# O con contraseña:
redis-cli -a tu_password ping
```

---

## Solución de Problemas

### Redis no responde

**Windows:**
- Verificar que Memurai está corriendo: `Services` → Buscar "Memurai"
- Reiniciar servicio si es necesario

**Ubuntu:**
- Verificar estado: `sudo systemctl status redis-server`
- Ver logs: `sudo journalctl -u redis-server`
- Reiniciar: `sudo systemctl restart redis-server`

### Error de conexión

- Verificar que Redis está escuchando en el puerto correcto (6379)
- Verificar firewall no bloquea el puerto
- Verificar variables de entorno `REDIS_URL`

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
