# 🚀 Guía Completa de Deploy - DobackSoft

## ✅ Estado Actual

- ✅ **Frontend:** Funcionando correctamente
- ⚠️ **Backend:** Requiere configuración adicional

---

## 📋 Deploy de Frontend (FUNCIONA PERFECTAMENTE)

### **Opción 1: Script Automático (RECOMENDADO)**

```powershell
# Desde la raíz del proyecto en Windows
.\scripts\utils\build-y-deploy-local.ps1
```

### **Opción 2: Manual**

```powershell
# 1. Build
cd frontend
npm run build
cd ..

# 2. Copiar al servidor
scp -r frontend/dist/* root@31.97.54.148:/root/dobacksoft/frontend/dist/

# 3. Verificar
ssh root@31.97.54.148 "ls -lh /root/dobacksoft/frontend/dist/ | head -5"
```

---

## ⚠️ Deploy de Backend (REQUIERE CONFIGURACIÓN)

### **Problema Actual:**
- Backend no compila con `tsc` (muchos errores TypeScript)
- Variables de entorno no se cargan correctamente en PM2

### **Solución Temporal (ts-node):**

```bash
# En el servidor
ssh root@31.97.54.148

# 1. Ir al directorio
cd /root/dobacksoft/backend

# 2. Instalar dependencias faltantes
npm install zod ws

# 3. Cargar variables de entorno y iniciar
source /root/dobacksoft/.env
export $(cat /root/dobacksoft/.env | grep -v '^#' | xargs)
pm2 delete all
pm2 start ts-node --name dobacksoft-backend -- --transpile-only src/index.ts
pm2 save

# 4. Verificar
pm2 list
pm2 logs dobacksoft-backend --lines 20
curl http://localhost:9998/api/health
```

---

## 🔍 Verificar Estado Completo

```powershell
# Ver PM2
ssh root@31.97.54.148 "pm2 list"

# Ver logs backend
ssh root@31.97.54.148 "pm2 logs dobacksoft-backend --lines 30"

# Health check
ssh root@31.97.54.148 "curl http://localhost:9998/api/health"

# Ver frontend
ssh root@31.97.54.148 "ls -lh /root/dobacksoft/frontend/dist/ | head -10"
```

---

## 🎯 Resumen Rápido

### **Frontend (Siempre funciona):**
```powershell
.\scripts\utils\build-y-deploy-local.ps1
```

### **Backend (Verificar variables de entorno):**
```bash
ssh root@31.97.54.148
cd /root/dobacksoft/backend
source /root/dobacksoft/.env
export $(cat /root/dobacksoft/.env | grep -v '^#' | xargs)
pm2 restart dobacksoft-backend
```

---

## 📝 Notas Importantes

1. **Frontend:** Build local siempre funciona, copia al servidor
2. **Backend:** Usa `ts-node` temporalmente hasta corregir errores TypeScript
3. **Variables de entorno:** Deben estar en `/root/dobacksoft/.env`
4. **PM2:** Guarda configuración con `pm2 save` después de cambios

---

## ✅ Checklist de Deploy

- [ ] Frontend construido (`npm run build` en Windows)
- [ ] Frontend copiado al servidor (`scp`)
- [ ] Backend con dependencias instaladas (`npm install`)
- [ ] Variables de entorno cargadas (`.env` en `/root/dobacksoft/`)
- [ ] PM2 corriendo backend (`pm2 list` muestra "online")
- [ ] Health check responde (`curl http://localhost:9998/api/health`)

