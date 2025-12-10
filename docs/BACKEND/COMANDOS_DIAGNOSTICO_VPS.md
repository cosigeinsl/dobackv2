# 🔍 Comandos de Diagnóstico Rápido - VPS

## ⚡ DIAGNÓSTICO INMEDIATO

Ejecuta estos comandos en orden en el VPS:

### **1. Verificar Estado del Backend**

```bash
# Ver estado de PM2
pm2 status

# Ver información detallada del backend
pm2 info dobacksoft-backend

# Ver si el proceso está corriendo
ps aux | grep node | grep dobacksoft
```

### **2. Ver Logs Completos del Backend**

```bash
# Ver últimas 100 líneas de logs
pm2 logs dobacksoft-backend --lines 100

# Ver solo errores
pm2 logs dobacksoft-backend --err --lines 50

# Ver logs en tiempo real (Ctrl+C para salir)
pm2 logs dobacksoft-backend
```

### **3. Buscar Inicialización de Cron Jobs**

```bash
# Buscar mensaje de inicialización de cron jobs
pm2 logs dobacksoft-backend --lines 500 | grep -i "inicializando cron"

# Buscar configuración de cron jobs
pm2 logs dobacksoft-backend --lines 500 | grep -i "cron jobs de ingesta"

# Buscar cualquier mención de cron
pm2 logs dobacksoft-backend --lines 500 | grep -i cron
```

### **4. Verificar que el Backend se Inició Correctamente**

```bash
# Ver logs desde el inicio
pm2 logs dobacksoft-backend --lines 1000 | head -50

# Buscar mensaje de servidor iniciado
pm2 logs dobacksoft-backend --lines 1000 | grep -i "servidor iniciado"
```

### **5. Verificar Configuración**

```bash
# Verificar INGESTION_DATA_FOLDER
cat /root/dobacksoft/.env | grep INGESTION_DATA_FOLDER

# Verificar que el directorio existe
ls -la /home/doback/datosDoback

# Verificar permisos
ls -ld /home/doback/datosDoback
```

### **6. Reiniciar Backend y Ver Logs**

```bash
# Reiniciar backend
pm2 restart dobacksoft-backend

# Esperar 5 segundos y ver logs
sleep 5
pm2 logs dobacksoft-backend --lines 50
```

---

## 🐛 PROBLEMAS COMUNES

### **Si PM2 muestra "errored" o "stopped":**

```bash
# Ver errores detallados
pm2 logs dobacksoft-backend --err --lines 100

# Reiniciar
pm2 restart dobacksoft-backend

# Si sigue fallando, verificar dependencias
cd /root/dobacksoft/backend
npm install
```

### **Si no aparecen logs de cron jobs:**

1. Verificar que `initializeCronJobs()` se llama en `backend/src/index.ts`
2. Verificar que el backend se inició correctamente
3. Reiniciar el backend: `pm2 restart dobacksoft-backend`
4. Ver logs inmediatamente después del reinicio

### **Si el directorio no existe:**

```bash
# Crear directorio
mkdir -p /home/doback/datosDoback
chmod 755 /home/doback/datosDoback

# Verificar
ls -la /home/doback/datosDoback
```

---

## ✅ VERIFICACIÓN COMPLETA

Ejecuta este comando para ver todo:

```bash
echo "=== ESTADO PM2 ===" && \
pm2 status && \
echo "" && \
echo "=== ÚLTIMOS LOGS (50 líneas) ===" && \
pm2 logs dobacksoft-backend --lines 50 --nostream && \
echo "" && \
echo "=== BUSCAR CRON JOBS ===" && \
pm2 logs dobacksoft-backend --lines 500 --nostream | grep -i "cron\|ingesta" && \
echo "" && \
echo "=== CONFIGURACIÓN ===" && \
cat /root/dobacksoft/.env | grep INGESTION_DATA_FOLDER && \
echo "" && \
echo "=== DIRECTORIO ===" && \
ls -ld /home/doback/datosDoback 2>&1
```

