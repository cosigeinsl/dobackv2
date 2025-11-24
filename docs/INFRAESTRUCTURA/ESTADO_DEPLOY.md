# ✅ Estado del Deploy - DobackSoft

## 🎯 Configuración Completada

✅ **Secrets configurados en GitHub** (8 secrets)
✅ **Repositorio clonado en servidor** (`/root/dobacksoft`)
✅ **Script de deploy copiado** (`/root/dobacksoft/deploy.sh`)
✅ **Conexión SSH funcionando** (IP: 31.97.54.148)

---

## 📋 Próximos Pasos

### **1. Configurar variables de entorno en el servidor**

Conecta al servidor y crea el archivo `.env`:

```bash
ssh root@31.97.54.148
cd /root/dobacksoft
nano .env
```

Añade estas variables (ajusta según tu configuración):

```env
NODE_ENV=production
DATABASE_URL=postgresql://usuario:password@localhost:5432/dobacksoft
JWT_SECRET=tu_secret_jwt_muy_seguro_aqui
PRODUCTION_API_URL=https://srv844849.hstgr.cloud:9998
PORT=9998
```

**Proteger el archivo:**
```bash
chmod 600 .env
```

### **2. Instalar dependencias y herramientas en el servidor**

```bash
# Instalar Node.js 20.x (si no está instalado)
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# Instalar PostgreSQL (si no está instalado)
apt install -y postgresql postgresql-contrib

# Instalar PM2 (gestor de procesos)
npm install -g pm2

# Instalar Nginx (si no está instalado)
apt install -y nginx
```

### **3. Hacer primer push para activar deploy automático**

Desde tu Windows:

```powershell
# Asegúrate de estar en la rama main
git checkout main

# Hacer un cambio pequeño (o usar el workflow manual)
git add .
git commit -m "🚀 Activar deploy automático"
git push origin main
```

O ejecutar manualmente desde GitHub:
- Ve a: https://github.com/hermoso92/dobackv2/actions
- Click en "Deploy to Production"
- Click en "Run workflow"

---

## 🔍 Verificar que todo funciona

### **Verificar GitHub Actions:**

1. Ve a: https://github.com/hermoso92/dobackv2/actions
2. Deberías ver el workflow "Deploy to Production" ejecutándose
3. Click en el workflow para ver los logs en tiempo real

### **Verificar en el servidor:**

```bash
ssh root@31.97.54.148

# Verificar que el repositorio está actualizado
cd /root/dobacksoft
git status

# Verificar que PM2 está corriendo
pm2 list

# Ver logs del backend
pm2 logs dobacksoft-backend
```

---

## 🚨 Si algo falla

### **Error en GitHub Actions:**

1. Ve a la pestaña "Actions" en GitHub
2. Click en el workflow fallido
3. Revisa los logs para ver el error específico
4. Verifica que todos los secrets estén configurados correctamente

### **Error en el servidor:**

```bash
# Ver logs del deploy
ssh root@31.97.54.148 "cd /root/dobacksoft && cat logs/*.log"

# Verificar servicios
ssh root@31.97.54.148 "pm2 list && systemctl status nginx"
```

---

## ✅ Checklist Final

- [ ] Secrets configurados en GitHub (8 secrets)
- [ ] Repositorio clonado en servidor
- [ ] Script deploy.sh copiado y ejecutable
- [ ] Variables de entorno configuradas (.env)
- [ ] Node.js, PostgreSQL, PM2, Nginx instalados
- [ ] Primer push realizado o workflow ejecutado manualmente
- [ ] GitHub Actions ejecutándose correctamente
- [ ] Backend funcionando en el servidor
- [ ] Frontend accesible

---

## 📚 Documentación Relacionada

- [Guía de Despliegue Completa](./DESPLIEGUE_WINDOWS_A_UBUNTU_VPS.md)
- [Resumen de Configuración](./RESUMEN_CONFIGURACION_DEPLOY.md)
- [Configuración de Secrets](./CONFIGURACION_SECRETS_GITHUB.md)

