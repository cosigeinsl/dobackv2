#!/bin/bash
# Script de diagnóstico y reparación de ingesta automática en VPS
# Este script identifica y repara problemas comunes de la ingesta automática

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

PROJECT_ROOT="/root/dobacksoft"
ENV_FILE="$PROJECT_ROOT/.env"
BACKEND_DIR="$PROJECT_ROOT/backend"
DEFAULT_INGESTION_FOLDER="/home/doback/datosDoback"

echo "========================================"
echo "  DIAGNÓSTICO Y REPARACIÓN DE INGESTA"
echo "  AUTOMÁTICA EN VPS"
echo "========================================"
echo ""

# Contador de problemas encontrados
PROBLEMS=0
FIXES_APPLIED=0

# Función para mostrar problemas
show_problem() {
    echo -e "${RED}❌ PROBLEMA: $1${NC}"
    PROBLEMS=$((PROBLEMS + 1))
}

# Función para mostrar advertencias
show_warning() {
    echo -e "${YELLOW}⚠️ ADVERTENCIA: $1${NC}"
}

# Función para mostrar éxito
show_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

# Función para mostrar información
show_info() {
    echo -e "${BLUE}ℹ️ $1${NC}"
}

# 1. Verificar que el proyecto existe
echo "1. Verificando estructura del proyecto..."
if [ ! -d "$PROJECT_ROOT" ]; then
    show_problem "Directorio del proyecto no encontrado: $PROJECT_ROOT"
    echo "   Ajustar PROJECT_ROOT en el script si es necesario"
    exit 1
else
    show_success "Proyecto encontrado: $PROJECT_ROOT"
fi

if [ ! -d "$BACKEND_DIR" ]; then
    show_problem "Directorio backend no encontrado: $BACKEND_DIR"
    exit 1
else
    show_success "Backend encontrado: $BACKEND_DIR"
fi
echo ""

# 2. Verificar que el backend está corriendo
echo "2. Verificando estado del backend..."
BACKEND_RUNNING=false
if command -v pm2 &> /dev/null; then
    BACKEND_STATUS=$(pm2 list 2>/dev/null | grep dobacksoft-backend | awk '{print $10}' || echo "NOT_FOUND")
    if [ "$BACKEND_STATUS" = "online" ]; then
        show_success "Backend corriendo (PM2: online)"
        BACKEND_RUNNING=true
    else
        show_problem "Backend NO está corriendo (PM2: $BACKEND_STATUS)"
        echo "   Solución: pm2 start $BACKEND_DIR/ecosystem.config.js || pm2 start npm --name dobacksoft-backend -- start"
    fi
else
    if pgrep -f "dobacksoft-backend" > /dev/null; then
        show_success "Proceso backend encontrado"
        BACKEND_RUNNING=true
    else
        show_problem "Backend NO está corriendo"
    fi
fi
echo ""

# 3. Verificar archivo .env
echo "3. Verificando archivo .env..."
if [ ! -f "$ENV_FILE" ]; then
    show_problem "Archivo .env no encontrado: $ENV_FILE"
    echo "   Creando archivo .env desde env.example..."
    if [ -f "$PROJECT_ROOT/env.example" ]; then
        cp "$PROJECT_ROOT/env.example" "$ENV_FILE"
        show_success "Archivo .env creado desde env.example"
        FIXES_APPLIED=$((FIXES_APPLIED + 1))
        echo "   ⚠️ IMPORTANTE: Configurar variables necesarias en $ENV_FILE"
    else
        show_problem "env.example no encontrado, no se puede crear .env automáticamente"
    fi
else
    show_success "Archivo .env encontrado: $ENV_FILE"
fi
echo ""

