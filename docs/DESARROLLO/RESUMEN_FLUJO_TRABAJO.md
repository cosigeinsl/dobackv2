# 📋 RESUMEN RÁPIDO - FLUJO DE TRABAJO

## 🚀 DEPLOY RÁPIDO

### **Frontend:**
```powershell
# Desde la raíz del proyecto
powershell -ExecutionPolicy Bypass -File scripts/utils/deploy-frontend-mejorado.ps1
```

### **Backend:**
```powershell
# Desde la raíz del proyecto
powershell -ExecutionPolicy Bypass -File scripts/utils/deploy-backend-mejorado.ps1
```

### **Ambos:**
```powershell
powershell -ExecutionPolicy Bypass -File scripts/utils/deploy-frontend-mejorado.ps1
powershell -ExecutionPolicy Bypass -File scripts/utils/deploy-backend-mejorado.ps1
```

---

## 📝 FLUJO DE DESARROLLO

1. **Crear rama:**
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feature/mi-cambio
   ```

2. **Desarrollar en Windows** (usar variables de entorno, no rutas hardcodeadas)

3. **Commit y push:**
   ```bash
   git add .
   git commit -m "feat: descripción"
   git push origin feature/mi-cambio
   ```

4. **Crear Pull Request en GitHub** (feature -> main)

5. **Merge cuando esté listo**

6. **Deploy** (automático o manual con los scripts de arriba)

---

## 🔧 RUTAS: WINDOWS vs UBUNTU

### **Solución: Variables de Entorno**

**En `.env` del servidor:**
```env
DATA_DIR=/home/doback/datosDoback/CMadrid
```

**En el código:**
```typescript
const dataDir = process.env.DATA_DIR || './datos';
const filePath = path.join(dataDir, 'archivo.txt');
```

**NUNCA hardcodear rutas como:**
```typescript
// ❌ MAL
const path = '/home/doback/datosDoback/CMadrid/file.txt';
```

---

## 📊 VER LOGS

### **Desde Windows:**
```powershell
# Desde la raíz del proyecto
powershell -ExecutionPolicy Bypass -File scripts/utils/ver-logs.ps1
```

### **Desde el servidor:**
```bash
# Backend
pm2 logs dobacksoft-backend

# Frontend/Apache2
tail -f /var/log/apache2/access.log
tail -f /var/log/apache2/error.log
```

---

## ✅ CHECKLIST ANTES DE DEPLOY

- [ ] Código probado
- [ ] Sin rutas hardcodeadas
- [ ] Variables de entorno configuradas
- [ ] Backup de base de datos hecho
- [ ] Build exitoso

---

## 📚 DOCUMENTACIÓN COMPLETA

Ver `docs/DESARROLLO/FLUJO_TRABAJO_PRODUCCION_COMPLETO.md` para detalles completos.

