# 🔍 Comandos para Verificar Ingesta Automática en VPS

## ⚠️ IMPORTANTE: Usuario y Permisos

Si estás como usuario `doback`, PM2 probablemente está corriendo con `root`. Usa `sudo` cuando sea necesario.

---

## ✅ VERIFICACIÓN RÁPIDA (Con sudo)

### **1. Verificar Estado del Backend**

```bash
# Si PM2 está con root
sudo pm2 status | grep dobacksoft-backend

# O ver todos los procesos
sudo pm2 list
```

### **2. Verificar Inicialización de Cron Jobs**

```bash
# Ver logs del backend (con sudo si es necesario)
sudo pm2 logs dobacksoft-backend --lines 500 --nostream | grep -i "inicializando cron\|cron jobs de ingesta"

# Deberías ver:
# 🕐 Inicializando cron jobs del sistema
# ✅ Cron jobs de ingesta automática configurados (00:30, 01:30, 02:30, 03:30, 04:30)
```

### **3. Verificar Ejecuciones Recientes**

```bash
# Buscar ejecuciones de ingesta automática
sudo pm2 logs dobacksoft-backend --lines 2000 --nostream | grep "Ejecutando ingesta automática" | tail -3
```

### **4. Verificar Configuración**

```bash
# Ver INGESTION_DATA_FOLDER (con sudo si es necesario)
sudo cat /root/dobacksoft/.env | grep INGESTION_DATA_FOLDER

# O si tienes acceso al archivo
cat ~/.env 2>/dev/null | grep INGESTION_DATA_FOLDER || sudo cat /root/dobacksoft/.env | grep INGESTION_DATA_FOLDER
```

### **5. Verificar Directorio**

```bash
# Verificar que existe y tiene permisos
ls -ld /home/doback/datosDoback
```

---

## 🧪 PRUEBA MANUAL (Para Verificar que Funciona)

```bash
# Ir al directorio del backend
cd /root/dobacksoft/backend

# O si no tienes acceso, usar sudo
sudo -i
cd /root/dobacksoft/backend

# 1. Escanear archivos
npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts

# 2. Procesar jobs
npm run ts-node src/scripts/ingestion/processPending.ts
```

---

## 📊 VERIFICACIÓN COMPLETA (Script Mejorado)

Ejecuta este script que maneja permisos automáticamente:

