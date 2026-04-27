#!/bin/bash
# Script de verificación de ingesta automática en VPS

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo "========================================"
echo "  VERIFICACIÓN DE INGESTA AUTOMÁTICA"
echo "========================================"
echo ""

# 1. Verificar que el backend está corriendo
echo "1. Verificando estado del backend..."
if command -v pm2 &> /dev/null; then
    BACKEND_STATUS=$(pm2 list | grep dobacksoft-backend | awk '{print $10}' || echo "NOT_FOUND")
    if [ "$BACKEND_STATUS" = "online" ]; then
        echo -e "${GREEN}   ✅ Backend corriendo (PM2)${NC}"
    else
        echo -e "${RED}   ❌ Backend NO está corriendo${NC}"
        echo "   Estado: $BACKEND_STATUS"
    fi
else
    echo -e "${YELLOW}   ⚠️ PM2 no encontrado, verificando proceso manualmente...${NC}"
    if pgrep -f "dobacksoft-backend" > /dev/null; then
        echo -e "${GREEN}   ✅ Proceso backend encontrado${NC}"
    else
        echo -e "${RED}   ❌ Proceso backend NO encontrado${NC}"
    fi
fi
echo ""

# 2. Verificar inicialización de cron jobs
echo "2. Verificando inicialización de cron jobs..."
if command -v pm2 &> /dev/null; then
    CRON_INIT=$(pm2 logs dobacksoft-backend --lines 500 --nostream 2>/dev/null | grep -i "Inicializando cron jobs" | tail -1)
    if [ -n "$CRON_INIT" ]; then
        echo -e "${GREEN}   ✅ Cron jobs inicializados${NC}"
        echo "   Última inicialización encontrada en logs"
    else
        echo -e "${RED}   ❌ NO se encontró inicialización de cron jobs en logs${NC}"
        echo "   Verificar que initializeCronJobs() se llama en backend/src/index.ts"
    fi
    
    CRON_CONFIG=$(pm2 logs dobacksoft-backend --lines 500 --nostream 2>/dev/null | grep -i "Cron jobs de ingesta automática configurados" | tail -1)
    if [ -n "$CRON_CONFIG" ]; then
        echo -e "${GREEN}   ✅ Configuración de cron jobs encontrada${NC}"
    else
        echo -e "${YELLOW}   ⚠️ Configuración de cron jobs no encontrada en logs recientes${NC}"
    fi
else
    echo -e "${YELLOW}   ⚠️ No se puede verificar (PM2 no disponible)${NC}"
fi
echo ""

# 3. Verificar configuración de rutas
echo "3. Verificando configuración de rutas..."
ENV_FILE="/root/dobacksoft/.env"
if [ -f "$ENV_FILE" ]; then
    INGESTION_FOLDER=$(grep "^INGESTION_DATA_FOLDER=" "$ENV_FILE" 2>/dev/null | cut -d '=' -f2 | tr -d ' "' | head -1)
    if [ -n "$INGESTION_FOLDER" ]; then
        echo -e "${GREEN}   ✅ INGESTION_DATA_FOLDER configurado: $INGESTION_FOLDER${NC}"
        
        # Verificar que el directorio existe
        if [ -d "$INGESTION_FOLDER" ]; then
            echo -e "${GREEN}   ✅ Directorio existe: $INGESTION_FOLDER${NC}"
            
            # Verificar permisos
            if [ -r "$INGESTION_FOLDER" ]; then
                echo -e "${GREEN}   ✅ Directorio tiene permisos de lectura${NC}"
            else
                echo -e "${RED}   ❌ Directorio NO tiene permisos de lectura${NC}"
            fi
        else
            echo -e "${RED}   ❌ Directorio NO existe: $INGESTION_FOLDER${NC}"
        fi
    else
        echo -e "${RED}   ❌ INGESTION_DATA_FOLDER NO configurado en .env${NC}"
        echo "   Agregar: INGESTION_DATA_FOLDER=/home/doback/datosDoback"
    fi
else
    echo -e "${RED}   ❌ Archivo .env no encontrado: $ENV_FILE${NC}"
fi
echo ""

# 4. Verificar zona horaria
echo "4. Verificando zona horaria..."
if command -v timedatectl &> /dev/null; then
    TIMEZONE=$(timedatectl | grep "Time zone" | awk '{print $3}')
    if [ "$TIMEZONE" = "Europe/Madrid" ]; then
        echo -e "${GREEN}   ✅ Zona horaria correcta: $TIMEZONE${NC}"
    else
        echo -e "${YELLOW}   ⚠️ Zona horaria: $TIMEZONE (debería ser Europe/Madrid)${NC}"
        echo "   Configurar con: sudo timedatectl set-timezone Europe/Madrid"
    fi
