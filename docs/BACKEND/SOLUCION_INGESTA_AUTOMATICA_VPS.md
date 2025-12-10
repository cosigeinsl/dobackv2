# 🔧 SOLUCIÓN: Ingesta Automática No Funciona en VPS

## 📋 PROBLEMA

La ingesta automática no funciona de forma automática en el VPS. Los cron jobs no se ejecutan o no procesan archivos.

## ✅ SOLUCIÓN PASO A PASO

### **Paso 1: Ejecutar Script de Diagnóstico y Reparación**

El script más rápido para diagnosticar y reparar problemas:

```bash
# Conectar al VPS
ssh usuario@vps-ip

# Ejecutar script de diagnóstico
cd /root/dobacksoft
bash scripts/utils/diagnosticar-y-reparar-ingesta-vps.sh
```

El script:
- ✅ Verifica que el backend está corriendo
- ✅ Verifica y configura `INGESTION_DATA_FOLDER` en `.env`
- ✅ Crea el directorio de ingesta si no existe
- ✅ Verifica permisos del directorio
- ✅ Verifica zona horaria
- ✅ Verifica inicialización de cron jobs
- ✅ Aplica correcciones automáticamente cuando es posible

---

### **Paso 2: Verificaciones Manuales (si el script no resuelve todo)**

#### **2.1. Verificar que el Backend Está Corriendo**

```bash
# Verificar estado con PM2
pm2 status

# Si no está corriendo, iniciarlo
cd /root/dobacksoft/backend
pm2 start npm --name dobacksoft-backend -- start

# O si ya existe configuración
pm2 restart dobacksoft-backend
```

#### **2.2. Verificar Configuración de INGESTION_DATA_FOLDER**

```bash
# Verificar variable en .env
cat /root/dobacksoft/.env | grep INGESTION_DATA_FOLDER

# Si no está configurado, agregarlo
nano /root/dobacksoft/.env

# Agregar o modificar:
INGESTION_DATA_FOLDER=/home/doback/datosDoback

# Guardar y salir (Ctrl+X, Y, Enter)
```

#### **2.3. Verificar que el Directorio Existe y Tiene Permisos**

```bash
# Verificar que existe
ls -la /home/doback/datosDoback

# Si no existe, crearlo
mkdir -p /home/doback/datosDoback

# Dar permisos
chmod 755 /home/doback/datosDoback

# Si el backend corre con otro usuario, ajustar propietario
# (ajustar según el usuario que ejecuta el backend)
chown -R usuario:usuario /home/doback/datosDoback
```

#### **2.4. Verificar Inicialización de Cron Jobs**

```bash
# Ver logs del backend
pm2 logs dobacksoft-backend --lines 200 | grep -i "cron\|ingesta"

# Deberías ver:
# 🕐 Inicializando cron jobs del sistema
# ✅ Cron jobs de ingesta automática configurados (00:30, 01:30, 02:30, 03:30, 04:30)
# ✅ Todos los cron jobs inicializados correctamente
```

**Si NO aparece:**
1. Verificar que `initializeCronJobs()` se llama en `backend/src/index.ts`
2. Reiniciar el backend: `pm2 restart dobacksoft-backend`
3. Verificar logs de errores: `pm2 logs dobacksoft-backend --err`

#### **2.5. Verificar Zona Horaria**

```bash
# Ver zona horaria actual
timedatectl

# Si no es Europe/Madrid, configurarla
sudo timedatectl set-timezone Europe/Madrid

# Reiniciar backend después de cambiar zona horaria
pm2 restart dobacksoft-backend
```

---

### **Paso 3: Probar Ejecución Manual**

Para verificar que todo funciona correctamente:

