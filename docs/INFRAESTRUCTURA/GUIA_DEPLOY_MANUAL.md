# 🚀 Guía de Deploy Manual - DobackSoft

## ✅ Método Recomendado: Build Local y Copiar

Este método evita problemas de memoria en el servidor y es más rápido.

---

## 📋 Pasos para Deploy Manual

### **Opción 1: Usar el Script Automático (MÁS FÁCIL)**

```powershell
# Desde la raíz del proyecto
.\scripts\utils\build-y-deploy-local.ps1
```

Este script hace todo automáticamente:
1. ✅ Construye el frontend localmente
2. ✅ Copia los archivos al servidor
3. ✅ Reinicia el backend

---

### **Opción 2: Pasos Manuales**

#### **1. Construir Frontend en Windows:**

```powershell
# Ir a la carpeta frontend
cd frontend

# Limpiar build anterior (opcional)
if (Test-Path dist) { Remove-Item -Recurse -Force dist }

# Construir
npm run build

# Volver a la raíz
cd ..
```

#### **2. Copiar Frontend al Servidor:**

```powershell
# Crear directorio si no existe
ssh root@31.97.54.148 "mkdir -p /root/dobacksoft/frontend/dist"

# Copiar todos los archivos
scp -r frontend/dist/* root@31.97.54.148:/root/dobacksoft/frontend/dist/
```

#### **3. Reiniciar Backend:**

```powershell
ssh root@31.97.54.148 "cd /root/dobacksoft/backend && pm2 restart dobacksoft-backend"
```

---

## 🔍 Verificar que Todo Funciona

### **1. Ver Estado de PM2:**

```powershell
ssh root@31.97.54.148 "pm2 list"
```

**Debería mostrar:**
```
│ 0  │ dobacksoft-backend    │ online    │
```

### **2. Ver Logs del Backend:**

```powershell
ssh root@31.97.54.148 "pm2 logs dobacksoft-backend --lines 20"
```

**Buscar:**
- ✅ "Server running on port 9998"
- ✅ Sin errores críticos

### **3. Verificar Health Check:**

```powershell
ssh root@31.97.54.148 "curl http://localhost:9998/api/health"
```

**Debería devolver:**
```json
{"status":"ok"}
```

### **4. Verificar Frontend:**

```powershell
# Ver que los archivos están en el servidor
ssh root@31.97.54.148 "ls -lh /root/dobacksoft/frontend/dist/ | head -10"
```

**Debería mostrar:**
- `index.html`
- Archivos `.js` y `.css`
- `translation.json`

---

## 🎯 Comando Todo-en-Uno (Copiar y Pegar)

```powershell
# Build y Deploy completo
cd frontend
npm run build
cd ..
scp -r frontend/dist/* root@31.97.54.148:/root/dobacksoft/frontend/dist/
ssh root@31.97.54.148 "cd /root/dobacksoft/backend && pm2 restart dobacksoft-backend"
```

---

## 🔧 Si Algo Falla

### **Backend no inicia:**

```powershell
# Ver logs detallados
ssh root@31.97.54.148 "cd /root/dobacksoft/backend && pm2 logs dobacksoft-backend --lines 50"

# Reiniciar manualmente
ssh root@31.97.54.148 "cd /root/dobacksoft/backend && pm2 restart dobacksoft-backend --update-env"
```

### **Frontend no se copia:**

```powershell
# Verificar que dist existe localmente
ls frontend/dist/

# Verificar conexión SSH
ssh root@31.97.54.148 "echo 'Conexion OK'"
```

### **Build falla localmente:**

```powershell
# Limpiar y reinstalar
cd frontend
rm -rf node_modules dist
npm install
npm run build
```

---

## 📝 Resumen Rápido

**Para hacer deploy rápido:**

```powershell
.\scripts\utils\build-y-deploy-local.ps1
```

**Para verificar:**

```powershell
ssh root@31.97.54.148 "pm2 list && curl http://localhost:9998/api/health"
```

---

## ✅ Checklist de Deploy

- [ ] Frontend construido localmente (`npm run build`)
- [ ] Archivos copiados al servidor (`scp`)
- [ ] Backend reiniciado (`pm2 restart`)
- [ ] PM2 muestra backend como "online"
- [ ] Health check responde correctamente
- [ ] Frontend accesible en el navegador

---

## 🎉 ¡Listo!

Tu aplicación debería estar funcionando en producción.

**URLs:**
- Frontend: `https://srv844849.hstgr.cloud`
- Backend: `https://srv844849.hstgr.cloud:9998`

