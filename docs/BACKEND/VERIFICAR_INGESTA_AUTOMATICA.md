# ✅ VERIFICAR QUE LA INGESTA AUTOMÁTICA FUNCIONA

## 🔍 VERIFICACIÓN INMEDIATA

### **1. Verificar que los Cron Jobs se Inicializaron**

```bash
# Ver logs del backend buscando inicialización de cron jobs
pm2 logs dobacksoft-backend --lines 200 | grep -i "inicializando cron\|cron jobs de ingesta"

# Deberías ver:
# 🕐 Inicializando cron jobs del sistema
# ✅ Cron jobs de ingesta automática configurados (00:30, 01:30, 02:30, 03:30, 04:30)
# ✅ Todos los cron jobs inicializados correctamente
```

**Si NO aparece:**
- El backend no inició correctamente
- Reiniciar: `pm2 restart dobacksoft-backend`
- Ver errores: `pm2 logs dobacksoft-backend --err --lines 50`

---

### **2. Verificar Estado del Backend**

```bash
# Ver estado de PM2
pm2 status

# Debe mostrar: "online" para dobacksoft-backend
```

---

### **3. Verificar Configuración**

```bash
# Verificar que INGESTION_DATA_FOLDER está configurado
cat /root/dobacksoft/.env | grep INGESTION_DATA_FOLDER

# Debe mostrar: INGESTION_DATA_FOLDER=/home/doback/datosDoback

# Verificar que el directorio existe
ls -la /home/doback/datosDoback

# Verificar estructura (debe haber carpetas de organizaciones)
ls -la /home/doback/datosDoback/
```

---

## 🧪 PRUEBA MANUAL (Para Verificar que Funciona)

### **Opción 1: Ejecutar Escaneo y Procesamiento Manual**

```bash
cd /root/dobacksoft/backend

# 1. Escanear archivos y crear jobs
npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts

# Deberías ver:
# ✅ Archivos detectados: X
# ✅ Jobs creados: Y

# 2. Procesar jobs pendientes
npm run ts-node src/scripts/ingestion/processPending.ts

# Deberías ver:
# ✅ Archivos procesados: X
# ✅ Sesiones creadas: Y
```

### **Opción 2: Usar Endpoints de la API**

```bash
# Escanear archivos (requiere autenticación)
curl -X POST http://localhost:9998/api/ingestion/scan \
  -H "Authorization: Bearer TU_TOKEN" \
  -H "Content-Type: application/json"

# Procesar jobs pendientes
curl -X POST http://localhost:9998/api/ingestion/process \
  -H "Authorization: Bearer TU_TOKEN" \
  -H "Content-Type: application/json"
```

---

## ⏰ VERIFICAR EJECUCIONES AUTOMÁTICAS

### **Los Cron Jobs se Ejecutan en estos Horarios:**
- **00:30** (medianoche y media)
- **01:30**
- **02:30**
- **03:30**
- **04:30**

### **Ver Ejecuciones Pasadas**

```bash
# Buscar ejecuciones de ingesta automática en logs
pm2 logs dobacksoft-backend --lines 2000 | grep "Ejecutando ingesta automática"

# Deberías ver líneas como:
# ⏰ Ejecutando ingesta automática (00:30)
# ✅ Escaneo completado
# ✅ Procesamiento completado
```

### **Ver Ejecuciones en Tiempo Real (Durante Horario de Ejecución)**

```bash
# Ver logs en tiempo real y filtrar por ingesta
pm2 logs dobacksoft-backend | grep -i "ingesta\|ejecutando"

# O ver todos los logs en tiempo real
pm2 logs dobacksoft-backend
```

---

## 📊 VERIFICAR QUE LOS ARCHIVOS SE PROCESAN

### **1. Verificar Jobs en la Base de Datos**

