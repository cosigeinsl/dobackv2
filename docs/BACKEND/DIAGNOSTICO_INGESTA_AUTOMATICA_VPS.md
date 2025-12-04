# 🔍 DIAGNÓSTICO: Ingesta Automática en VPS

## 📋 RESUMEN

La ingesta automática funciona mediante **cron jobs** que se ejecutan en horarios específicos:
- **00:30, 01:30, 02:30, 03:30, 04:30** (hora Madrid)
- Cada ejecución: escanea archivos → crea jobs → procesa hasta 10 jobs

## ✅ VERIFICACIONES NECESARIAS EN EL VPS

### **1. Verificar que los Cron Jobs se Inicializan**

Los cron jobs se inicializan en `backend/src/index.ts` con `initializeCronJobs()`.

**Verificar en logs del backend:**
```bash
# Ver logs de PM2
pm2 logs dobacksoft-backend --lines 100 | grep -i "cron\|ingesta"

# Buscar mensaje de inicialización
pm2 logs dobacksoft-backend | grep "Inicializando cron jobs"
```

**Deberías ver:**
```
🕐 Inicializando cron jobs del sistema
✅ Cron jobs de ingesta automática configurados (00:30, 01:30, 02:30, 03:30, 04:30)
✅ Todos los cron jobs inicializados correctamente
```

**Si NO aparece:**
- El servidor no está inicializando los cron jobs
- Verificar que `initializeCronJobs()` se llama en `backend/src/index.ts`

---

### **2. Verificar Configuración de Rutas**

La ingesta automática necesita la variable `INGESTION_DATA_FOLDER` configurada.

**Verificar en el servidor:**
```bash
# Verificar .env del backend
cat /root/dobacksoft/.env | grep INGESTION_DATA_FOLDER

# O verificar variable de entorno
echo $INGESTION_DATA_FOLDER
```

**Debería estar configurado:**
```env
INGESTION_DATA_FOLDER=/home/doback/datosDoback
```

**Si NO está configurado:**
```bash
# Configurar manualmente
nano /root/dobacksoft/.env

# Agregar:
INGESTION_DATA_FOLDER=/home/doback/datosDoback

# Reiniciar backend
pm2 restart dobacksoft-backend
```

**O usar el script de configuración:**
```bash
bash /root/dobacksoft/scripts/utils/configurar-rutas-servidor.sh
```

---

### **3. Verificar que el Directorio Existe y Tiene Permisos**

**Verificar existencia:**
```bash
# Verificar que existe
ls -la /home/doback/datosDoback

# Verificar permisos
ls -ld /home/doback/datosDoback
```

**Debería tener:**
- Permisos de lectura para el usuario que ejecuta el backend
- Si el backend corre con `root` o `pm2`, verificar permisos

**Si no existe o no tiene permisos:**
```bash
# Crear directorio si no existe
mkdir -p /home/doback/datosDoback

# Dar permisos (ajustar según usuario del backend)
chmod 755 /home/doback/datosDoback
chown -R doback:doback /home/doback/datosDoback  # Si existe usuario doback
```

---

### **4. Verificar que los Cron Jobs se Ejecutan**

**Verificar en logs cuando debería ejecutarse (00:30, 01:30, etc.):**
```bash
# Ver logs en tiempo real durante horario de ejecución
pm2 logs dobacksoft-backend --lines 50 | grep -i "ingesta\|ejecutando"

# O buscar ejecuciones pasadas
pm2 logs dobacksoft-backend --lines 500 | grep "Ejecutando ingesta automática"
```

**Deberías ver:**
```
⏰ Ejecutando ingesta automática (00:30)
✅ Escaneo completado
✅ Procesamiento completado
```

**Si NO aparece:**
- Los cron jobs no se están ejecutando
- Verificar zona horaria del servidor

---

### **5. Verificar Zona Horaria**

Los cron jobs usan `timezone: 'Europe/Madrid'`.

**Verificar zona horaria del servidor:**
```bash
# Ver zona horaria actual
timedatectl

# O
date
```

**Si no está en Europe/Madrid:**
```bash
# Configurar zona horaria
sudo timedatectl set-timezone Europe/Madrid

# Reiniciar backend
pm2 restart dobacksoft-backend
```

---

