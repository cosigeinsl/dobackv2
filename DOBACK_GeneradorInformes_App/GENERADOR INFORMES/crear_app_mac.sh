#!/bin/bash
# Script para crear una aplicación .app de macOS para DOBACK

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
APP_NAME="DOBACK Generador Informes"
APP_DIR="$SCRIPT_DIR/$APP_NAME.app"
CONTENTS_DIR="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"

echo "🔨 Creando aplicación macOS: $APP_NAME.app"

# Crear estructura de directorios
mkdir -p "$MACOS_DIR"
mkdir -p "$RESOURCES_DIR"

# Crear Info.plist
cat > "$CONTENTS_DIR/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleExecutable</key>
    <string>launcher</string>
    <key>CFBundleIdentifier</key>
    <string>com.doback.generadorinformes</string>
    <key>CFBundleName</key>
    <string>$APP_NAME</string>
    <key>CFBundleVersion</key>
    <string>2.0</string>
    <key>CFBundleShortVersionString</key>
    <string>2.0</string>
    <key>CFBundleIconFile</key>
    <string>AppIcon</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleSignature</key>
    <string>????</string>
    <key>LSMinimumSystemVersion</key>
    <string>10.13</string>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
EOF

# Crear script launcher
cat > "$MACOS_DIR/launcher" <<'LAUNCHER_EOF'
#!/bin/bash
# Launcher para DOBACK Generador de Informes

# Obtener el directorio del ejecutable (.app/Contents/MacOS)
APP_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
CONTENTS_DIR="$(dirname "$APP_DIR")"
APP_ROOT="$(dirname "$CONTENTS_DIR")"

# El directorio del proyecto está en el mismo directorio que la .app
# O buscar en el directorio padre
SCRIPT_DIR="$(dirname "$APP_ROOT")"

# Si no encontramos el archivo, intentar buscar recursivamente desde el directorio padre
if [ ! -f "$SCRIPT_DIR/app_doback_v2.py" ]; then
    # Buscar en el mismo directorio que la .app
    SCRIPT_DIR="$APP_ROOT"
    if [ ! -f "$SCRIPT_DIR/app_doback_v2.py" ]; then
        # Buscar en directorios padre
        PARENT_DIR="$(dirname "$SCRIPT_DIR")"
        if [ -f "$PARENT_DIR/app_doback_v2.py" ]; then
            SCRIPT_DIR="$PARENT_DIR"
        else
            # Último intento: buscar en el directorio actual del usuario
            SCRIPT_DIR="$HOME/Desktop"
            # O mejor aún, buscar recursivamente
            SCRIPT_DIR=$(find "$(dirname "$APP_ROOT")" -maxdepth 3 -name "app_doback_v2.py" -type f 2>/dev/null | head -1 | xargs dirname 2>/dev/null)
            if [ -z "$SCRIPT_DIR" ] || [ ! -f "$SCRIPT_DIR/app_doback_v2.py" ]; then
                osascript -e 'display dialog "Error: No se encontró app_doback_v2.py.\n\nLa aplicación .app debe estar en el mismo directorio que el proyecto.\n\nBusca el directorio donde está app_doback_v2.py y mueve la aplicación allí." buttons {"OK"} default button "OK"'
                exit 1
            fi
        fi
    fi
fi

# Cambiar al directorio del proyecto
cd "$SCRIPT_DIR" || {
    osascript -e 'display dialog "Error: No se pudo cambiar al directorio del proyecto: '"$SCRIPT_DIR"'" buttons {"OK"} default button "OK"'
    exit 1
}

# Verificar que Python está instalado
if ! command -v python3 &> /dev/null; then
    osascript -e 'display dialog "Error: Python 3 no está instalado.\n\nPor favor, instala Python 3 desde python.org" buttons {"OK"} default button "OK"'
    exit 1
fi

# Verificar que el archivo principal existe
if [ ! -f "$SCRIPT_DIR/app_doback_v2.py" ]; then
    osascript -e 'display dialog "Error: No se encontró app_doback_v2.py en:\n'"$SCRIPT_DIR"'\n\nLa aplicación .app debe estar en el mismo directorio que el proyecto." buttons {"OK"} default button "OK"'
    exit 1
fi

# Verificar Streamlit
if ! python3 -c "import streamlit" 2>/dev/null; then
    osascript -e 'display dialog "Streamlit no está instalado.\n\nInstalando dependencias..." buttons {"OK"} default button "OK"'
    if [ -f "$SCRIPT_DIR/requirements_v2.txt" ]; then
        python3 -m pip install -r "$SCRIPT_DIR/requirements_v2.txt" --quiet
    fi
fi

# Abrir Terminal y ejecutar Streamlit
osascript <<APPLESCRIPT
tell application "Terminal"
    activate
    set currentTab to do script "cd \"$SCRIPT_DIR\" && clear && echo '═══════════════════════════════════════' && echo '   🚀 DOBACK Generador de Informes v2.0' && echo '═══════════════════════════════════════' && echo '' && echo 'Iniciando aplicación...' && echo 'La aplicación se abrirá en tu navegador.' && echo 'URL: http://localhost:8501' && echo '' && echo 'Para detener, presiona Ctrl+C' && echo '' && python3 -m streamlit run app_doback_v2.py"
end tell
APPLESCRIPT

# Esperar y abrir navegador
sleep 5
open "http://localhost:8501"
LAUNCHER_EOF

# Hacer ejecutable el launcher
chmod +x "$MACOS_DIR/launcher"

# Crear icono simple (si no existe)
if [ ! -f "$RESOURCES_DIR/AppIcon.icns" ]; then
    # Crear un icono básico usando sips o iconutil
    echo "📝 Nota: Se puede añadir un icono personalizado en: $RESOURCES_DIR/AppIcon.icns"
fi

echo "✅ Aplicación creada: $APP_DIR"
echo ""
echo "📋 Instrucciones:"
echo "   1. Arrastra '$APP_NAME.app' al escritorio o a Aplicaciones"
echo "   2. Haz doble clic para abrir la aplicación"
echo "   3. La primera vez, macOS puede mostrar una advertencia de seguridad"
echo "      → Clic derecho → 'Abrir' → 'Abrir'"
echo ""
echo "💡 Para personalizar el icono:"
echo "   - Crea o descarga un icono .icns"
echo "   - Cópialo a: $RESOURCES_DIR/AppIcon.icns"