```bash
# Conectar a PostgreSQL
psql -U doback -d dobacksoft

# Ver jobs pendientes
SELECT COUNT(*) FROM "IngestionJob" WHERE status = 'PENDING';

# Ver jobs completados recientemente
SELECT COUNT(*), DATE("completedAt") as fecha 
FROM "IngestionJob" 
WHERE status = 'COMPLETED' 
  AND "completedAt" > NOW() - INTERVAL '24 hours'
GROUP BY DATE("completedAt")
ORDER BY fecha DESC;

# Ver últimos jobs procesados
SELECT "fileName", status, "detectedAt", "completedAt" 
FROM "IngestionJob" 
ORDER BY "detectedAt" DESC 
LIMIT 10;

# Salir de PostgreSQL
\q
```

### **2. Verificar Sesiones Creadas**

```bash
psql -U doback -d dobacksoft

# Ver sesiones creadas recientemente
SELECT COUNT(*), DATE("startTime") as fecha 
FROM "Session" 
WHERE "createdAt" > NOW() - INTERVAL '24 hours'
GROUP BY DATE("startTime")
ORDER BY fecha DESC;

# Ver últimas sesiones
SELECT id, "vehicleId", "startTime", "endTime", "createdAt"
FROM "Session"
ORDER BY "createdAt" DESC
LIMIT 10;

\q
```

### **3. Ver Logs de Procesamiento**

```bash
# Ver logs detallados de ingesta (si existen)
ls -la /home/doback/datosDoback/logs/

# Ver último log de ingesta
ls -t /home/doback/datosDoback/logs/ingestion_*.log | head -1 | xargs cat | tail -50
```

---

## ✅ CHECKLIST DE VERIFICACIÓN

Ejecuta este script para verificar todo:

```bash
cat > /tmp/verificar-ingesta-completo.sh << 'EOF'
#!/bin/bash
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo "========================================"
echo "  VERIFICACIÓN COMPLETA DE INGESTA"
echo "========================================"
echo ""

# 1. Estado del backend
echo "1. ESTADO DEL BACKEND:"
if pm2 list | grep -q "dobacksoft-backend.*online"; then
    echo -e "${GREEN}✅ Backend corriendo${NC}"
else
    echo -e "${RED}❌ Backend NO está corriendo${NC}"
fi
echo ""

# 2. Cron jobs inicializados
echo "2. CRON JOBS INICIALIZADOS:"
CRON_INIT=$(pm2 logs dobacksoft-backend --lines 500 --nostream 2>/dev/null | grep -i "Inicializando cron jobs" | tail -1)
if [ -n "$CRON_INIT" ]; then
    echo -e "${GREEN}✅ Cron jobs inicializados${NC}"
else
    echo -e "${RED}❌ Cron jobs NO inicializados${NC}"
fi
echo ""

# 3. Configuración
echo "3. CONFIGURACIÓN:"
INGESTION_FOLDER=$(grep "^INGESTION_DATA_FOLDER=" /root/dobacksoft/.env 2>/dev/null | cut -d '=' -f2 | tr -d ' "')
if [ -n "$INGESTION_FOLDER" ]; then
    echo -e "${GREEN}✅ INGESTION_DATA_FOLDER: $INGESTION_FOLDER${NC}"
    if [ -d "$INGESTION_FOLDER" ]; then
        echo -e "${GREEN}✅ Directorio existe${NC}"
    else
        echo -e "${RED}❌ Directorio NO existe${NC}"
    fi
else
    echo -e "${RED}❌ INGESTION_DATA_FOLDER no configurado${NC}"
fi
echo ""

# 4. Ejecuciones recientes
echo "4. EJECUCIONES RECIENTES:"
LAST_EXEC=$(pm2 logs dobacksoft-backend --lines 2000 --nostream 2>/dev/null | grep "Ejecutando ingesta automática" | tail -1)
if [ -n "$LAST_EXEC" ]; then
    echo -e "${GREEN}✅ Última ejecución encontrada:${NC}"
    echo "   $LAST_EXEC"
else
    echo -e "${YELLOW}⚠️ No se encontraron ejecuciones recientes${NC}"
    echo "   (Los cron jobs se ejecutan a las 00:30, 01:30, 02:30, 03:30, 04:30)"
fi
echo ""

# 5. Jobs en BD
echo "5. JOBS EN BASE DE DATOS:"
PENDING_JOBS=$(psql -U doback -d dobacksoft -t -c "SELECT COUNT(*) FROM \"IngestionJob\" WHERE status = 'PENDING';" 2>/dev/null | tr -d ' ')
COMPLETED_24H=$(psql -U doback -d dobacksoft -t -c "SELECT COUNT(*) FROM \"IngestionJob\" WHERE status = 'COMPLETED' AND \"completedAt\" > NOW() - INTERVAL '24 hours';" 2>/dev/null | tr -d ' ')

if [ -n "$PENDING_JOBS" ]; then
    echo "   Jobs pendientes: $PENDING_JOBS"
fi
if [ -n "$COMPLETED_24H" ]; then
    echo "   Jobs completados (últimas 24h): $COMPLETED_24H"
fi
echo ""

echo "========================================"
echo "  RESUMEN"
echo "========================================"
echo ""
echo "✅ Si todos los puntos están en verde, la ingesta automática está configurada correctamente"
echo ""
echo "📝 Para probar manualmente:"
echo "   cd /root/dobacksoft/backend"
echo "   npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts"
echo "   npm run ts-node src/scripts/ingestion/processPending.ts"
echo ""
EOF

chmod +x /tmp/verificar-ingesta-completo.sh
/tmp/verificar-ingesta-completo.sh
```