```bash
cat > /tmp/verificar-ingesta-completo.sh << 'EOF'
#!/bin/bash
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo "========================================"
echo "  VERIFICACIÓN DE INGESTA AUTOMÁTICA"
echo "========================================"
echo ""

# Detectar si necesitamos sudo
USE_SUDO=""
if [ "$EUID" -ne 0 ]; then
    if sudo -n true 2>/dev/null; then
        USE_SUDO="sudo"
    fi
fi

# 1. Estado del backend
echo "1. ESTADO DEL BACKEND:"
if $USE_SUDO pm2 list 2>/dev/null | grep -q "dobacksoft-backend.*online"; then
    echo -e "${GREEN}✅ Backend corriendo${NC}"
    $USE_SUDO pm2 list | grep dobacksoft-backend
else
    echo -e "${RED}❌ Backend NO está corriendo o no se encontró${NC}"
    echo "   Intentando ver todos los procesos PM2:"
    $USE_SUDO pm2 list 2>/dev/null || echo "   ⚠️ No se puede acceder a PM2"
fi
echo ""

# 2. Cron jobs inicializados
echo "2. CRON JOBS INICIALIZADOS:"
CRON_INIT=$($USE_SUDO pm2 logs dobacksoft-backend --lines 500 --nostream 2>/dev/null | grep -i "Inicializando cron jobs" | tail -1)
if [ -n "$CRON_INIT" ]; then
    echo -e "${GREEN}✅ Cron jobs inicializados${NC}"
    echo "   $CRON_INIT"
else
    echo -e "${YELLOW}⚠️ No se encontró inicialización de cron jobs en logs recientes${NC}"
    echo "   Esto puede ser normal si el backend se reinició hace poco"
fi
echo ""

# 3. Configuración de cron jobs
echo "3. CONFIGURACIÓN DE CRON JOBS:"
CRON_CONFIG=$($USE_SUDO pm2 logs dobacksoft-backend --lines 500 --nostream 2>/dev/null | grep -i "Cron jobs de ingesta automática configurados" | tail -1)
if [ -n "$CRON_CONFIG" ]; then
    echo -e "${GREEN}✅ Configuración encontrada${NC}"
    echo "   $CRON_CONFIG"
else
    echo -e "${YELLOW}⚠️ Configuración no encontrada${NC}"
fi
echo ""

# 4. Ejecuciones recientes
echo "4. EJECUCIONES RECIENTES:"
LAST_EXEC=$($USE_SUDO pm2 logs dobacksoft-backend --lines 2000 --nostream 2>/dev/null | grep "Ejecutando ingesta automática" | tail -1)
if [ -n "$LAST_EXEC" ]; then
    echo -e "${GREEN}✅ Última ejecución encontrada:${NC}"
    echo "   $LAST_EXEC"
else
    echo -e "${YELLOW}⚠️ No se encontraron ejecuciones recientes${NC}"
    echo "   Los cron jobs se ejecutan a las 00:30, 01:30, 02:30, 03:30, 04:30"
    echo "   Si es fuera de esos horarios, es normal no ver ejecuciones"
fi
echo ""

# 5. Configuración
echo "5. CONFIGURACIÓN:"
if [ -f "/root/dobacksoft/.env" ]; then
    INGESTION_FOLDER=$($USE_SUDO grep "^INGESTION_DATA_FOLDER=" /root/dobacksoft/.env 2>/dev/null | cut -d '=' -f2 | tr -d ' "' | head -1)
    if [ -n "$INGESTION_FOLDER" ]; then
        echo -e "${GREEN}✅ INGESTION_DATA_FOLDER: $INGESTION_FOLDER${NC}"
    else
        echo -e "${RED}❌ INGESTION_DATA_FOLDER no configurado${NC}"
    fi
else
    echo -e "${YELLOW}⚠️ Archivo .env no encontrado en /root/dobacksoft/.env${NC}"
fi
echo ""

# 6. Directorio
echo "6. DIRECTORIO DE INGESTA:"
if [ -n "$INGESTION_FOLDER" ]; then
    if [ -d "$INGESTION_FOLDER" ]; then
        echo -e "${GREEN}✅ Directorio existe: $INGESTION_FOLDER${NC}"
        ls -ld "$INGESTION_FOLDER" 2>/dev/null || $USE_SUDO ls -ld "$INGESTION_FOLDER" 2>/dev/null
    else
        echo -e "${RED}❌ Directorio NO existe: $INGESTION_FOLDER${NC}"
    fi
else
    # Intentar con ruta por defecto
    DEFAULT_FOLDER="/home/doback/datosDoback"
    if [ -d "$DEFAULT_FOLDER" ]; then
        echo -e "${GREEN}✅ Directorio por defecto existe: $DEFAULT_FOLDER${NC}"
        ls -ld "$DEFAULT_FOLDER"
    else
        echo -e "${YELLOW}⚠️ Directorio por defecto no encontrado: $DEFAULT_FOLDER${NC}"
    fi
fi
echo ""

# 7. Errores recientes
echo "7. ERRORES RECIENTES:"
ERRORS=$($USE_SUDO pm2 logs dobacksoft-backend --err --lines 20 --nostream 2>/dev/null | tail -5)
if [ -n "$ERRORS" ]; then
    echo -e "${YELLOW}⚠️ Errores encontrados:${NC}"
    echo "$ERRORS"
else
    echo -e "${GREEN}✅ No se encontraron errores recientes${NC}"
fi
echo ""

echo "========================================"
echo "  RESUMEN"
echo "========================================"
echo ""
echo "✅ Si los puntos 1, 2 y 3 están en verde, la ingesta automática está configurada"
echo ""
echo "📝 Para probar manualmente:"
echo "   sudo -i"
echo "   cd /root/dobacksoft/backend"
echo "   npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts"
echo "   npm run ts-node src/scripts/ingestion/processPending.ts"
echo ""
EOF

chmod +x /tmp/verificar-ingesta-completo.sh
/tmp/verificar-ingesta-completo.sh
```

---

## 🔧 COMANDOS RÁPIDOS CON SUDO

```bash
# 1. Ver estado
sudo pm2 status

# 2. Ver logs recientes
sudo pm2 logs dobacksoft-backend --lines 50

# 3. Ver si cron jobs se inicializaron
sudo pm2 logs dobacksoft-backend --lines 200 | grep -i "cron"

# 4. Ver configuración
sudo cat /root/dobacksoft/.env | grep INGESTION_DATA_FOLDER

# 5. Ver directorio
ls -ld /home/doback/datosDoback
```

---

## 🎯 VERIFICACIÓN MÁS SIMPLE

Si solo quieres verificar rápidamente:

```bash
# Ver si el backend está corriendo
sudo pm2 list | grep dobacksoft

# Ver últimos logs (busca "Inicializando cron jobs")
sudo pm2 logs dobacksoft-backend --lines 100 | grep -i "cron\|ingesta"
```



