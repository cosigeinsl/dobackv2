# 🔧 Configuración de GitHub Actions para Deploy Automático

Guía paso a paso para configurar el deploy automático de DobackSoft usando GitHub Actions.

---

## 📋 Paso 1: Preparar el Servidor Ubuntu

### **1.1 Instalar herramientas necesarias:**

```bash
# Conectar a tu VPS
ssh tu_usuario@TU_IP_VPS

# Actualizar sistema
sudo apt update && sudo apt upgrade -y

# Instalar herramientas básicas
sudo apt install -y git curl wget build-essential

# Instalar Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Instalar PostgreSQL
sudo apt install -y postgresql postgresql-contrib

# Instalar PM2 (gestor de procesos)
sudo npm install -g pm2

# Instalar Nginx
sudo apt install -y nginx
```

### **1.2 Crear usuario de deploy (recomendado):**

```bash
# Crear usuario
sudo adduser deploy
sudo usermod -aG sudo deploy

# Dar permisos para Nginx
sudo usermod -aG www-data deploy
```

### **1.3 Clonar repositorio (opcional, si no existe):**

```bash
# Como usuario deploy
su - deploy
cd /home/deploy
git clone https://github.com/TU_USUARIO/DobackSoft.git dobacksoft
cd dobacksoft
```

### **1.4 Copiar script de deploy:**

```bash
# Desde tu Windows, copiar el script al servidor
scp scripts/utils/deploy-server.sh.example deploy@TU_IP_VPS:/home/deploy/dobacksoft/deploy.sh

# En el servidor, hacer ejecutable
ssh deploy@TU_IP_VPS "chmod +x /home/deploy/dobacksoft/deploy.sh"
```

### **1.5 Configurar variables de entorno en el servidor:**

```bash
# En el servidor
nano /home/deploy/dobacksoft/.env
```

Añadir:

```env
NODE_ENV=production
DATABASE_URL=postgresql://usuario:password@localhost:5432/dobacksoft
JWT_SECRET=tu_secret_jwt_muy_seguro
PRODUCTION_API_URL=https://api.tudominio.com
PORT=9998
```

Proteger el archivo:

```bash
chmod 600 /home/deploy/dobacksoft/.env
```

---

## 📋 Paso 2: Configurar SSH en el Servidor

### **2.1 Generar clave SSH para GitHub Actions:**

En tu **máquina Windows**, generar una clave SSH específica para el deploy:

```powershell
# Generar clave SSH
ssh-keygen -t ed25519 -C "github-actions-deploy" -f C:\Users\TuUsuario\.ssh\github_actions_deploy

# NO usar contraseña (Enter cuando pregunte)
```

### **2.2 Copiar clave pública al servidor:**

```powershell
# Copiar la clave pública al servidor
type C:\Users\TuUsuario\.ssh\github_actions_deploy.pub | ssh deploy@TU_IP_VPS "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && chmod 700 ~/.ssh"
```

### **2.3 Probar conexión SSH:**

```powershell
# Probar conexión con la clave privada
ssh -i C:\Users\TuUsuario\.ssh\github_actions_deploy deploy@TU_IP_VPS

# Si funciona, salir
exit
```

---

## 📋 Paso 3: Configurar Secrets en GitHub

### **3.1 Acceder a Settings del repositorio:**

1. Ve a tu repositorio en GitHub
2. Click en **Settings**
3. En el menú lateral, click en **Secrets and variables** → **Actions**
4. Click en **New repository secret**

### **3.2 Añadir los siguientes secrets:**

#### **SSH_PRIVATE_KEY**
```
Nombre: SSH_PRIVATE_KEY
Valor: [Contenido completo de tu clave privada SSH]

Para obtener el valor:
En Windows PowerShell:
Get-Content C:\Users\TuUsuario\.ssh\github_actions_deploy | Set-Clipboard

Luego pegar en GitHub (incluye las líneas -----BEGIN y -----END)
```

#### **SSH_HOST**
```
Nombre: SSH_HOST
Valor: TU_IP_VPS
Ejemplo: 123.45.67.89
O si tienes dominio: api.tudominio.com
```

#### **SSH_USER**
```
Nombre: SSH_USER
Valor: deploy
```

#### **SSH_PORT** (opcional, por defecto 22)
```
Nombre: SSH_PORT
Valor: 22
```

#### **APP_DIR**
```
Nombre: APP_DIR
Valor: /home/deploy/dobacksoft
```

#### **PRODUCTION_API_URL**
```
Nombre: PRODUCTION_API_URL
Valor: https://api.tudominio.com
(Ajustar según tu configuración)
```

#### **BACKEND_URL**
```
Nombre: BACKEND_URL
Valor: https://api.tudominio.com
```

#### **FRONTEND_URL**
```
Nombre: FRONTEND_URL
Valor: https://tudominio.com
```

### **3.3 Verificar que todos los secrets están configurados:**

Deberías tener al menos estos 8 secrets:
- ✅ SSH_PRIVATE_KEY
- ✅ SSH_HOST
- ✅ SSH_USER
- ✅ APP_DIR
- ✅ PRODUCTION_API_URL
- ✅ BACKEND_URL
- ✅ FRONTEND_URL
- ✅ SSH_PORT (opcional)