---

## 🎯 VERIFICACIÓN RÁPIDA (1 Comando)

```bash
# Verificar todo de una vez
echo "=== ESTADO ===" && \
pm2 status | grep dobacksoft-backend && \
echo "" && \
echo "=== CRON JOBS ===" && \
pm2 logs dobacksoft-backend --lines 500 --nostream | grep -i "cron jobs de ingesta" | tail -1 && \
echo "" && \
echo "=== ÚLTIMA EJECUCIÓN ===" && \
pm2 logs dobacksoft-backend --lines 2000 --nostream | grep "Ejecutando ingesta automática" | tail -1 && \
echo "" && \
echo "=== CONFIGURACIÓN ===" && \
cat /root/dobacksoft/.env | grep INGESTION_DATA_FOLDER
```

---

## 🐛 SI ALGO NO FUNCIONA

### **Problema: No aparecen ejecuciones automáticas**

1. **Verificar zona horaria:**
   ```bash
   timedatectl
   # Debe ser: Europe/Madrid
   ```

2. **Verificar que el backend está corriendo 24/7:**
   ```bash
   pm2 status
   # Debe estar "online"
   ```

3. **Ver errores:**
   ```bash
   pm2 logs dobacksoft-backend --err --lines 100
   ```

### **Problema: Los archivos no se procesan**

1. **Verificar que hay archivos en el directorio:**
   ```bash
   find /home/doback/datosDoback -name "*.txt" | head -10
   ```

2. **Probar ejecución manual:**
   ```bash
   cd /root/dobacksoft/backend
   npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts
   ```

3. **Ver logs detallados:**
   ```bash
   pm2 logs dobacksoft-backend --lines 100 | grep -i "ingesta\|error"
   ```

---

## 📝 NOTAS IMPORTANTES

- **Los cron jobs solo se ejecutan en horarios específicos** (00:30, 01:30, 02:30, 03:30, 04:30)
- **Si es fuera de esos horarios**, es normal no ver ejecuciones recientes
- **Para probar inmediatamente**, usa la ejecución manual
- **Los logs se guardan** en `/home/doback/datosDoback/logs/` después de cada procesamiento

