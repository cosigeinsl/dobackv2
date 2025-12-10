#!/bin/bash
# Script mejorado para actualizar backend en servidor
# Maneja archivos sin trackear que pueden causar conflictos

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

PROJECT_DIR="/root/dobacksoft"
BACKUP_DIR="/root/dobacksoft-backup-$(date +%Y%m%d_%H%M%S)"

echo "=========================================="
echo "  ACTUALIZACIÓN DE BACKEND DOBACKSOFT"
echo "=========================================="
echo ""

# 1. Cambiar al directorio del proyecto
echo "📁 1. Cambiando al directorio del proyecto..."
cd "$PROJECT_DIR" || {
    echo -e "${RED}❌ Error: No se pudo cambiar al directorio $PROJECT_DIR${NC}"
    exit 1
}
echo -e "${GREEN}✅ Directorio: $PROJECT_DIR${NC}"
echo ""

# 2. Verificar estado de git
echo "📊 2. Verificando estado de git..."
git status --short
echo ""

# 3. Guardar cambios locales en stash
echo "💾 3. Guardando cambios locales en stash..."
if git diff --quiet && git diff --cached --quiet; then
    echo "   No hay cambios para guardar"
else
    git stash push -m "Cambios locales antes de pull - $(date +%Y-%m-%d_%H:%M:%S)"
    echo -e "${GREEN}✅ Cambios guardados en stash${NC}"
fi
echo ""

# 4. Manejar archivos sin trackear que pueden causar conflictos
echo "🔍 4. Verificando archivos sin trackear que pueden causar conflictos..."
UNTRACKED_CONFLICTS=$(git ls-files --others --exclude-standard)

if [ -n "$UNTRACKED_CONFLICTS" ]; then
    echo -e "${YELLOW}⚠️ Archivos sin trackear encontrados que pueden causar conflictos:${NC}"
    echo "$UNTRACKED_CONFLICTS" | while read -r file; do
        echo "   - $file"
    done
    echo ""
    
    # Crear directorio de backup
    mkdir -p "$BACKUP_DIR"
    echo "📦 Creando backup de archivos sin trackear en: $BACKUP_DIR"
    
    # Copiar archivos sin trackear al backup
    echo "$UNTRACKED_CONFLICTS" | while read -r file; do
        if [ -f "$file" ]; then
            # Crear estructura de directorios en backup
            mkdir -p "$BACKUP_DIR/$(dirname "$file")"
            cp "$file" "$BACKUP_DIR/$file"
            echo "   ✅ Backup: $file"
        fi
    done
    echo ""
    
    # Eliminar archivos sin trackear que causan conflicto
    echo "🗑️ Eliminando archivos sin trackear que causan conflicto..."
    echo "$UNTRACKED_CONFLICTS" | while read -r file; do
        if [ -f "$file" ]; then
            rm -f "$file"
            echo "   ✅ Eliminado: $file"
        fi
    done
    echo -e "${GREEN}✅ Archivos sin trackear eliminados (backup en $BACKUP_DIR)${NC}"
    echo ""
else
    echo -e "${GREEN}✅ No hay archivos sin trackear que causen conflictos${NC}"
    echo ""
fi

# 5. Descargar cambios desde GitHub
echo "⬇️  5. Descargando cambios desde GitHub..."
if git pull origin main; then
    echo -e "${GREEN}✅ Cambios descargados exitosamente${NC}"
else
    echo -e "${RED}❌ Error al hacer git pull${NC}"
    echo ""
    echo "Si el error persiste, intenta manualmente:"
    echo "  cd $PROJECT_DIR"
    echo "  git fetch origin"
    echo "  git reset --hard origin/main"
    exit 1
fi
echo ""

# 6. Instalar dependencias si es necesario
echo "📦 6. Verificando dependencias..."
cd "$PROJECT_DIR/backend" || exit 1
if [ -f "package.json" ]; then
    echo "   Verificando si hay cambios en package.json..."
    if git diff HEAD~1 HEAD --name-only | grep -q "package.json"; then
        echo "   📥 Instalando dependencias..."
        npm install
        echo -e "${GREEN}✅ Dependencias instaladas${NC}"
    else
        echo -e "${GREEN}✅ No hay cambios en dependencias${NC}"
    fi
else
    echo -e "${YELLOW}⚠️ package.json no encontrado${NC}"
fi
echo ""

# 7. Resumen
echo "=========================================="
echo "  RESUMEN"
echo "=========================================="
echo -e "${GREEN}✅ Actualización completada${NC}"
echo ""
if [ -d "$BACKUP_DIR" ]; then
    echo "📦 Backup de archivos locales guardado en:"
    echo "   $BACKUP_DIR"
    echo ""
    echo "Si necesitas recuperar algún archivo:"
    echo "   cp $BACKUP_DIR/ruta/archivo /root/dobacksoft/ruta/archivo"
    echo ""
fi
echo "🔄 Próximos pasos:"
echo "   1. Reiniciar backend: pm2 restart dobacksoft-backend"
echo "   2. Verificar logs: pm2 logs dobacksoft-backend --lines 50"
echo ""

