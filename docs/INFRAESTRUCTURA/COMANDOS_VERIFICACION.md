# ✅ Comandos de Verificación - DobackSoft

## 🔍 Verificar que Todo Funciona

### **1. Estado de PM2:**
```bash
pm2 list
```

**Debería mostrar:**
```
│ 0  │ dobacksoft-backend │ online │
```

### **2. Health Check del Backend:**
```bash
curl http://localhost:9998/api/health
```

**Debería devolver:**
```json
{"status":"ok"}
```

### **3. Ver Logs del Backend:**
```bash
pm2 logs dobacksoft-backend --lines 30
```

**Buscar:**
- ✅ "Server running on port 9998"
- ✅ "Prisma Client conectado"
- ❌ Sin errores críticos

### **4. Ver Información Detallada:**
```bash
pm2 info dobacksoft-backend
```

### **5. Verificar Frontend:**
```bash
ls -lh /root/dobacksoft/frontend/dist/ | head -10
```

**Debería mostrar:**
- `index.html`
- Archivos `.js` y `.css`
- `translation.json`

---

## 🚨 Si Algo Falla

### **Backend no responde:**
```bash
# Ver logs de error
pm2 logs dobacksoft-backend --err --lines 50

# Reiniciar
pm2 restart dobacksoft-backend

# Ver variables de entorno
pm2 env 0
```

### **Backend se reinicia constantemente:**
```bash
# Ver logs completos
pm2 logs dobacksoft-backend --lines 100

# Verificar variables de entorno
cat /root/dobacksoft/.env | grep -E '^(DATABASE_URL|JWT_SECRET)'
```

### **Frontend no se actualiza:**
```bash
# Verificar que los archivos están copiados
ls -lh /root/dobacksoft/frontend/dist/

# Verificar permisos
chmod -R 755 /root/dobacksoft/frontend/dist/
```

---

## 📊 Comandos Útiles

### **Reiniciar Backend:**
```bash
pm2 restart dobacksoft-backend
```

### **Ver uso de recursos:**
```bash
pm2 monit
```

### **Guardar configuración PM2:**
```bash
pm2 save
```

### **Ver todos los procesos:**
```bash
pm2 list
pm2 status
```

---

## ✅ Checklist Rápido

```bash
# Todo en uno
pm2 list && \
curl http://localhost:9998/api/health && \
echo "---" && \
ls -lh /root/dobacksoft/frontend/dist/ | head -5
```