```bash
# Conectar al VPS
ssh usuario@vps-ip

# Ir al directorio del backend
cd /root/dobacksoft/backend

# 1. Escanear archivos y crear jobs
npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts

# 2. Procesar jobs pendientes (sin límite = procesar todos)
npm run ts-node src/scripts/ingestion/processPending.ts

# O con límite de 10 grupos
npm run ts-node src/scripts/ingestion/processPending.ts 10
```

**Si la ejecución manual funciona:**
- ✅ El problema es solo con los cron jobs automáticos
- ✅ Verificar que los cron jobs se inicializan (Paso 2.4)
- ✅ Verificar zona horaria (Paso 2.5)

**Si la ejecución manual NO funciona:**
- ❌ Hay un problema con la configuración o permisos
- ❌ Revisar errores en la ejecución manual
- ❌ Verificar que los archivos están en el directorio correcto

---

### **Paso 4: Verificar Estructura de Archivos**

Los archivos deben estar en la estructura correcta:

```
/home/doback/datosDoback/
├── CMadrid/                    # Carpeta de la organización
│   ├── DOBACK001/             # Carpeta del vehículo
│   │   ├── GPS_DOBACK001_20250115.txt
│   │   ├── ESTABILIDAD_DOBACK001_20250115.txt
│   │   └── ROTATIVO_DOBACK001_20250115.txt
│   └── DOBACK002/
│       └── ...
└── [OtraOrganizacion]/
    └── ...
```

**Verificar:**
```bash
# Ver estructura
ls -la /home/doback/datosDoback/

# Ver archivos de un vehículo
ls -la /home/doback/datosDoback/CMadrid/DOBACK001/
```

---

### **Paso 5: Verificar Ejecuciones de Cron Jobs**

Los cron jobs se ejecutan automáticamente a las:
- **00:30** (medianoche y media)
- **01:30**
- **02:30**
- **03:30**
- **04:30**

**Verificar ejecuciones:**
```bash
# Ver logs en tiempo real durante horario de ejecución
pm2 logs dobacksoft-backend --lines 50 | grep -i "ingesta\|ejecutando"

# O buscar ejecuciones pasadas
pm2 logs dobacksoft-backend --lines 1000 | grep "Ejecutando ingesta automática"
```

**Deberías ver:**
```
⏰ Ejecutando ingesta automática (00:30)
✅ Escaneo completado
✅ Procesamiento completado
```

---

## 🐛 PROBLEMAS COMUNES Y SOLUCIONES

### **Problema 1: Cron Jobs No Se Inicializan**

**Síntomas:**
- No aparece "Inicializando cron jobs" en logs
- No se ejecutan las ingestas automáticas

**Solución:**
1. Verificar que `initializeCronJobs()` se llama en `backend/src/index.ts` (línea 83)
2. Reiniciar el backend: `pm2 restart dobacksoft-backend`
3. Verificar logs: `pm2 logs dobacksoft-backend --lines 100`

---

### **Problema 2: Ruta Incorrecta o Directorio No Existe**

**Síntomas:**
- Error: "Carpeta de datos no encontrada"
- Error: "ENOENT: no such file or directory"

**Solución:**
1. Verificar `INGESTION_DATA_FOLDER` en `.env`
2. Crear directorio si no existe: `mkdir -p /home/doback/datosDoback`
3. Verificar permisos: `chmod 755 /home/doback/datosDoback`

---

### **Problema 3: Cron Jobs No Se Ejecutan**

**Síntomas:**
- Los cron jobs se inicializan pero no se ejecutan
- No aparecen logs de ejecución

**Solución:**
1. Verificar zona horaria: `timedatectl`
2. Configurar a Europe/Madrid: `sudo timedatectl set-timezone Europe/Madrid`
3. Verificar que el servidor está corriendo 24/7
4. Verificar que PM2 no está reiniciando el proceso constantemente: `pm2 logs dobacksoft-backend --err`

---

### **Problema 4: Permisos de Archivos**

**Síntomas:**
- Error: "EACCES: permission denied"
- No puede leer/escribir archivos