### **6. Verificar que el Servidor Está Corriendo**

**Verificar estado de PM2:**
```bash
pm2 status
pm2 info dobacksoft-backend
```

**Verificar que el proceso está activo:**
```bash
ps aux | grep node | grep dobacksoft
```

---

### **7. Probar Ejecución Manual**

**Ejecutar ingesta manualmente para verificar:**
```bash
# Conectar al servidor y ejecutar
cd /root/dobacksoft/backend
npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts
npm run ts-node src/scripts/ingestion/processPending.ts 10
```

**O usar el endpoint de la API:**
```bash
# Escanear archivos
curl -X POST http://localhost:9998/api/ingestion/scan

# Procesar jobs pendientes
curl -X POST http://localhost:9998/api/ingestion/process?limit=10
```

---

## 🐛 PROBLEMAS COMUNES Y SOLUCIONES

### **Problema 1: Cron Jobs No Se Inicializan**

**Síntomas:**
- No aparece mensaje "Inicializando cron jobs" en logs
- No se ejecutan las ingestas automáticas

**Solución:**
1. Verificar que `initializeCronJobs()` se llama en `backend/src/index.ts`
2. Reiniciar el backend: `pm2 restart dobacksoft-backend`
3. Verificar logs: `pm2 logs dobacksoft-backend`

---

### **Problema 2: Ruta Incorrecta**

**Síntomas:**
- Error: "Directorio base no encontrado"
- Error: "ENOENT: no such file or directory"

**Solución:**
1. Verificar `INGESTION_DATA_FOLDER` en `.env`
2. Verificar que el directorio existe
3. Verificar permisos del directorio

---

### **Problema 3: Cron Jobs No Se Ejecutan**

**Síntomas:**
- Los cron jobs se inicializan pero no se ejecutan
- No aparecen logs de ejecución

**Solución:**
1. Verificar zona horaria del servidor
2. Verificar que el servidor está corriendo 24/7
3. Verificar que PM2 no está reiniciando el proceso constantemente

---

### **Problema 4: Permisos de Archivos**

**Síntomas:**
- Error: "EACCES: permission denied"
- No puede leer/escribir archivos

**Solución:**
1. Verificar permisos del directorio
2. Verificar usuario que ejecuta el backend
3. Ajustar permisos: `chmod` y `chown`

---

## 📝 CHECKLIST DE VERIFICACIÓN

- [ ] Los cron jobs se inicializan al arrancar el backend
- [ ] `INGESTION_DATA_FOLDER` está configurado en `.env`
- [ ] El directorio `/home/doback/datosDoback` existe
- [ ] El directorio tiene permisos de lectura
- [ ] La zona horaria del servidor es `Europe/Madrid`
- [ ] El backend está corriendo con PM2
- [ ] Los logs muestran ejecuciones de ingesta automática
- [ ] La ejecución manual funciona

---

## 🔧 COMANDOS RÁPIDOS DE DIAGNÓSTICO

```bash
# 1. Verificar inicialización de cron jobs
pm2 logs dobacksoft-backend --lines 200 | grep -i "cron\|ingesta"

# 2. Verificar configuración
cat /root/dobacksoft/.env | grep INGESTION

# 3. Verificar directorio
ls -la /home/doback/datosDoback

# 4. Verificar zona horaria
timedatectl

# 5. Verificar estado del backend
pm2 status
pm2 logs dobacksoft-backend --lines 50

# 6. Probar ejecución manual
cd /root/dobacksoft/backend
npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts
```

---

## 📞 PRÓXIMOS PASOS

Si después de verificar todo lo anterior la ingesta automática sigue sin funcionar:

1. **Recopilar logs completos:**
   ```bash
   pm2 logs dobacksoft-backend --lines 1000 > /tmp/backend-logs.txt
   ```

2. **Verificar errores específicos:**
   ```bash
   pm2 logs dobacksoft-backend --err --lines 500
   ```

3. **Probar ejecución manual completa:**
   ```bash
   # Escanear
   npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts
   
   # Procesar
   npm run ts-node src/scripts/ingestion/processPending.ts 10
   ```

4. **Revisar configuración completa:**
   - Variables de entorno
   - Permisos de archivos
   - Estado del servidor
   - Logs de errores

