# 🚀 Guía de Despliegue: Windows → Ubuntu VPS (Producción)

Esta guía detalla **todas las formas** de desplegar DobackSoft desde tu máquina Windows a un VPS Ubuntu en producción.

---

## 🎯 ¿Qué Método Elegir?

| Situación | Método Recomendado | Script Disponible |
|-----------|-------------------|-------------------|
| **Producción estable, despliegues frecuentes** | GitHub Actions | Automático al hacer `git push` |
| **Deploy rápido para pruebas** | SSH/SCP Manual | `scripts/utils/deploy-ssh.ps1` |
| **Servidor con acceso Git directo** | Git Pull | `scripts/utils/deploy-git-pull.ps1` |
| **Ambiente aislado con Docker** | Docker Compose | `scripts/utils/deploy-docker.ps1` |
| **Archivos grandes, transferencia eficiente** | Rsync | Requiere WSL2/Git Bash |

**⭐ Recomendación general:** Empieza con **GitHub Actions** para automatización, usa **SSH/SCP Manual** para pruebas rápidas.

---

## 📋 Índice

1. [GitHub Actions (CI/CD Automático)](#1-github-actions-cicd-automático) ⭐ **RECOMENDADO**
2. [SSH/SCP Manual](#2-sshscp-manual)
3. [Git Pull Directo en Servidor](#3-git-pull-directo-en-servidor)
4. [Docker Compose](#4-docker-compose)
5. [Rsync](#5-rsync)
6. [Comparación de Métodos](#comparación-de-métodos)

---

## 🔧 Requisitos Previos

### **En tu VPS Ubuntu:**

```bash
# Actualizar sistema
sudo apt update && sudo apt upgrade -y

# Instalar herramientas básicas
sudo apt install -y git curl wget build-essential

# Instalar Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Instalar PostgreSQL
sudo apt install -y postgresql postgresql-contrib

# Instalar Docker (si usas Docker)
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Instalar Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Instalar PM2 (gestor de procesos)
sudo npm install -g pm2

# Instalar Nginx (para servir frontend)
sudo apt install -y nginx
```

### **Configurar acceso SSH:**

```bash
# En tu VPS, crear usuario de deploy (opcional pero recomendado)
sudo adduser deploy
sudo usermod -aG docker,sudo deploy

# Configurar SSH key (en tu Windows)
# Generar clave SSH si no tienes:
ssh-keygen -t ed25519 -C "tu-email@ejemplo.com"

# Copiar clave pública al servidor:
scp C:\Users\TuUsuario\.ssh\id_ed25519.pub deploy@TU_IP_VPS:~/.ssh/authorized_keys
```

---

## 1️⃣ GitHub Actions (CI/CD Automático) ⭐ **RECOMENDADO**

### **Ventajas:**
- ✅ Deploy automático al hacer push
- ✅ Build verificado antes de deployar
- ✅ Rollback automático en caso de error
- ✅ Sin intervención manual
- ✅ Historial de deploys en GitHub

### **Configuración:**

#### **1. Activar workflow de deploy:**

```powershell
# En Windows, renombrar el ejemplo:
cd .github\workflows
Rename-Item deploy.yml.example deploy.yml
```

#### **2. Configurar Secrets en GitHub:**

1. Ve a tu repositorio en GitHub
2. **Settings** → **Secrets and variables** → **Actions**
3. Click **"New repository secret"**
4. Añade estos secrets:

```
SSH_PRIVATE_KEY          → Tu clave privada SSH completa
SSH_HOST                 → IP o dominio del VPS (ej: 123.45.67.89)
SSH_USER                 → Usuario del VPS (ej: deploy)
SSH_PORT                 → Puerto SSH (ej: 22)
PRODUCTION_API_URL       → https://api.tudominio.com
BACKEND_URL              → https://api.tudominio.com
FRONTEND_URL             → https://tudominio.com
DATABASE_URL             → postgresql://user:pass@localhost:5432/dobacksoft
JWT_SECRET               → Tu secret JWT
NODE_ENV                 → production
```

#### **3. Crear script de deploy en el servidor:**

Usa el script de ejemplo que ya existe en el proyecto:

```bash
# Copiar desde Windows al servidor:
scp scripts/utils/deploy-server.sh.example deploy@TU_IP_VPS:/home/deploy/dobacksoft/deploy.sh

# En el servidor, hacer ejecutable:
ssh deploy@TU_IP_VPS "chmod +x /home/deploy/dobacksoft/deploy.sh"
```

O crear manualmente basándote en el ejemplo. El script incluye:

```bash
#!/bin/bash
set -e

echo "🚀 Iniciando deploy de DobackSoft..."

# Variables
APP_DIR="/home/deploy/dobacksoft"
BACKEND_DIR="$APP_DIR/backend"
FRONTEND_DIR="$APP_DIR/frontend"
LOG_DIR="$APP_DIR/logs"

# Crear directorios
mkdir -p $LOG_DIR

# Backend
echo "📦 Actualizando Backend..."
cd $BACKEND_DIR
npm ci --only=production
npx prisma generate
npx prisma migrate deploy

# Reiniciar con PM2
echo "🔄 Reiniciando Backend..."
pm2 restart dobacksoft-backend || pm2 start npm --name "dobacksoft-backend" -- start

# Frontend
echo "🎨 Actualizando Frontend..."
cd $FRONTEND_DIR
npm ci
npm run build

# Copiar a Nginx
echo "📤 Copiando Frontend a Nginx..."
sudo cp -r dist/* /var/www/html/

# Reiniciar Nginx
sudo systemctl restart nginx

echo "✅ Deploy completado exitosamente!"
pm2 list
```

Hacer ejecutable:

```bash
chmod +x deploy.sh
```

#### **4. Configurar GitHub Actions workflow:**

Editar `.github/workflows/deploy.yml` con:

```yaml
name: Deploy to Production

on:
  push:
    branches: [ main ]
  workflow_dispatch:

concurrency:
  group: production-deploy
  cancel-in-progress: false

jobs:
  build:
    name: 🏗️ Build
    runs-on: ubuntu-latest
    
    steps:
    - name: 📥 Checkout código
      uses: actions/checkout@v4
      
    - name: 🟢 Setup Node.js
      uses: actions/setup-node@v4
      with:
        node-version: '20'
        cache: 'npm'
        
    - name: 📦 Instalar dependencias Backend
      working-directory: ./backend
      run: npm ci
      
    - name: 📦 Instalar dependencias Frontend
      working-directory: ./frontend
      run: npm ci
      
    - name: 🏗️ Build Frontend
      working-directory: ./frontend
      run: npm run build
      env:
        VITE_API_URL: ${{ secrets.PRODUCTION_API_URL }}
        
    - name: 📦 Subir artefacto
      uses: actions/upload-artifact@v4
      with:
        name: production-build
        path: |
          frontend/dist/
          backend/

  deploy:
    name: 🚀 Deploy a Producción
    runs-on: ubuntu-latest
    needs: build
    environment:
      name: production
      url: ${{ secrets.FRONTEND_URL }}
    
    steps:
    - name: 📥 Descargar artefacto
      uses: actions/download-artifact@v4
      with:
        name: production-build
        
    - name: 🔐 Configurar SSH
      run: |
        mkdir -p ~/.ssh
        echo "${{ secrets.SSH_PRIVATE_KEY }}" > ~/.ssh/id_ed25519
        chmod 600 ~/.ssh/id_ed25519
        ssh-keyscan -H ${{ secrets.SSH_HOST }} >> ~/.ssh/known_hosts
        
    - name: 📤 Copiar archivos al servidor
      run: |
        scp -r backend/* ${{ secrets.SSH_USER }}@${{ secrets.SSH_HOST }}:/home/deploy/dobacksoft/backend/
        scp -r frontend/dist/* ${{ secrets.SSH_USER }}@${{ secrets.SSH_HOST }}:/home/deploy/dobacksoft/frontend/dist/
        
    - name: 🚀 Ejecutar deploy en servidor
      run: |
        ssh ${{ secrets.SSH_USER }}@${{ secrets.SSH_HOST }} "cd /home/deploy/dobacksoft && ./deploy.sh"
        
    - name: ✅ Verificar deploy
      run: |
        sleep 10
        curl -f ${{ secrets.BACKEND_URL }}/api/health || exit 1
        curl -f ${{ secrets.FRONTEND_URL }} || exit 1
```

#### **5. Usar:**

```powershell
# En Windows, simplemente hacer push:
git add .
git commit -m "🚀 Deploy: Nueva funcionalidad"
git push origin main

# GitHub Actions hará el resto automáticamente
```

---

## 2️⃣ SSH/SCP Manual

### **Ventajas:**
- ✅ Control total del proceso
- ✅ Útil para deploys rápidos
- ✅ No requiere configuración previa

### **Desventajas:**
- ❌ Manual, propenso a errores
- ❌ No hay rollback automático
- ❌ Debes recordar todos los pasos

### **Script de deploy para Windows:**

Ya existe un script listo para usar: `scripts/utils/deploy-ssh.ps1`

### **Usar:**

```powershell
# Desde la raíz del proyecto
.\scripts\utils\deploy-ssh.ps1 -SSH_HOST "123.45.67.89"

# Con parámetros personalizados
.\scripts\utils\deploy-ssh.ps1 -SSH_USER "mi_usuario" -SSH_HOST "mi-servidor.com" -SSH_PORT 2222

# Omitir build de frontend (si ya lo hiciste antes)
.\scripts\utils\deploy-ssh.ps1 -SSH_HOST "123.45.67.89" -SkipBuild
```

---

## 3️⃣ Git Pull Directo en Servidor

### **Ventajas:**
- ✅ Simple y rápido
- ✅ No requiere copiar archivos manualmente
- ✅ El servidor siempre tiene el código actualizado

### **Desventajas:**
- ❌ Requiere acceso SSH al servidor
- ❌ Debes confiar en el servidor con acceso al repo

### **Configuración:**

#### **1. Clonar repositorio en el servidor:**

```bash
# En tu VPS Ubuntu
cd /home/deploy
git clone https://github.com/TU_USUARIO/DobackSoft.git dobacksoft
cd dobacksoft
```

#### **2. Configurar SSH key en GitHub:**

```bash
# Generar clave SSH en el servidor
ssh-keygen -t ed25519 -C "servidor@produccion"

# Mostrar clave pública
cat ~/.ssh/id_ed25519.pub

# Copiar y añadir en GitHub → Settings → SSH Keys
```

#### **3. Crear script de deploy:**

```bash
nano /home/deploy/dobacksoft/deploy.sh
```

Contenido:

```bash
#!/bin/bash
set -e

echo "🚀 Iniciando deploy..."

cd /home/deploy/dobacksoft

# Pull del repositorio
echo "📥 Actualizando código desde GitHub..."
git pull origin main

# Backend
echo "📦 Configurando Backend..."
cd backend
npm ci --only=production
npx prisma generate
npx prisma migrate deploy
cd ..

# Reiniciar Backend con PM2
echo "🔄 Reiniciando Backend..."
pm2 restart dobacksoft-backend || pm2 start npm --name "dobacksoft-backend" --cwd ./backend -- start

# Frontend
echo "🎨 Construyendo Frontend..."
cd frontend
npm ci
npm run build
cd ..

# Copiar a Nginx
echo "📤 Actualizando Nginx..."
sudo cp -r frontend/dist/* /var/www/html/
sudo systemctl restart nginx

echo "✅ Deploy completado!"
pm2 list
```

#### **4. Ejecutar deploy desde Windows:**

```powershell
# Conectar al servidor y ejecutar
ssh deploy@TU_IP_VPS "cd /home/deploy/dobacksoft && ./deploy.sh"
```

O usar el script listo que ya existe:

```powershell
# Desde la raíz del proyecto
.\scripts\utils\deploy-git-pull.ps1 -SSH_HOST "123.45.67.89"

# Con parámetros personalizados
.\scripts\utils\deploy-git-pull.ps1 -SSH_USER "mi_usuario" -SSH_HOST "mi-servidor.com" -BRANCH "main"
```

---

## 4️⃣ Docker Compose

### **Ventajas:**
- ✅ Ambiente idéntico a producción
- ✅ Fácil rollback (volver a imagen anterior)
- ✅ Aislamiento de dependencias
- ✅ Escalabilidad fácil

### **Desventajas:**
- ❌ Requiere Docker instalado
- ❌ Configuración más compleja inicialmente

### **Configuración:**

#### **1. Crear docker-compose para producción:**

Ya existe `config/development/docker-compose.prod.yml`, adaptarlo o crear uno nuevo:

```bash
# En servidor
nano /home/deploy/dobacksoft/docker-compose.prod.yml
```

#### **2. Script de deploy con Docker:**

```bash
#!/bin/bash
set -e

echo "🐳 Deploy con Docker Compose..."

cd /home/deploy/dobacksoft

# Pull del código
git pull origin main

# Construir imágenes
echo "🏗️ Construyendo imágenes Docker..."
docker-compose -f docker-compose.prod.yml build

# Parar servicios actuales
echo "🛑 Deteniendo servicios..."
docker-compose -f docker-compose.prod.yml down

# Iniciar servicios nuevos
echo "🚀 Iniciando servicios..."
docker-compose -f docker-compose.prod.yml up -d

# Ejecutar migraciones
echo "🗄️ Ejecutando migraciones..."
docker-compose -f docker-compose.prod.yml exec -T backend npx prisma migrate deploy

# Verificar
echo "✅ Verificando servicios..."
docker-compose -f docker-compose.prod.yml ps
```

#### **3. Deploy desde Windows:**

Usa el script listo que ya existe:

```powershell
# Desde la raíz del proyecto
.\scripts\utils\deploy-docker.ps1 -SSH_HOST "123.45.67.89"

# El script copiará docker-compose.prod.yml automáticamente y ejecutará el deploy
```

---

## 5️⃣ Rsync

### **Ventajas:**
- ✅ Transferencia eficiente (solo cambios)
- ✅ Útil para archivos grandes
- ✅ Puede excluir archivos innecesarios

### **Desventajas:**
- ❌ Requiere configuración
- ❌ No incluye build automático

### **Script de deploy con Rsync:**

Nota: Rsync requiere WSL2, Git Bash o Cygwin en Windows. Si prefieres usar scripts nativos de PowerShell, usa los métodos SSH/SCP o Git Pull mencionados arriba.

Para usar rsync, puedes crear un script similar basándote en `deploy-ssh.ps1` pero usando comandos rsync en lugar de scp.

**Nota:** Rsync no viene por defecto en Windows. Instalar con:
- **WSL2** (recomendado)
- **Git Bash** (incluye rsync)
- **Cygwin**

---

## 📊 Comparación de Métodos

| Método | Automatización | Velocidad | Complejidad | Rollback | Recomendado para |
|--------|----------------|-----------|-------------|----------|------------------|
| **GitHub Actions** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | Producción estable |
| **SSH/SCP Manual** | ⭐ | ⭐⭐⭐ | ⭐⭐ | ⭐ | Pruebas rápidas |
| **Git Pull** | ⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐ | ⭐⭐ | Desarrollo continuo |
| **Docker Compose** | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | Ambientes aislados |
| **Rsync** | ⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐ | Archivos grandes |

---

## 🔒 Seguridad en Producción

### **Configuración importante:**

1. **Variables de entorno:**
   ```bash
   # En servidor, crear .env seguro
   sudo nano /home/deploy/dobacksoft/.env
   
   # Añadir:
   NODE_ENV=production
   DATABASE_URL=postgresql://...
   JWT_SECRET=...
   ```
   
   **Proteger archivo:**
   ```bash
   chmod 600 /home/deploy/dobacksoft/.env
   ```

2. **Firewall:**
   ```bash
   sudo ufw allow 22/tcp    # SSH
   sudo ufw allow 80/tcp    # HTTP
   sudo ufw allow 443/tcp   # HTTPS
   sudo ufw allow 9998/tcp  # Backend (solo desde Nginx)
   sudo ufw enable
   ```

3. **Nginx como reverse proxy:**
   ```nginx
   # /etc/nginx/sites-available/dobacksoft
   server {
       listen 80;
       server_name tudominio.com;
       
       location / {
           root /var/www/html;
           try_files $uri $uri/ /index.html;
       }
       
       location /api {
           proxy_pass http://localhost:9998;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```

---

## ✅ Checklist de Deploy

Antes de cada deploy:

- [ ] Código probado localmente
- [ ] Variables de entorno configuradas en servidor
- [ ] Backup de base de datos realizado
- [ ] Migraciones probadas
- [ ] Health checks funcionando
- [ ] Logs configurados
- [ ] Rollback plan preparado

---

## 🆘 Solución de Problemas

### **Error: "Permission denied"**
```bash
# Verificar permisos SSH
chmod 600 ~/.ssh/id_ed25519
chmod 700 ~/.ssh
```

### **Error: "Port already in use"**
```bash
# Liberar puertos en servidor
sudo lsof -i :9998
sudo kill -9 PID
```

### **Error: "Prisma migrate failed"**
```bash
# Ejecutar manualmente
cd /home/deploy/dobacksoft/backend
npx prisma migrate deploy
```

### **Frontend no actualiza:**
```bash
# Limpiar cache de Nginx
sudo rm -rf /var/www/html/*
sudo cp -r /home/deploy/dobacksoft/frontend/dist/* /var/www/html/
sudo systemctl restart nginx
```

---

## 📚 Referencias

- [GitHub Actions Docs](https://docs.github.com/en/actions)
- [PM2 Documentation](https://pm2.keymetrics.io/docs/usage/quick-start/)
- [Docker Compose Docs](https://docs.docker.com/compose/)
- [Nginx Reverse Proxy](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)

---

**¿Qué método usar?**

- **Producción estable → GitHub Actions**
- **Pruebas rápidas → SSH/SCP Manual**
- **Desarrollo continuo → Git Pull**
- **Ambientes aislados → Docker Compose**

