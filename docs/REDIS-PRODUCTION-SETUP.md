# Configuración de Redis en Producción

**Fecha:** 2026-01-13  
**Objetivo:** Guía completa para configurar Redis en producción (Ubuntu VPS)

---

## Instalación

### 1. Instalar Redis

```bash
sudo apt update
sudo apt install redis-server -y
```

### 2. Iniciar y Habilitar

```bash
sudo systemctl start redis-server
sudo systemctl enable redis-server
```

### 3. Verificar Instalación

```bash
sudo systemctl status redis-server
redis-cli ping
# Debe responder: PONG
```

---

## Configuración de Seguridad

### 1. Editar Configuración

```bash
sudo nano /etc/redis/redis.conf
```

### 2. Cambios Recomendados

#### A. Bind a Localhost (o IP Privada)

```conf
# Solo escuchar en localhost (más seguro)
bind 127.0.0.1

# O si necesitas acceso desde otra máquina en la red privada:
# bind 127.0.0.1 10.0.0.5
```

#### B. Añadir Contraseña

```conf
# Buscar línea: # requirepass foobared
# Descomentar y cambiar:
requirepass tu_password_seguro_aqui_minimo_32_caracteres
```

**Generar contraseña segura:**
```bash
openssl rand -base64 32
```

#### C. Deshabilitar Comandos Peligrosos

```conf
# Deshabilitar FLUSHDB y FLUSHALL
rename-command FLUSHDB ""
rename-command FLUSHALL ""

# Deshabilitar CONFIG (opcional, más seguro)
rename-command CONFIG ""
```

#### D. Configurar Persistencia

```conf
# Habilitar RDB (snapshots)
save 900 1      # Guardar si al menos 1 clave cambió en 900 segundos
save 300 10     # Guardar si al menos 10 claves cambiaron en 300 segundos
save 60 10000   # Guardar si al menos 10000 claves cambiaron en 60 segundos

# O habilitar AOF (append-only file) - más seguro pero más lento
appendonly yes
appendfsync everysec
```

### 3. Reiniciar Redis

```bash
sudo systemctl restart redis-server
```

### 4. Verificar con Contraseña

```bash
redis-cli -a tu_password_seguro_aqui ping
# Debe responder: PONG
```

---

## Configuración de Firewall

### UFW (Ubuntu Firewall)

```bash
# Si Redis solo necesita acceso local (recomendado):
# No hacer nada, Redis solo escucha en localhost

# Si necesitas acceso desde otra máquina:
sudo ufw allow from 10.0.0.0/8 to any port 6379
# Reemplazar 10.0.0.0/8 con tu red privada
```

---

## Configuración de Variables de Entorno

### Backend

**Archivo:** `backend/config.env`

```env
# Redis Configuration
REDIS_URL=redis://:tu_password_seguro@localhost:6379
REDIS_ENABLED=true
REDIS_TTL_DEFAULT=300
```

**Nota:** Si Redis NO tiene contraseña:
```env
REDIS_URL=redis://localhost:6379
```

---

## Configuración de Persistencia

### Opción A: RDB (Snapshots) - Recomendado para Producción

**Ventajas:**
- Más rápido
- Menor uso de disco
- Bueno para backups

**Configuración:**
```conf
# En /etc/redis/redis.conf
save 900 1
save 300 10
save 60 10000
```

### Opción B: AOF (Append-Only File) - Más Seguro

**Ventajas:**
- No se pierden datos (cada comando se guarda)
- Más seguro

**Desventajas:**
- Más lento
- Más uso de disco

**Configuración:**
```conf
# En /etc/redis/redis.conf
appendonly yes
appendfsync everysec
```

### Opción C: Ambos (Recomendado)

```conf
# RDB para backups rápidos
save 900 1
save 300 10
save 60 10000

# AOF para seguridad
appendonly yes
appendfsync everysec
```

---

## Backup Automático

### Script de Backup

**Crear:** `/usr/local/bin/redis-backup.sh`

