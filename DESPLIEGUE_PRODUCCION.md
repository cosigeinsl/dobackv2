# 🚀 Despliegue en Producción (Ubuntu VPS)

## 📋 Arquitectura Final

```
                    Internet
                       |
                   [Nginx]
                       |
          doback.tudominio.com
                       |
                  [Frontend]
                (Puerto 5173)
          /login → /dashboard
          /login-visor → /visor
                       |
                  [Backend API]
                  (Puerto 9998)
                       |
                [PostgreSQL]
```

## 🛠️ Instalación Inicial

### 1. Instalar Node.js en Ubuntu

```bash
# Instalar Node.js 18.x (LTS)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Verificar instalación
node --version
npm --version
```

### 2. Instalar PM2 (Gestor de Procesos)

```bash
sudo npm install -g pm2

# Verificar instalación
pm2 --version
```

### 3. Instalar Nginx

```bash
sudo apt update
sudo apt install nginx

# Verificar instalación
nginx -v
```

### 4. Instalar Certbot (SSL)

```bash
sudo apt install certbot python3-certbot-nginx
```

## 📦 Desplegar DobackSoft

### 1. Copiar Proyecto al Servidor

```bash
# Desde tu máquina local
rsync -avz --exclude 'node_modules' --exclude 'dist' \
  DobackSoft/ usuario@tu-vps:/home/usuario/DobackSoft/
```

### 2. Instalar Dependencias

```bash
# En el servidor
cd /home/usuario/DobackSoft

# Backend
cd backend
npm install
npm run build
cd ..

# Frontend
cd frontend
npm install --legacy-peer-deps
npm run build
cd ..
```

### 3. Configurar Variables de Entorno

**`backend/.env`:**
```env
NODE_ENV=production
PORT=9998
DATABASE_URL=postgresql://usuario:password@localhost:5432/dobacksoft
JWT_SECRET=tu-secret-super-secreto-cambiar-en-produccion
JWT_REFRESH_SECRET=tu-refresh-secret-super-secreto
```

**`frontend/.env`:**
```env
VITE_API_URL=https://doback.tudominio.com/api
```

## 🔧 Configurar PM2

### Crear `ecosystem.config.js` en la raíz

```javascript
module.exports = {
  apps: [
    // Backend
    {
      name: 'dobacksoft-backend',
      cwd: '/home/usuario/DobackSoft/backend',
      script: 'npm',
      args: 'run start',
      env: {
        NODE_ENV: 'production',
        PORT: 9998
      },
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      error_file: '/home/usuario/DobackSoft/logs/backend-error.log',
      out_file: '/home/usuario/DobackSoft/logs/backend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z'
    },
    
    // Frontend (modo preview)
    {
      name: 'dobacksoft-frontend',
      cwd: '/home/usuario/DobackSoft/frontend',
      script: 'npm',
      args: 'run preview',
      env: {
        NODE_ENV: 'production',
        PORT: 5173
      },
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      error_file: '/home/usuario/DobackSoft/logs/frontend-error.log',
      out_file: '/home/usuario/DobackSoft/logs/frontend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z'
    }
  ]
};
```

### Iniciar Servicios con PM2

```bash
# Crear directorio de logs
mkdir -p /home/usuario/DobackSoft/logs

# Iniciar todos los servicios
pm2 start ecosystem.config.js

# Ver estado
pm2 status

# Ver logs en tiempo real
pm2 logs

# Guardar configuración para autostart
pm2 save
pm2 startup

# Copiar y ejecutar el comando que te muestre
```

### Comandos Útiles PM2

```bash
# Ver logs de un servicio específico
pm2 logs dobacksoft-backend
pm2 logs dobacksoft-frontend

# Reiniciar servicios
pm2 restart dobacksoft-backend
pm2 restart all

# Detener servicios
pm2 stop dobacksoft-backend
pm2 stop all

# Eliminar servicios
pm2 delete dobacksoft-backend
pm2 delete all

# Ver uso de recursos
pm2 monit
```

## 🌐 Configurar Nginx

### Crear configuración en `/etc/nginx/sites-available/dobacksoft`

