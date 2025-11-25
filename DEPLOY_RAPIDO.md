# 🚀 Deploy Rápido - DobackSoft

## ✅ Método Más Fácil (1 Comando)

```powershell
.\scripts\utils\build-y-deploy-local.ps1
```

**¡Eso es todo!** El script hace:
1. Build del frontend
2. Copia al servidor
3. Reinicia el backend

---

## 📋 Método Manual (3 Pasos)

### **1. Build Frontend:**
```powershell
cd frontend
npm run build
cd ..
```

### **2. Copiar al Servidor:**
```powershell
scp -r frontend/dist/* root@31.97.54.148:/root/dobacksoft/frontend/dist/
```

### **3. Reiniciar Backend:**
```powershell
ssh root@31.97.54.148 "cd /root/dobacksoft/backend && pm2 restart dobacksoft-backend"
```

---

## 🔍 Verificar que Funciona

```powershell
ssh root@31.97.54.148 "pm2 list && curl http://localhost:9998/api/health"
```

**Debería mostrar:**
- Backend: `online`
- Health: `{"status":"ok"}`

---

## 📚 Guía Completa

Ver: `docs/INFRAESTRUCTURA/GUIA_DEPLOY_MANUAL.md`

