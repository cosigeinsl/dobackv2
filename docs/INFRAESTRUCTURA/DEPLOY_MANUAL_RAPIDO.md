# 🚀 Deploy Manual Rápido - DobackSoft

## ✅ Pasos para Deploy Manual (Desde Windows)

### **1. Conectar al servidor:**
```powershell
ssh root@31.97.54.148
```

### **2. Actualizar código:**
```bash
cd /root/dobacksoft
git pull origin main
```

### **3. Instalar dependencias Backend:**
```bash
cd /root/dobacksoft/backend
npm install --omit=dev
npx prisma generate
```

### **4. Instalar dependencias y construir Frontend:**
```bash
cd /root/dobacksoft/frontend
npm install
npm run build
```

### **5. Reiniciar Backend con PM2:**
```bash
cd /root/dobacksoft/backend
pm2 restart dobacksoft-backend
# Si no existe, iniciarlo:
# pm2 start npm --name dobacksoft-backend -- start
```

### **6. Verificar que funciona:**
```bash
pm2 list
pm2 logs dobacksoft-backend --lines 20
```

### **7. Verificar servicios:**
```bash
# Backend
curl http://localhost:9998/api/health

# Ver logs de Nginx (si está configurado)
sudo systemctl status nginx
```

---

## 🔧 Si algo falla:

### **Error: "npm: command not found"**
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
```

### **Error: "pm2: command not found"**
```bash
npm install -g pm2
```

### **Error: "prisma: command not found"**
```bash
cd /root/dobacksoft/backend
npx prisma generate
```

### **Backend no inicia:**
```bash
cd /root/dobacksoft/backend
pm2 logs dobacksoft-backend --lines 50
# Revisar errores en los logs
```

---

## 📝 Comando Todo-en-Uno (copiar y pegar):

```bash
cd /root/dobacksoft && \
git pull origin main && \
cd backend && \
npm install --omit=dev && \
npx prisma generate && \
cd ../frontend && \
npm install && \
npm run build && \
cd ../backend && \
pm2 restart dobacksoft-backend && \
pm2 list
```

---

## ✅ Verificación Final:

1. **Backend corriendo:**
   ```bash
   pm2 list
   # Debe mostrar "dobacksoft-backend" como "online"
   ```

2. **Backend responde:**
   ```bash
   curl http://localhost:9998/api/health
   # Debe devolver {"status":"ok"} o similar
   ```

3. **Frontend construido:**
   ```bash
   ls -la /root/dobacksoft/frontend/dist/
   # Debe mostrar archivos HTML, JS, CSS
   ```

---

## 🎯 Resumen:

- ✅ **Código actualizado:** `git pull`
- ✅ **Dependencias instaladas:** `npm install`
- ✅ **Frontend construido:** `npm run build`
- ✅ **Backend reiniciado:** `pm2 restart`

**¡Listo!** Tu aplicación debería estar funcionando.

