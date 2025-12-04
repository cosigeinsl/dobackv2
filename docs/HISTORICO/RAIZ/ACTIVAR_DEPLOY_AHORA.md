# 🚀 Activar Deploy Automático - INSTRUCCIONES FINALES

## ✅ Estado Actual

- ✅ Secrets configurados en GitHub (8 secrets)
- ✅ Repositorio clonado en servidor (`/root/dobacksoft`)
- ✅ Script deploy.sh copiado y ejecutable
- ✅ Herramientas instaladas (Node.js, PostgreSQL, PM2, Nginx)
- ✅ Archivo `.env` configurado con JWT_SECRET
- ✅ Base de datos `dobacksoft` creada

---

## 🎯 ÚLTIMO PASO: Activar Deploy Automático

### **Opción 1: Hacer Push desde Windows (RECOMENDADO)**

```powershell
# En Windows, desde la raíz del proyecto
git add .
git commit -m "🚀 Activar deploy automático"
git push origin main
```

### **Opción 2: Ejecutar Manualmente desde GitHub**

1. Ve a: https://github.com/hermoso92/dobackv2/actions
2. Click en **"Deploy to Production"** (en el menú lateral)
3. Click en **"Run workflow"** (botón arriba a la derecha)
4. Selecciona rama: **main**
5. Click en **"Run workflow"** (botón verde)

---

## 🔍 Verificar que Funciona

### **1. Ver GitHub Actions en Tiempo Real:**

- Ve a: https://github.com/hermoso92/dobackv2/actions
- Click en el workflow que se está ejecutando
- Verás los logs en tiempo real:
  - ✅ Build del backend
  - ✅ Build del frontend
  - ✅ Copia de archivos al servidor
  - ✅ Ejecución del deploy
  - ✅ Verificación de servicios

### **2. Verificar en el Servidor:**

```bash
ssh root@31.97.54.148

# Verificar PM2
pm2 list

# Ver logs del backend
pm2 logs dobacksoft-backend

# Verificar Nginx
sudo systemctl status nginx
```

### **3. Probar la Aplicación:**

```bash
# Health check del backend
curl http://localhost:9998/health

# O desde fuera (si está configurado)
curl https://srv844849.hstgr.cloud:9998/health
```

---

## 🎉 ¡Listo!

Una vez que el workflow termine exitosamente:

- ✅ Cada `git push origin main` activará deploy automático
- ✅ GitHub Actions construirá y desplegará automáticamente
- ✅ No necesitarás hacer nada manualmente

---

## 🚨 Si Algo Falla

### **Ver logs del workflow:**
- Ve a GitHub Actions → Click en el workflow fallido → Ver logs

### **Ver logs en el servidor:**
```bash
ssh root@31.97.54.148
cd /root/dobacksoft
pm2 logs dobacksoft-backend
sudo journalctl -u nginx -f
```

### **Revisar configuración:**
- Verifica que todos los secrets están en GitHub
- Verifica que el archivo `.env` existe en el servidor
- Verifica que la base de datos está accesible

---

**¡Haz el push ahora para activar el deploy automático!** 🚀

