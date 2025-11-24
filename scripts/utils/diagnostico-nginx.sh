#!/bin/bash
# Script de diagnóstico para Nginx y acceso al servidor

echo "🔍 DIAGNÓSTICO DE NGINX Y ACCESO AL SERVIDOR"
echo "=============================================="
echo ""

# 1. Verificar si Nginx está corriendo
echo "1. Estado de Nginx:"
sudo systemctl status nginx --no-pager | head -10
echo ""

# 2. Verificar configuración de Nginx
echo "2. Verificando configuración de Nginx:"
sudo nginx -t
echo ""

# 3. Verificar si el frontend está en /var/www/html
echo "3. Contenido de /var/www/html:"
ls -la /var/www/html/ | head -20
echo ""

# 4. Verificar si hay archivos del frontend
echo "4. Verificando archivos del frontend:"
if [ -f "/var/www/html/index.html" ]; then
    echo "✅ index.html existe"
    head -5 /var/www/html/index.html
else
    echo "❌ index.html NO existe"
fi
echo ""

# 5. Verificar puertos abiertos
echo "5. Puertos abiertos (80, 443, 9998):"
sudo netstat -tlnp | grep -E '(80|443|9998)' || echo "⚠️ No se encontraron puertos abiertos"
echo ""

# 6. Verificar firewall
echo "6. Estado del firewall:"
sudo ufw status || echo "⚠️ UFW no está instalado o no está activo"
echo ""

# 7. Verificar logs de Nginx
echo "7. Últimos errores de Nginx:"
sudo tail -20 /var/log/nginx/error.log 2>/dev/null || echo "⚠️ No se pudo leer error.log"
echo ""

# 8. Verificar configuración de Nginx
echo "8. Configuración de Nginx activa:"
sudo ls -la /etc/nginx/sites-enabled/
echo ""
echo "Contenido de configuración por defecto:"
sudo cat /etc/nginx/sites-enabled/default 2>/dev/null | head -30 || echo "⚠️ No hay configuración por defecto"
echo ""

# 9. Verificar si el backend responde localmente
echo "9. Verificando backend localmente:"
curl -s http://localhost:9998/health || echo "❌ Backend no responde en localhost:9998"
echo ""

# 10. Verificar si Nginx responde localmente
echo "10. Verificando Nginx localmente:"
curl -s -I http://localhost/ | head -5 || echo "❌ Nginx no responde en localhost"
echo ""

echo "✅ Diagnóstico completado"