```bash
#!/bin/bash
BACKUP_DIR="/var/backups/redis"
DATE=$(date +%Y%m%d_%H%M%S)
REDIS_PASSWORD="tu_password_seguro"

mkdir -p $BACKUP_DIR

# Backup RDB
if [ -f /var/lib/redis/dump.rdb ]; then
    cp /var/lib/redis/dump.rdb $BACKUP_DIR/dump_$DATE.rdb
fi

# Backup AOF
if [ -f /var/lib/redis/appendonly.aof ]; then
    cp /var/lib/redis/appendonly.aof $BACKUP_DIR/appendonly_$DATE.aof
fi

# Mantener solo últimos 7 días
find $BACKUP_DIR -name "*.rdb" -mtime +7 -delete
find $BACKUP_DIR -name "*.aof" -mtime +7 -delete

echo "Backup completado: $DATE"
```

**Hacer ejecutable:**
```bash
sudo chmod +x /usr/local/bin/redis-backup.sh
```

### Cron Job para Backup Diario

```bash
sudo crontab -e
```

**Añadir:**
```
# Backup de Redis diario a las 02:00
0 2 * * * /usr/local/bin/redis-backup.sh >> /var/log/redis-backup.log 2>&1
```

---

## Monitoreo

### Redis CLI

```bash
# Ver información del servidor
redis-cli -a tu_password info

# Ver estadísticas
redis-cli -a tu_password info stats

# Ver memoria
redis-cli -a tu_password info memory

# Ver claves
redis-cli -a tu_password keys "*"
```

### Monitoreo en Tiempo Real

```bash
redis-cli -a tu_password monitor
```

### RedisInsight (Opcional)

**Instalar RedisInsight:**
- Descargar desde: https://redis.com/redis-enterprise/redis-insight/
- Instalar en máquina local
- Conectar a Redis del servidor (requiere configuración de red)

---

## Optimización de Rendimiento

### Configuración de Memoria

```conf
# En /etc/redis/redis.conf

# Límite de memoria (ajustar según RAM disponible)
maxmemory 2gb

# Política de evicción cuando se alcanza el límite
maxmemory-policy allkeys-lru
```

**Políticas disponibles:**
- `noeviction`: No evictar (error si se llena)
- `allkeys-lru`: Evictar claves menos usadas recientemente
- `volatile-lru`: Evictar solo claves con TTL, menos usadas
- `allkeys-random`: Evictar claves aleatorias
- `volatile-random`: Evictar claves aleatorias con TTL
- `volatile-ttl`: Evictar claves con TTL más corto

### Configuración de Red

```conf
# Timeout de conexión
timeout 300

# Máximo de clientes
maxclients 10000
```

---

## Seguridad Adicional

### 1. Cambiar Puerto (Opcional)

```conf
# En /etc/redis/redis.conf
port 6380
```

**Actualizar variables de entorno:**
```env
REDIS_URL=redis://:password@localhost:6380
```

### 2. Deshabilitar Comandos Peligrosos

```conf
# Ya configurado arriba
rename-command FLUSHDB ""
rename-command FLUSHALL ""
rename-command CONFIG ""
```

### 3. Logs de Acceso

```conf
# En /etc/redis/redis.conf
loglevel notice
logfile /var/log/redis/redis-server.log
```

---

## Verificación Final

### Checklist

- [ ] Redis instalado y corriendo
- [ ] Contraseña configurada
- [ ] Bind a localhost configurado
- [ ] Comandos peligrosos deshabilitados
- [ ] Persistencia configurada (RDB o AOF)
- [ ] Backup automático configurado
- [ ] Variables de entorno configuradas
- [ ] Firewall configurado (si aplica)
- [ ] Monitoreo configurado

### Test de Conexión

```bash
# Desde el servidor
redis-cli -a tu_password ping
# Debe responder: PONG

# Desde la aplicación
# Verificar logs del backend: "✅ Redis conectado y listo"
```

---

## Solución de Problemas

### Redis no inicia

```bash
# Ver logs
sudo journalctl -u redis-server -n 50

# Verificar configuración
sudo redis-server /etc/redis/redis.conf --test-memory 1
```

### Error de conexión desde aplicación

1. **Verificar Redis corriendo:**
   ```bash
   sudo systemctl status redis-server
   ```

2. **Verificar contraseña:**
   ```bash
   redis-cli -a tu_password ping
   ```

3. **Verificar variables de entorno:**
   ```bash
   # En el backend
   echo $REDIS_URL
   ```

### Alto uso de memoria

1. **Ver uso actual:**
   ```bash
   redis-cli -a tu_password info memory
   ```

2. **Configurar límite:**
   ```conf
   maxmemory 2gb
   maxmemory-policy allkeys-lru
   ```

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
