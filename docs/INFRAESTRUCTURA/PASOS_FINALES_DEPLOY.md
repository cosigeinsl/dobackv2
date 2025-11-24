# 🚀 Pasos Finales para Activar Deploy Automático

## ✅ Estado Actual

- ✅ Secrets configurados en GitHub
- ✅ Repositorio clonado en servidor
- ✅ Script deploy.sh copiado
- ✅ Herramientas instaladas (Node.js, PostgreSQL, PM2, Nginx)

---

## 📋 Paso 1: Configurar Variables de Entorno

Conecta al servidor y crea el archivo `.env`:

```bash
ssh root@31.97.54.148
# O si estás como doback: sudo su -

cd /root/dobacksoft
nano .env
```

**Añade estas variables (ajusta según tu configuración):**

```env
NODE_ENV=production
DATABASE_URL=postgresql://postgres:TU_PASSWORD@localhost:5432/dobacksoft
JWT_SECRET=genera_un_secret_muy_seguro_aqui_minimo_32_caracteres
PRODUCTION_API_URL=https://srv844849.hstgr.cloud:9998
PORT=9998
```

**Para generar un JWT_SECRET seguro:**
```bash
openssl rand -base64 32
```

**Proteger el archivo:**
```bash
chmod 600 .env
```

---

## 📋 Paso 2: Configurar Base de Datos PostgreSQL

```bash
# Conectar a PostgreSQL
sudo -u postgres psql

# Crear base de datos
CREATE DATABASE dobacksoft;

# Crear usuario (opcional, puedes usar postgres)
CREATE USER dobacksoft_user WITH PASSWORD 'tu_password_seguro';
GRANT ALL PRIVILEGES ON DATABASE dobacksoft TO dobacksoft_user;

# Salir
\q
```

**Actualizar DATABASE_URL en .env:**
```env
DATABASE_URL=postgresql://dobacksoft_user:tu_password_seguro@localhost:5432/dobacksoft
```

---

## 📋 Paso 3: Ejecutar Migraciones

```bash
cd /root/dobacksoft/backend
npm install
npx prisma generate
npx prisma migrate deploy
```

---

## 📋 Paso 4: Activar Deploy Automático

### **Opción A: Hacer push desde Windows**

```powershell
# En Windows
git add .
git commit -m "🚀 Activar deploy automático"
git push origin main
```

### **Opción B: Ejecutar manualmente desde GitHub**

1. Ve a: https://github.com/hermoso92/dobackv2/actions
2. Click en **"Deploy to Production"**
3. Click en **"Run workflow"**
4. Selecciona la rama **"main"**
5. Click en **"Run workflow"**

---

## 🔍 Verificar que Funciona

### **1. Ver GitHub Actions:**

- Ve a: https://github.com/hermoso92/dobackv2/actions
- Deberías ver el workflow ejecutándose
- Click para ver los logs en tiempo real

### **2. Verificar en el servidor:**

```bash
ssh root@31.97.54.148

# Verificar PM2
pm2 list

# Ver logs del backend
pm2 logs dobacksoft-backend

# Verificar Nginx
sudo systemctl status nginx

# Verificar que el frontend está servido
ls -la /var/www/html/
```

### **3. Probar endpoints:**

```bash
# Health check del backend
curl http://localhost:9998/health

# Verificar frontend
curl http://localhost
```

---

## 🚨 Solución de Problemas

### **Error: "Database connection failed"**

```bash
# Verificar que PostgreSQL está corriendo
sudo systemctl status postgresql

# Verificar conexión
sudo -u postgres psql -c "SELECT version();"
```

### **Error: "Port 9998 already in use"**

```bash
# Ver qué está usando el puerto
sudo lsof -i :9998

# Detener proceso si es necesario
sudo kill -9 PID
```

### **Error: "PM2 not found"**

```bash
# Reinstalar PM2 globalmente
sudo npm install -g pm2

# Verificar
pm2 --version
```

### **Error en GitHub Actions: "Permission denied"**

- Verifica que SSH_PRIVATE_KEY está correctamente configurado
- Verifica que la clave pública está en `~/.ssh/authorized_keys` del servidor
- Prueba conexión manual: `ssh root@31.97.54.148`

---

## ✅ Checklist Final

- [ ] Variables de entorno configuradas (`.env`)
- [ ] Base de datos PostgreSQL creada
- [ ] Migraciones ejecutadas
- [ ] GitHub Actions workflow ejecutado
- [ ] Backend corriendo con PM2
- [ ] Frontend servido por Nginx
- [ ] Health check del backend funciona
- [ ] Frontend accesible desde navegador

---

## 🎯 Una vez todo funcione

Cada vez que hagas `git push origin main`, GitHub Actions automáticamente:
1. ✅ Construirá el backend y frontend
2. ✅ Copiará archivos al servidor
3. ✅ Ejecutará el script de deploy
4. ✅ Reiniciará los servicios
5. ✅ Verificará que todo funciona

**¡Deploy automático activado!** 🎉

