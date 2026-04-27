#!/bin/bash
# Script de diagnóstico para PostgreSQL

echo "🔍 DIAGNÓSTICO DE POSTGRESQL"
echo "=============================="
echo ""

# 1. Verificar que PostgreSQL está corriendo
echo "1. Verificando estado de PostgreSQL..."
if systemctl is-active --quiet postgresql; then
    echo "✅ PostgreSQL está corriendo"
    systemctl status postgresql --no-pager | head -5
else
    echo "❌ PostgreSQL NO está corriendo"
    echo "   Iniciando PostgreSQL..."
    systemctl start postgresql
    sleep 2
    if systemctl is-active --quiet postgresql; then
        echo "✅ PostgreSQL iniciado"
    else
        echo "❌ Error al iniciar PostgreSQL"
        exit 1
    fi
fi
echo ""

# 2. Verificar base de datos
echo "2. Verificando base de datos..."
if [ -f "/root/dobacksoft/.env" ]; then
    source /root/dobacksoft/.env
    DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
    echo "   Base de datos configurada: $DB_NAME"
    
    # Listar bases de datos
    echo "   Bases de datos existentes:"
    sudo -u postgres psql -c "\l" | grep -E "^\s+$DB_NAME|Name" || echo "   ⚠️ Base de datos $DB_NAME no encontrada"
else
    echo "❌ No se encontró /root/dobacksoft/.env"
fi
echo ""

# 3. Verificar usuario postgres
echo "3. Verificando usuario postgres..."
echo "   Intentando conectar sin contraseña..."
if sudo -u postgres psql -c "SELECT 1;" > /dev/null 2>&1; then
    echo "✅ Conexión exitosa sin contraseña"
    echo ""
    echo "💡 El usuario postgres no tiene contraseña configurada"
    echo "   Opciones:"
    echo "   1. Configurar contraseña para postgres"
    echo "   2. Usar autenticación peer (sin contraseña en DATABASE_URL)"
else
    echo "⚠️ No se pudo conectar sin contraseña"
fi
echo ""

# 4. Verificar DATABASE_URL
echo "4. Verificando DATABASE_URL..."
if [ -f "/root/dobacksoft/.env" ]; then
    source /root/dobacksoft/.env
    if [ ! -z "$DATABASE_URL" ]; then
        echo "✅ DATABASE_URL configurado"
        # Ocultar contraseña al mostrar
        DB_URL_MASKED=$(echo $DATABASE_URL | sed 's/:\/\/[^:]*:[^@]*@/:\/\/***:***@/')
        echo "   $DB_URL_MASKED"
    else
        echo "❌ DATABASE_URL no está configurado"
    fi
else
    echo "❌ No se encontró /root/dobacksoft/.env"
fi
echo ""

# 5. Probar conexión con diferentes métodos
echo "5. Probando métodos de conexión..."
echo ""

# Método 1: Sin contraseña (peer authentication)
echo "   Método 1: Conexión como postgres (peer auth)..."
if sudo -u postgres psql -d postgres -c "SELECT 1;" > /dev/null 2>&1; then
    echo "   ✅ Funciona"
else
    echo "   ❌ No funciona"
fi

# Método 2: Con contraseña desde DATABASE_URL
if [ ! -z "$DATABASE_URL" ]; then
    DB_PASSWORD=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')
    if [ ! -z "$DB_PASSWORD" ] && [ "$DB_PASSWORD" != "postgres" ]; then
        echo "   Método 2: Conexión con contraseña desde DATABASE_URL..."
        export PGPASSWORD="$DB_PASSWORD"
        if psql -h localhost -U postgres -d postgres -c "SELECT 1;" > /dev/null 2>&1; then
            echo "   ✅ Funciona"
        else
            echo "   ❌ No funciona (contraseña incorrecta)"
        fi
        unset PGPASSWORD
    fi
fi
echo ""

echo "✅ Diagnóstico completado"
echo ""
echo "💡 Soluciones:"
echo "   1. Si postgres no tiene contraseña, usa: postgresql://postgres@localhost:5432/dobacksoft"
echo "   2. Si necesitas contraseña, configúrala: sudo -u postgres psql -c \"ALTER USER postgres PASSWORD 'tu_password';\""
echo "   3. Crea la base de datos si no existe: sudo -u postgres createdb dobacksoft"
echo ""