# 4. Verificar y configurar INGESTION_DATA_FOLDER
echo "4. Verificando configuración de INGESTION_DATA_FOLDER..."
if [ -f "$ENV_FILE" ]; then
    INGESTION_FOLDER=$(grep "^INGESTION_DATA_FOLDER=" "$ENV_FILE" 2>/dev/null | cut -d '=' -f2 | tr -d ' "' | head -1)
    
    if [ -z "$INGESTION_FOLDER" ]; then
        show_problem "INGESTION_DATA_FOLDER no configurado en .env"
        echo "   Agregando INGESTION_DATA_FOLDER=$DEFAULT_INGESTION_FOLDER..."
        
        # Agregar al final del archivo
        echo "" >> "$ENV_FILE"
        echo "# Ingesta Automática Configuration" >> "$ENV_FILE"
        echo "INGESTION_DATA_FOLDER=$DEFAULT_INGESTION_FOLDER" >> "$ENV_FILE"
        
        show_success "INGESTION_DATA_FOLDER agregado: $DEFAULT_INGESTION_FOLDER"
        FIXES_APPLIED=$((FIXES_APPLIED + 1))
        INGESTION_FOLDER="$DEFAULT_INGESTION_FOLDER"
    else
        show_success "INGESTION_DATA_FOLDER configurado: $INGESTION_FOLDER"
    fi
    
    # Verificar que el directorio existe
    if [ -n "$INGESTION_FOLDER" ]; then
        if [ ! -d "$INGESTION_FOLDER" ]; then
            show_warning "Directorio de ingesta no existe: $INGESTION_FOLDER"
            echo "   Creando directorio..."
            mkdir -p "$INGESTION_FOLDER"
            if [ $? -eq 0 ]; then
                show_success "Directorio creado: $INGESTION_FOLDER"
                FIXES_APPLIED=$((FIXES_APPLIED + 1))
            else
                show_problem "No se pudo crear el directorio: $INGESTION_FOLDER"
                echo "   Intentar manualmente: mkdir -p $INGESTION_FOLDER"
            fi
        else
            show_success "Directorio existe: $INGESTION_FOLDER"
        fi
        
        # Verificar permisos
        if [ -r "$INGESTION_FOLDER" ]; then
            show_success "Directorio tiene permisos de lectura"
        else
            show_warning "Directorio NO tiene permisos de lectura"
            echo "   Ajustando permisos..."
            chmod 755 "$INGESTION_FOLDER"
            if [ $? -eq 0 ]; then
                show_success "Permisos ajustados"
                FIXES_APPLIED=$((FIXES_APPLIED + 1))
            fi
        fi
    fi
else
    show_problem "No se puede verificar INGESTION_DATA_FOLDER (archivo .env no existe)"
fi
echo ""

# 5. Verificar inicialización de cron jobs
echo "5. Verificando inicialización de cron jobs..."
if [ "$BACKEND_RUNNING" = true ] && command -v pm2 &> /dev/null; then
    CRON_INIT=$(pm2 logs dobacksoft-backend --lines 500 --nostream 2>/dev/null | grep -i "Inicializando cron jobs" | tail -1)
    if [ -n "$CRON_INIT" ]; then
        show_success "Cron jobs inicializados (encontrado en logs)"
    else
        show_warning "NO se encontró inicialización de cron jobs en logs recientes"
        echo "   Esto puede ser normal si el backend se reinició hace poco"
        echo "   Verificar que initializeCronJobs() se llama en backend/src/index.ts"
    fi
    
    CRON_CONFIG=$(pm2 logs dobacksoft-backend --lines 500 --nostream 2>/dev/null | grep -i "Cron jobs de ingesta automática configurados" | tail -1)
    if [ -n "$CRON_CONFIG" ]; then
        show_success "Configuración de cron jobs encontrada en logs"
    else
        show_warning "Configuración de cron jobs no encontrada en logs recientes"
    fi
else
    show_warning "No se puede verificar cron jobs (backend no está corriendo o PM2 no disponible)"
fi
echo ""

# 6. Verificar zona horaria
echo "6. Verificando zona horaria..."
if command -v timedatectl &> /dev/null; then
    TIMEZONE=$(timedatectl | grep "Time zone" | awk '{print $3}')
    if [ "$TIMEZONE" = "Europe/Madrid" ]; then
        show_success "Zona horaria correcta: $TIMEZONE"
    else
        show_warning "Zona horaria: $TIMEZONE (debería ser Europe/Madrid)"
        echo "   ¿Configurar zona horaria a Europe/Madrid? (s/n)"
        read -r response
        if [ "$response" = "s" ] || [ "$response" = "S" ]; then
            sudo timedatectl set-timezone Europe/Madrid
            if [ $? -eq 0 ]; then
                show_success "Zona horaria configurada a Europe/Madrid"
                FIXES_APPLIED=$((FIXES_APPLIED + 1))
            else
                show_problem "No se pudo configurar la zona horaria (requiere sudo)"
            fi
        fi
    fi
else
    CURRENT_TIMEZONE=$(date +%Z)
    show_warning "No se puede verificar zona horaria automáticamente (timedatectl no disponible)"
    show_info "Zona horaria actual: $CURRENT_TIMEZONE"
fi
echo ""

