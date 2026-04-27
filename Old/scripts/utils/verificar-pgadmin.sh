#!/bin/bash
# Script para verificar y configurar acceso a pgAdmin

echo "🔍 VERIFICANDO ACCESO A PGADMIN"
echo "================================"
echo ""

# 1. Verificar si pgAdmin está instalado
echo "1. Verificando si pgAdmin está instalado..."
if command -v pgadmin4 &> /dev/null; then
    echo "✅ pgAdmin4 está instalado"
    which pgadmin4
elif [ -f "/usr/pgadmin4/bin/pgadmin4" ]; then
    echo "✅ pgAdmin4 encontrado en /usr/pgadmin4/bin/pgadmin4"
elif [ -d "/usr/pgadmin4" ]; then
    echo "✅ Directorio pgAdmin4 encontrado en /usr/pgadmin4"
else
    echo "❌ pgAdmin4 NO está instalado"
    echo ""
    echo "💡 Opciones:"
    echo "   1. Instalar pgAdmin4"
    echo "   2. Usar psql (línea de comandos)"
    echo "   3. Usar DBeaver u otro cliente gráfico"
    exit 1
fi
echo ""

# 2. Verificar configuración de pgAdmin
echo "2. Verificando configuración de pgAdmin..."
if [ -f "/root/.pgadmin/pgadmin4.db" ]; then
    echo "✅ Configuración de pgAdmin encontrada para root"
elif [ -f "/home/doback/.pgadmin/pgadmin4.db" ]; then
    echo "⚠️ Configuración encontrada para usuario doback"
    echo "   Puedes copiarla a root si es necesario"
else
    echo "⚠️ No se encontró configuración de pgAdmin"
fi
echo ""

# 3. Verificar si pgAdmin está corriendo
echo "3. Verificando si pgAdmin está corriendo..."
if pgrep -f pgadmin4 > /dev/null; then
    echo "✅ pgAdmin4 está corriendo"
    pgrep -f pgadmin4
else
    echo "⚠️ pgAdmin4 NO está corriendo"
fi
echo ""

# 4. Verificar puerto
echo "4. Verificando puerto de pgAdmin..."
if netstat -tlnp 2>/dev/null | grep -q pgadmin; then
    echo "✅ Puerto encontrado:"
    netstat -tlnp 2>/dev/null | grep pgadmin
else
    echo "⚠️ No se encontró puerto de pgAdmin"
fi
echo ""

# 5. Mostrar información de conexión a PostgreSQL
echo "5. Información de conexión a PostgreSQL:"
if [ -f "/root/dobacksoft/.env" ]; then
    source /root/dobacksoft/.env
    if [ ! -z "$DATABASE_URL" ]; then
        DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
        DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
        DB_PASSWORD=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')
        DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
        DB_PORT=$(echo $DATABASE_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
        
        echo "   Host: ${DB_HOST:-localhost}"
        echo "   Puerto: ${DB_PORT:-5432}"
        echo "   Base de datos: $DB_NAME"
        echo "   Usuario: $DB_USER"
        echo "   Contraseña: ${DB_PASSWORD:-(sin contraseña)}"
    fi
fi
echo ""

echo "✅ Verificación completada"
echo ""
echo "💡 Para acceder a la base de datos:"
echo "   1. Con psql: sudo -u postgres psql -d dobacksoft"
echo "   2. Con pgAdmin: Inicia pgAdmin4 y configura la conexión"
echo "   3. Desde navegador: http://localhost:5050 (si pgAdmin está configurado)"
echo ""
