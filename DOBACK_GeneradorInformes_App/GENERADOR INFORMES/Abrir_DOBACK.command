#!/bin/bash

# Script para abrir la aplicación DOBACK Generador de Informes
# Ejecutar con doble clic en macOS

# Obtener el directorio donde está este script
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

# Cambiar al directorio del proyecto
cd "$SCRIPT_DIR" || exit 1

# Abrir una nueva ventana de Terminal si se ejecuta desde Finder
if [ -z "$TERM_PROGRAM" ]; then
    osascript -e 'tell application "Terminal" to do script "cd \"'"$SCRIPT_DIR"'\" && bash \"'"$SCRIPT_DIR"'/Abrir_DOBACK.command\""'
    exit 0
fi

# Colores para mensajes
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo ""
echo "========================================="
echo "  DOBACK - Generador de Informes v2.0"
echo "========================================="
echo ""

# Verificar que Python está instalado
if ! command -v python3 &> /dev/null; then
    echo -e "${RED}❌ Error: Python 3 no está instalado${NC}"
    echo "Por favor, instala Python 3 desde https://www.python.org"
    echo ""
    read -p "Presiona Enter para salir..."
    exit 1
fi

# Verificar que Streamlit está instalado
if ! python3 -c "import streamlit" 2>/dev/null; then
    echo -e "${YELLOW}⚠️  Streamlit no está instalado${NC}"
    echo "Instalando dependencias..."
    echo ""
    
    if [ -f "requirements_v2.txt" ]; then
        python3 -m pip install -r requirements_v2.txt --quiet
        echo ""
        echo -e "${GREEN}✅ Dependencias instaladas${NC}"
        echo ""
    else
        echo -e "${RED}❌ Error: No se encontró requirements_v2.txt${NC}"
        read -p "Presiona Enter para salir..."
        exit 1
    fi
fi

echo -e "${GREEN}✅ Todo listo. Iniciando aplicación...${NC}"
echo ""
echo "La aplicación se abrirá en tu navegador en unos segundos."
echo "URL local: http://localhost:8501"
echo ""
echo "Para detener la aplicación, presiona Ctrl+C en esta ventana."
echo ""
echo "========================================="
echo ""

# Ejecutar Streamlit
python3 -m streamlit run app_doback_v2.py

# Si la aplicación se cierra, mantener la ventana abierta
echo ""
echo "La aplicación se ha cerrado."
read -p "Presiona Enter para salir..."