else
    CURRENT_TIMEZONE=$(date +%Z)
    echo -e "${YELLOW}   ⚠️ Zona horaria actual: $CURRENT_TIMEZONE${NC}"
fi
echo ""

# 5. Verificar ejecuciones recientes de ingesta
echo "5. Verificando ejecuciones recientes de ingesta..."
if command -v pm2 &> /dev/null; then
    LAST_EXECUTION=$(pm2 logs dobacksoft-backend --lines 1000 --nostream 2>/dev/null | grep "Ejecutando ingesta automática" | tail -1)
    if [ -n "$LAST_EXECUTION" ]; then
        echo -e "${GREEN}   ✅ Ejecución encontrada en logs${NC}"
        echo "   $LAST_EXECUTION"
    else
        echo -e "${YELLOW}   ⚠️ NO se encontraron ejecuciones recientes en logs${NC}"
        echo "   Los cron jobs se ejecutan a las 00:30, 01:30, 02:30, 03:30, 04:30"
    fi
else
    echo -e "${YELLOW}   ⚠️ No se puede verificar (PM2 no disponible)${NC}"
fi
echo ""

# 6. Verificar errores recientes
echo "6. Verificando errores recientes..."
if command -v pm2 &> /dev/null; then
    ERRORS=$(pm2 logs dobacksoft-backend --err --lines 100 --nostream 2>/dev/null | grep -i "error\|fail" | tail -5)
    if [ -n "$ERRORS" ]; then
        echo -e "${YELLOW}   ⚠️ Errores encontrados en logs:${NC}"
        echo "$ERRORS" | while read -r line; do
            echo "   $line"
        done
    else
        echo -e "${GREEN}   ✅ No se encontraron errores recientes${NC}"
    fi
else
    echo -e "${YELLOW}   ⚠️ No se puede verificar (PM2 no disponible)${NC}"
fi
echo ""

# 7. Resumen y recomendaciones
echo "========================================"
echo "  RESUMEN Y RECOMENDACIONES"
echo "========================================"
echo ""

# Contar problemas encontrados
PROBLEMS=0

if [ "$BACKEND_STATUS" != "online" ] && [ -z "$(pgrep -f dobacksoft-backend)" ]; then
    echo -e "${RED}❌ PROBLEMA: Backend no está corriendo${NC}"
    echo "   Solución: pm2 start dobacksoft-backend"
    PROBLEMS=$((PROBLEMS + 1))
fi

if [ -z "$CRON_INIT" ]; then
    echo -e "${RED}❌ PROBLEMA: Cron jobs no se inicializaron${NC}"
    echo "   Solución: Reiniciar backend y verificar logs"
    PROBLEMS=$((PROBLEMS + 1))
fi

if [ -z "$INGESTION_FOLDER" ]; then
    echo -e "${RED}❌ PROBLEMA: INGESTION_DATA_FOLDER no configurado${NC}"
    echo "   Solución: Agregar INGESTION_DATA_FOLDER=/home/doback/datosDoback en .env"
    PROBLEMS=$((PROBLEMS + 1))
fi

if [ -n "$INGESTION_FOLDER" ] && [ ! -d "$INGESTION_FOLDER" ]; then
    echo -e "${RED}❌ PROBLEMA: Directorio de ingesta no existe${NC}"
    echo "   Solución: Crear directorio: mkdir -p $INGESTION_FOLDER"
    PROBLEMS=$((PROBLEMS + 1))
fi

if [ "$PROBLEMS" -eq 0 ]; then
    echo -e "${GREEN}✅ No se encontraron problemas críticos${NC}"
    echo ""
    echo "Si la ingesta automática sigue sin funcionar:"
    echo "1. Verificar que los archivos están en: $INGESTION_FOLDER"
    echo "2. Esperar a horario de ejecución (00:30, 01:30, 02:30, 03:30, 04:30)"
    echo "3. Probar ejecución manual:"
    echo "   cd /root/dobacksoft/backend"
    echo "   npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts"
    echo "   npm run ts-node src/scripts/ingestion/processPending.ts 10"
else
    echo ""
    echo -e "${YELLOW}⚠️ Se encontraron $PROBLEMS problema(s)${NC}"
    echo "Revisar las soluciones sugeridas arriba"
fi

echo ""
echo "Para más información, ver:"
echo "docs/BACKEND/DIAGNOSTICO_INGESTA_AUTOMATICA_VPS.md"