```nginx
# Backend upstream
upstream backend_api {
    server 127.0.0.1:9998;
    keepalive 64;
}

# Frontend upstream
upstream frontend_app {
    server 127.0.0.1:5173;
}

# Servidor para DobackSoft
server {
    listen 80;
    server_name doback.tudominio.com;
    
    # Redirigir HTTP a HTTPS (después de configurar SSL)
    # return 301 https://$server_name$request_uri;
    
    # Frontend (SPA - todas las rutas al frontend)
    location / {
        proxy_pass http://frontend_app;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        
        # SPA: todas las rutas no existentes van al index.html
        try_files $uri $uri/ /index.html;
    }
    
    # API Backend
    location /api {
        proxy_pass http://backend_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Timeouts largos para operaciones de procesamiento
        proxy_connect_timeout 300s;
        proxy_send_timeout 300s;
        proxy_read_timeout 300s;
    }
    
    # WebSockets
    location /ws {
        proxy_pass http://backend_api;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### Habilitar el sitio

```bash
# Crear enlace simbólico
sudo ln -s /etc/nginx/sites-available/dobacksoft /etc/nginx/sites-enabled/

# Eliminar sitio por defecto si existe
sudo rm /etc/nginx/sites-enabled/default

# Verificar configuración
sudo nginx -t

# Recargar Nginx
sudo systemctl reload nginx

# Verificar estado
sudo systemctl status nginx
```

## 🔒 Configurar SSL con Let's Encrypt

```bash
# Obtener certificados SSL
sudo certbot --nginx -d doback.tudominio.com

# Certbot configurará automáticamente HTTPS y redirección HTTP→HTTPS

# Verificar auto-renovación
sudo certbot renew --dry-run
```

## 🔥 Configurar Firewall

```bash
# Permitir SSH, HTTP y HTTPS
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# Bloquear acceso directo a puertos internos desde fuera
# (solo Nginx puede acceder)
sudo ufw deny 9998
sudo ufw deny 5173

# Habilitar firewall
sudo ufw enable
sudo ufw status
```

## ✅ Verificación Final

```bash
# Ver servicios PM2
pm2 status

# Ver logs
pm2 logs --lines 50

# Ver Nginx
sudo systemctl status nginx

# Probar desde navegador
# https://doback.tudominio.com
# https://visor.tudominio.com
```

## 🔄 Actualizaciones

```bash
# En tu máquina local, sincronizar cambios
rsync -avz --exclude 'node_modules' --exclude 'dist' \
  DobackSoft/ usuario@tu-vps:/home/usuario/DobackSoft/

# En el servidor
cd /home/usuario/DobackSoft

# Rebuilds
cd backend && npm run build && cd ..
cd frontend && npm run build && cd ..

# Reiniciar servicios
pm2 restart all

# Verificar
pm2 logs --lines 20
```

## 📊 Monitoreo

```bash
# Ver uso de recursos en tiempo real
pm2 monit

# Ver métricas
pm2 show dobacksoft-backend

# Logs con filtrado
pm2 logs --lines 100 | grep ERROR
```

## 🆘 Troubleshooting

### Backend no inicia
```bash
# Ver logs detallados
pm2 logs dobacksoft-backend --lines 100

# Verificar puerto
sudo netstat -tulpn | grep 9998

# Verificar variables de entorno
pm2 env 0
```

### Frontend no carga
```bash
# Verificar que el build existe
ls -la frontend/dist/

# Rebuild si es necesario
cd frontend && npm run build && cd ..

# Reiniciar
pm2 restart dobacksoft-frontend
```

### Nginx 502 Bad Gateway
```bash
# Verificar que PM2 esté corriendo
pm2 status

# Ver logs de Nginx
sudo tail -f /var/log/nginx/error.log

# Verificar conectividad interna
curl http://localhost:9998/health
curl http://localhost:5173
```

## 🎯 Conclusión

Con esta configuración tienes:
- ✅ **1 Backend** + **1 Frontend** (con rutas `/login` y `/login-visor`)
- ✅ **PM2** gestionando procesos con autostart
- ✅ **Nginx** como reverse proxy
- ✅ **SSL** con Let's Encrypt
- ✅ **Firewall** protegiendo puertos internos
- ✅ **Logs** centralizados
- ✅ **Autostart** en reinicio del servidor
- ✅ **Sin duplicar código** - todo en el mismo frontend
