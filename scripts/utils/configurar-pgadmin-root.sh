#!/bin/bash
# Script para configurar pgAdmin para root

echo "🔧 CONFIGURANDO PGADMIN PARA ROOT"
echo "=================================="
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Por favor ejecuta como root (sudo su)"
    exit 1
fi

# 1. Verificar si pgAdmin está instalado
echo "1. Verificando pgAdmin..."
if ! command -v pgadmin4 &> /dev/null && [ ! -d "/usr/pgadmin4" ]; then
    echo "❌ pgAdmin4 no está instalado"
    echo "   Instala con: sudo apt install -y pgadmin4"
    exit 1
fi
echo "✅ pgAdmin4 está instalado"
echo ""

# 2. Crear directorio de configuración para root
echo "2. Creando directorio de configuración para root..."
mkdir -p /root/.pgadmin
chmod 700 /root/.pgadmin
echo "✅ Directorio creado: /root/.pgadmin"
echo ""

# 3. Verificar si existe configuración en doback
echo "3. Verificando configuración de doback..."
DOBACK_CONFIG="/home/doback/.pgadmin"
if [ -d "$DOBACK_CONFIG" ] && [ -f "$DOBACK_CONFIG/pgadmin4.db" ]; then
    echo "✅ Configuración encontrada en doback"
    echo "   ¿Copiar configuración de doback a root? (s/n)"
    read -t 10 -n 1 copy_config
    echo ""
    if [[ $copy_config == "s" || $copy_config == "S" ]]; then
        echo "   Copiando configuración..."
        cp -r "$DOBACK_CONFIG"/* /root/.pgadmin/ 2>/dev/null || true
        chown -R root:root /root/.pgadmin
        echo "✅ Configuración copiada"
    else
        echo "   Saltando copia de configuración"
    fi
else
    echo "⚠️ No se encontró configuración en doback"
fi
echo ""

# 4. Cargar configuración de base de datos
echo "4. Configurando conexión a PostgreSQL..."
if [ -f "/root/dobacksoft/.env" ]; then
    source /root/dobacksoft/.env
    DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
    DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
    DB_PASSWORD=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')
    DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
    DB_PORT=$(echo $DATABASE_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
    
    echo "✅ Configuración encontrada:"
    echo "   Host: ${DB_HOST:-localhost}"
    echo "   Puerto: ${DB_PORT:-5432}"
    echo "   Base de datos: $DB_NAME"
    echo "   Usuario: $DB_USER"
    echo ""
    echo "💡 Para agregar esta conexión en pgAdmin:"
    echo "   1. Abre pgAdmin4 como root"
    echo "   2. Click derecho en 'Servers' → 'Register' → 'Server'"
    echo "   3. En la pestaña 'General':"
    echo "      - Name: DobackSoft Production"
    echo "   4. En la pestaña 'Connection':"
    echo "      - Host: ${DB_HOST:-localhost}"
    echo "      - Port: ${DB_PORT:-5432}"
    echo "      - Database: $DB_NAME"
    echo "      - Username: $DB_USER"
    echo "      - Password: ${DB_PASSWORD:-cosigein}"
    echo "   5. Guarda la contraseña si quieres"
else
    echo "⚠️ No se encontró /root/dobacksoft/.env"
    echo "   Usa estos valores por defecto:"
    echo "   - Host: localhost"
    echo "   - Puerto: 5432"
    echo "   - Base de datos: dobacksoft"
    echo "   - Usuario: postgres"
    echo "   - Contraseña: cosigein"
fi
echo ""

# 5. Iniciar pgAdmin4
echo "5. ¿Iniciar pgAdmin4 ahora? (s/n)"
read -t 10 -n 1 start_pgadmin
echo ""
if [[ $start_pgadmin == "s" || $start_pgadmin == "S" ]]; then
    echo "   Iniciando pgAdmin4..."
    pgadmin4 &
    sleep 3
    echo "✅ pgAdmin4 iniciado"
    echo "   Accede desde: http://localhost:5050"
else
    echo "   Para iniciar pgAdmin4 manualmente:"
    echo "   pgadmin4 &"
fi
echo ""

echo "✅ Configuración completada!"
echo ""
echo "📋 Información importante:"
echo "   - Las bases de datos son compartidas (no son específicas de usuario)"
echo "   - Si doback ve 'dobacksoft', root también la verá"
echo "   - La diferencia es solo la configuración de conexiones en pgAdmin"
echo "   - Puedes usar psql directamente: sudo -u postgres psql -d dobacksoft"
echo ""
