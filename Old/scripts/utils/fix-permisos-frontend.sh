#!/bin/bash
# Script para corregir permisos del frontend

echo "🔧 Corrigiendo permisos del frontend..."
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Por favor ejecuta como root (sudo su)"
    exit 1
fi

# Corregir permisos
echo "1. Corrigiendo permisos de /var/www/html/..."
chown -R www-data:www-data /var/www/html/
chmod -R 755 /var/www/html/
chmod -R 644 /var/www/html/*.html /var/www/html/*.json /var/www/html/*.txt /var/www/html/*.svg 2>/dev/null || true
chmod -R 755 /var/www/html/assets/ 2>/dev/null || true
chmod -R 644 /var/www/html/assets/* 2>/dev/null || true

echo "✅ Permisos corregidos"
echo ""

# Verificar permisos
echo "2. Verificando permisos:"
ls -ld /var/www/html/
ls -ld /var/www/html/assets/
ls -lh /var/www/html/assets/ | head -5
echo ""

# Verificar que Apache2 puede leer
echo "3. Verificando que Apache2 puede leer los archivos..."
if [ -r "/var/www/html/index.html" ] && [ -r "/var/www/html/assets/index-BotKra32.js" ]; then
    echo "✅ Apache2 puede leer los archivos"
else
    echo "❌ Error: Apache2 no puede leer los archivos"
fi
echo ""

# Reiniciar Apache2
echo "4. Reiniciando Apache2..."
systemctl restart apache2
echo "✅ Apache2 reiniciado"
echo ""

echo "✅ Proceso completado!"
echo ""
echo "💡 Prueba acceder a http://31.97.54.148 en el navegador"
echo ""