---

## 📋 Paso 4: Activar el Workflow

### **4.1 El workflow ya está creado:**

El archivo `.github/workflows/deploy.yml` ya existe y está listo para usar.

### **4.2 Verificar que está activo:**

1. Ve a tu repositorio en GitHub
2. Click en la pestaña **Actions**
3. Deberías ver el workflow **"Deploy to Production"**
4. Si no aparece, haz un commit pequeño para activarlo:

```powershell
# En Windows
git add .github/workflows/deploy.yml
git commit -m "🚀 Activar deploy automático"
git push origin main
```

---

## 📋 Paso 5: Configurar Nginx (Reverse Proxy)

### **5.1 Crear configuración de Nginx:**

```bash
# En el servidor
sudo nano /etc/nginx/sites-available/dobacksoft
```

Contenido:

```nginx
server {
    listen 80;
    server_name tudominio.com www.tudominio.com;

    # Redirección a HTTPS (si tienes SSL)
    # return 301 https://$server_name$request_uri;

    # Frontend
    location / {
        root /var/www/html;
        try_files $uri $uri/ /index.html;
        
        # Cache para assets estáticos
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:9998;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Health check
    location /health {
        proxy_pass http://localhost:9998/api/health;
        access_log off;
    }
}
```

### **5.2 Activar configuración:**

```bash
# Crear enlace simbólico
sudo ln -s /etc/nginx/sites-available/dobacksoft /etc/nginx/sites-enabled/

# Eliminar configuración por defecto
sudo rm /etc/nginx/sites-enabled/default

# Verificar configuración
sudo nginx -t

# Reiniciar Nginx
sudo systemctl restart nginx
```

---

## 📋 Paso 6: Probar el Deploy

### **6.1 Hacer un cambio de prueba:**

```powershell
# En Windows
echo "# Test deploy" >> README.md
git add README.md
git commit -m "🧪 Test: Primer deploy automático"
git push origin main
```

### **6.2 Monitorear el deploy:**

1. Ve a GitHub → **Actions**
2. Verás el workflow ejecutándose
3. Click en el workflow para ver los logs en tiempo real
4. Espera a que termine (5-10 minutos)

### **6.3 Verificar que funcionó:**

```powershell
# Verificar Backend
curl https://api.tudominio.com/api/health

# Debería responder con: {"status":"ok"}

# Verificar Frontend
curl https://tudominio.com

# Debería devolver HTML del frontend
```

---

## ✅ Checklist de Configuración

Antes de considerar el setup completo, verifica:

### **Servidor:**
- [ ] Node.js 20.x instalado
- [ ] PostgreSQL instalado y configurado
- [ ] PM2 instalado
- [ ] Nginx instalado y configurado
- [ ] Usuario `deploy` creado
- [ ] Repositorio clonado en `/home/deploy/dobacksoft`
- [ ] Script `deploy.sh` copiado y ejecutable
- [ ] Archivo `.env` configurado con variables de producción
- [ ] Clave SSH pública añadida a `authorized_keys`

### **GitHub:**
- [ ] Secrets configurados (8 secrets mínimo)
- [ ] Workflow `.github/workflows/deploy.yml` existe
- [ ] Primer deploy ejecutado exitosamente

### **Nginx:**
- [ ] Configuración creada en `/etc/nginx/sites-available/dobacksoft`
- [ ] Enlace simbólico creado en `sites-enabled`
- [ ] `nginx -t` pasa sin errores
- [ ] Nginx reiniciado

---

## 🚨 Solución de Problemas

### **Error: "Permission denied (publickey)"**

**Solución:**
```bash
# Verificar que la clave pública está en el servidor
ssh deploy@TU_IP_VPS "cat ~/.ssh/authorized_keys"

# Verificar permisos
ssh deploy@TU_IP_VPS "chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys"
```

### **Error: "deploy.sh: No such file or directory"**

**Solución:**
```bash
# Copiar script de deploy
scp scripts/utils/deploy-server.sh.example deploy@TU_IP_VPS:/home/deploy/dobacksoft/deploy.sh

# Hacer ejecutable
ssh deploy@TU_IP_VPS "chmod +x /home/deploy/dobacksoft/deploy.sh"
```

### **Error: "npm: command not found"**

**Solución:**
```bash
# Verificar Node.js
ssh deploy@TU_IP_VPS "node --version"

# Si no está, instalar:
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

### **Error: "Connection refused" en health check**

**Solución:**
```bash
# Verificar que PM2 está corriendo
ssh deploy@TU_IP_VPS "pm2 list"

# Si no está corriendo, iniciar manualmente:
ssh deploy@TU_IP_VPS "cd /home/deploy/dobacksoft/backend && pm2 start npm --name dobacksoft-backend -- start"
```

---

## 🎯 Siguiente Paso

Una vez configurado todo, cada vez que hagas:

```powershell
git push origin main
```

GitHub Actions automáticamente:
1. ✅ Construirá el backend y frontend
2. ✅ Copiará los archivos al servidor
3. ✅ Ejecutará el script de deploy
4. ✅ Verificará que todo funciona

**¡Deploy automático configurado!** 🎉

