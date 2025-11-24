#!/bin/bash
# Script para instalar el script de inicio en el escritorio

echo "🔧 Instalando script de inicio en el escritorio..."
echo ""

# Verificar que estamos como root o doback
if [ "$EUID" -eq 0 ]; then
    USER_HOME="/home/doback"
    DESKTOP_DIR="$USER_HOME/Desktop"
else
    USER_HOME="$HOME"
    DESKTOP_DIR="$HOME/Desktop"
fi

# Crear directorio Desktop si no existe
mkdir -p "$DESKTOP_DIR"

# Ruta del script
SCRIPT_SOURCE="/root/dobacksoft/scripts/utils/iniciar-dobacksoft-produccion.sh"
SCRIPT_DEST="$DESKTOP_DIR/iniciar-dobacksoft.sh"

# Ruta del archivo .desktop
DESKTOP_SOURCE="/root/dobacksoft/scripts/utils/iniciar-dobacksoft.desktop"
DESKTOP_DEST="$DESKTOP_DIR/iniciar-dobacksoft.desktop"

echo "1. Copiando script..."
if [ -f "$SCRIPT_SOURCE" ]; then
    cp "$SCRIPT_SOURCE" "$SCRIPT_DEST"
    chmod +x "$SCRIPT_DEST"
    chown doback:doback "$SCRIPT_DEST" 2>/dev/null || true
    echo "   ✅ Script copiado a: $SCRIPT_DEST"
else
    echo "   ⚠️ Script fuente no encontrado: $SCRIPT_SOURCE"
    echo "   Creando script directamente..."
    
    # Crear script directamente
    cat > "$SCRIPT_DEST" << 'SCRIPT_EOF'
#!/bin/bash
# Script para iniciar DobackSoft en producción

echo "========================================"
echo "  DOBACKSOFT - INICIO EN PRODUCCIÓN"
echo "========================================"
echo ""

# Verificar que estamos como root o con sudo
if [ "$EUID" -ne 0 ]; then 
    echo "⚠️ Necesitas permisos de root. Ejecutando con sudo..."
    exec sudo bash "$0" "$@"
    exit $?
fi

PROJECT_DIR="/root/dobacksoft"
BACKEND_DIR="$PROJECT_DIR/backend"

echo "1. Verificando backend (PM2)..."
cd "$BACKEND_DIR"

pm2_status=$(pm2 list | grep dobacksoft-backend | awk '{print $10}')

if [ "$pm2_status" == "online" ]; then
    echo "✅ Backend ya está corriendo"
else
    echo "⚠️ Iniciando backend..."
    pm2 delete dobacksoft-backend 2>/dev/null || true
    pm2 start ts-node --name dobacksoft-backend -- --transpile-only src/index.ts
    pm2 save
    sleep 3
fi

echo ""
echo "2. Verificando Apache2..."
if systemctl is-active --quiet apache2; then
    echo "✅ Apache2 está corriendo"
else
    echo "⚠️ Iniciando Apache2..."
    systemctl start apache2
fi

echo ""
echo "========================================"
echo "  SISTEMA INICIADO"
echo "========================================"
echo ""
echo "🌐 URLs:"
echo "   Frontend: http://31.97.54.148"
echo "   Backend: http://31.97.54.148/api"
echo ""
echo "Presiona Enter para cerrar..."
read
SCRIPT_EOF
    
    chmod +x "$SCRIPT_DEST"
    chown doback:doback "$SCRIPT_DEST" 2>/dev/null || true
    echo "   ✅ Script creado"
fi
echo ""

echo "2. Creando archivo .desktop..."
if [ -f "$DESKTOP_SOURCE" ]; then
    # Actualizar la ruta del script en el .desktop
    sed "s|/home/doback/Desktop/iniciar-dobacksoft.sh|$SCRIPT_DEST|g" "$DESKTOP_SOURCE" > "$DESKTOP_DEST"
    chmod +x "$DESKTOP_DEST"
    chown doback:doback "$DESKTOP_DEST" 2>/dev/null || true
    echo "   ✅ Archivo .desktop creado"
else
    # Crear .desktop directamente
    cat > "$DESKTOP_DEST" << DESKTOP_EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=DobackSoft - Iniciar Producción
Comment=Inicia DobackSoft en producción (Backend PM2 + Apache2)
Exec=bash -c "pkexec bash $SCRIPT_DEST"
Icon=utilities-terminal
Terminal=true
Categories=Development;System;
StartupNotify=true
DESKTOP_EOF
    
    chmod +x "$DESKTOP_DEST"
    chown doback:doback "$DESKTOP_DEST" 2>/dev/null || true
    echo "   ✅ Archivo .desktop creado"
fi
echo ""

echo "3. Configurando sudoers para ejecutar sin contraseña..."
SUDOERS_LINE="doback ALL=(ALL) NOPASSWD: $SCRIPT_DEST"

# Verificar si ya existe la línea
if sudo grep -q "$SCRIPT_DEST" /etc/sudoers.d/dobacksoft 2>/dev/null; then
    echo "   ✅ Configuración ya existe en sudoers"
else
    # Crear archivo sudoers
    echo "$SUDOERS_LINE" | sudo tee /etc/sudoers.d/dobacksoft > /dev/null
    sudo chmod 0440 /etc/sudoers.d/dobacksoft
    echo "   ✅ Configuración de sudoers creada"
fi
echo ""

echo "4. Actualizando archivo .desktop para usar sudo sin contraseña..."
# Actualizar .desktop para usar sudo en lugar de pkexec
sed -i "s|Exec=bash -c \"pkexec bash|Exec=bash -c \"sudo bash|g" "$DESKTOP_DEST" 2>/dev/null || true
if ! grep -q "sudo bash" "$DESKTOP_DEST"; then
    # Si no se pudo actualizar, recrear
    cat > "$DESKTOP_DEST" << DESKTOP_EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=DobackSoft - Iniciar Producción
Comment=Inicia DobackSoft en producción (Backend PM2 + Apache2)
Exec=bash -c "sudo bash $SCRIPT_DEST"
Icon=utilities-terminal
Terminal=true
Categories=Development;System;
StartupNotify=true
DESKTOP_EOF
    chmod +x "$DESKTOP_DEST"
    chown doback:doback "$DESKTOP_DEST" 2>/dev/null || true
fi
echo "   ✅ Archivo .desktop actualizado"
echo ""

echo "✅ Instalación completada!"
echo ""
echo "📋 Archivos creados:"
echo "   Script: $SCRIPT_DEST"
echo "   Desktop: $DESKTOP_DEST"
echo "   Sudoers: /etc/sudoers.d/dobacksoft"
echo ""
echo "💡 Para usar:"
echo "   1. Haz doble clic en 'DobackSoft - Iniciar Producción' en el escritorio"
echo "   2. O ejecuta: bash $SCRIPT_DEST"
echo "   (Ya no pedirá contraseña)"
echo ""