# 7. Verificar código de inicialización de cron jobs
echo "7. Verificando código de inicialización..."
if [ -f "$BACKEND_DIR/src/index.ts" ]; then
    if grep -q "initializeCronJobs" "$BACKEND_DIR/src/index.ts"; then
        show_success "initializeCronJobs() encontrado en backend/src/index.ts"
    else
        show_problem "initializeCronJobs() NO encontrado en backend/src/index.ts"
        echo "   El backend no está inicializando los cron jobs automáticamente"
    fi
else
    show_problem "Archivo backend/src/index.ts no encontrado"
fi
echo ""

# 8. Verificar ejecuciones recientes
echo "8. Verificando ejecuciones recientes de ingesta..."
if [ "$BACKEND_RUNNING" = true ] && command -v pm2 &> /dev/null; then
    LAST_EXECUTION=$(pm2 logs dobacksoft-backend --lines 1000 --nostream 2>/dev/null | grep "Ejecutando ingesta automática" | tail -1)
    if [ -n "$LAST_EXECUTION" ]; then
        show_success "Ejecución encontrada en logs:"
        echo "   $LAST_EXECUTION"
    else
        show_warning "NO se encontraron ejecuciones recientes en logs"
        echo "   Los cron jobs se ejecutan a las 00:30, 01:30, 02:30, 03:30, 04:30 (hora Madrid)"
        echo "   Si es fuera de esos horarios, es normal no ver ejecuciones"
    fi
else
    show_warning "No se puede verificar ejecuciones (backend no está corriendo o PM2 no disponible)"
fi
echo ""

# 9. Resumen y recomendaciones
echo "========================================"
echo "  RESUMEN"
echo "========================================"
echo ""

if [ $PROBLEMS -eq 0 ]; then
    show_success "No se encontraron problemas críticos"
    echo ""
    if [ $FIXES_APPLIED -gt 0 ]; then
        show_info "Se aplicaron $FIXES_APPLIED corrección(es)"
        echo ""
        if [ "$BACKEND_RUNNING" = true ]; then
            echo "¿Reiniciar el backend para aplicar cambios? (s/n)"
            read -r response
            if [ "$response" = "s" ] || [ "$response" = "S" ]; then
                if command -v pm2 &> /dev/null; then
                    pm2 restart dobacksoft-backend
                    show_success "Backend reiniciado"
                else
                    show_warning "PM2 no disponible, reiniciar backend manualmente"
                fi
            fi
        fi
    fi
    
    echo ""
    echo "Si la ingesta automática sigue sin funcionar:"
    echo "1. Verificar que los archivos están en: ${INGESTION_FOLDER:-$DEFAULT_INGESTION_FOLDER}"
    echo "2. Esperar a horario de ejecución (00:30, 01:30, 02:30, 03:30, 04:30 hora Madrid)"
    echo "3. Probar ejecución manual:"
    echo "   cd $BACKEND_DIR"
    echo "   npm run ts-node src/scripts/ingestion/scanAndEnqueue.ts"
    echo "   npm run ts-node src/scripts/ingestion/processPending.ts"
else
    echo -e "${RED}Se encontraron $PROBLEMS problema(s)${NC}"
    echo ""
    echo "Soluciones recomendadas:"
    echo ""
    
    if [ "$BACKEND_RUNNING" = false ]; then
        echo "1. Iniciar el backend:"
        echo "   cd $BACKEND_DIR"
        echo "   pm2 start npm --name dobacksoft-backend -- start"
        echo ""
    fi
    
    if [ ! -f "$ENV_FILE" ] || [ -z "$INGESTION_FOLDER" ]; then
        echo "2. Configurar INGESTION_DATA_FOLDER en $ENV_FILE:"
        echo "   INGESTION_DATA_FOLDER=$DEFAULT_INGESTION_FOLDER"
        echo ""
    fi
    
    if [ -n "$INGESTION_FOLDER" ] && [ ! -d "$INGESTION_FOLDER" ]; then
        echo "3. Crear directorio de ingesta:"
        echo "   mkdir -p $INGESTION_FOLDER"
        echo "   chmod 755 $INGESTION_FOLDER"
        echo ""
    fi
    
    echo "4. Reiniciar el backend después de aplicar correcciones:"
    echo "   pm2 restart dobacksoft-backend"
    echo ""
fi

echo ""
echo "Para más información, ver:"
echo "docs/BACKEND/DIAGNOSTICO_INGESTA_AUTOMATICA_VPS.md"
echo ""