**Solución:**
1. Verificar permisos del directorio: `ls -ld /home/doback/datosDoback`
2. Verificar usuario que ejecuta el backend: `pm2 info dobacksoft-backend`
3. Ajustar permisos: `chmod 755 /home/doback/datosDoback`
4. Ajustar propietario si es necesario: `chown -R usuario:usuario /home/doback/datosDoback`

---

### **Problema 5: Backend Se Reinicia Constantemente**

**Síntomas:**
- PM2 muestra reinicios constantes
- Los cron jobs no tienen tiempo de ejecutarse

**Solución:**
1. Verificar errores: `pm2 logs dobacksoft-backend --err --lines 100`
2. Verificar memoria: `pm2 monit`
3. Verificar configuración de PM2: `pm2 show dobacksoft-backend`

---

## 📝 CHECKLIST DE VERIFICACIÓN

Antes de reportar que la ingesta automática no funciona, verificar:

- [ ] El backend está corriendo (`pm2 status`)
- [ ] `INGESTION_DATA_FOLDER` está configurado en `.env`
- [ ] El directorio `/home/doback/datosDoback` existe
- [ ] El directorio tiene permisos de lectura
- [ ] La zona horaria del servidor es `Europe/Madrid`
- [ ] Los cron jobs se inicializan al arrancar el backend (ver logs)
- [ ] Los logs muestran ejecuciones de ingesta automática (en horarios 00:30-04:30)
- [ ] La ejecución manual funciona (`scanAndEnqueue.ts` y `processPending.ts`)
- [ ] Los archivos están en la estructura correcta

---

## 🔧 COMANDOS RÁPIDOS DE SOLUCIÓN

```bash
# 1. Ejecutar diagnóstico completo
bash /root/dobacksoft/scripts/utils/diagnosticar-y-reparar-ingesta-vps.sh

# 2. Configurar INGESTION_DATA_FOLDER si falta
echo "INGESTION_DATA_FOLDER=/home/doback/datosDoback" >> /root/dobacksoft/.env

# 3. Crear directorio si no existe
mkdir -p /home/doback/datosDoback
chmod 755 /home/doback/datosDoback

# 4. Configurar zona horaria
sudo timedatectl set-timezone Europe/Madrid

# 5. Reiniciar backend
pm2 restart dobacksoft-backend

# 6. Verificar logs
pm2 logs dobacksoft-backend --lines 100 | grep -i "cron\|ingesta"

# 7. Probar ejecución manual
cd /root/dobacksoft/backend
npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts
npm run ts-node src/scripts/ingestion/processPending.ts
```

---

## 📞 SIGUIENTE PASO

Si después de seguir todos los pasos anteriores la ingesta automática sigue sin funcionar:

1. **Recopilar información completa:**
   ```bash
   # Logs completos
   pm2 logs dobacksoft-backend --lines 1000 > /tmp/backend-logs.txt
   
   # Configuración
   cat /root/dobacksoft/.env > /tmp/env-config.txt
   
   # Estado del sistema
   pm2 status > /tmp/pm2-status.txt
   timedatectl > /tmp/timezone.txt
   ```

2. **Probar ejecución manual completa y capturar salida:**
   ```bash
   cd /root/dobacksoft/backend
   npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts > /tmp/scan-output.txt 2>&1
   npm run ts-node src/scripts/ingestion/processPending.ts > /tmp/process-output.txt 2>&1
   ```

3. **Revisar los archivos generados para identificar el problema específico**

---

## 📚 DOCUMENTACIÓN RELACIONADA

- `docs/BACKEND/DIAGNOSTICO_INGESTA_AUTOMATICA_VPS.md` - Diagnóstico detallado
- `scripts/utils/verificar-ingesta-automatica.sh` - Script de verificación básica
- `scripts/utils/diagnosticar-y-reparar-ingesta-vps.sh` - Script de diagnóstico y reparación

