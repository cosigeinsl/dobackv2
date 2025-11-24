#!/bin/bash
# Script de diagnóstico para web en blanco

echo "🔍 DIAGNÓSTICO: WEB EN BLANCO"
echo "=============================="
echo ""

# 1. Verificar archivos en /var/www/html
echo "1. Verificando archivos en /var/www/html:"
ls -lh /var/www/html/ | head -20
echo ""

# 2. Verificar index.html
echo "2. Verificando index.html:"
if [ -f "/var/www/html/index.html" ]; then
    echo "   ✅ index.html existe"
    echo "   Primeras líneas:"
    head -30 /var/www/html/index.html
else
    echo "   ❌ index.html NO existe"
fi
echo ""

# 3. Verificar assets
echo "3. Verificando carpeta assets:"
if [ -d "/var/www/html/assets" ]; then
    echo "   ✅ Carpeta assets existe"
    echo "   Archivos en assets:"
    ls -lh /var/www/html/assets/ | head -10
    echo "   Total archivos: $(ls /var/www/html/assets/ | wc -l)"
else
    echo "   ❌ Carpeta assets NO existe"
fi
echo ""

# 4. Verificar que los archivos JS/CSS referenciados existen
echo "4. Verificando archivos referenciados en index.html:"
if [ -f "/var/www/html/index.html" ]; then
    # Extraer nombres de archivos JS/CSS
    js_files=$(grep -oP 'src="[^"]*\.js"' /var/www/html/index.html | sed 's/src="//;s/"//')
    css_files=$(grep -oP 'href="[^"]*\.css"' /var/www/html/index.html | sed 's/href="//;s/"//')
    
    echo "   Archivos JS encontrados:"
    for file in $js_files; do
        if [ -f "/var/www/html$file" ]; then
            echo "   ✅ $file existe"
        else
            echo "   ❌ $file NO existe"
        fi
    done
    
    echo ""
    echo "   Archivos CSS encontrados:"
    for file in $css_files; do
        if [ -f "/var/www/html$file" ]; then
            echo "   ✅ $file existe"
        else
            echo "   ❌ $file NO existe"
        fi
    done
fi
echo ""

# 5. Verificar permisos
echo "5. Verificando permisos:"
ls -ld /var/www/html/
ls -ld /var/www/html/index.html
ls -ld /var/www/html/assets/ 2>/dev/null || echo "   ⚠️ assets/ no existe"
echo ""

# 6. Verificar logs de Apache2
echo "6. Últimos errores de Apache2:"
tail -20 /var/log/apache2/error.log 2>/dev/null | grep -E "(error|Error|ERROR|404|403)" | tail -10 || echo "   No hay errores recientes"
echo ""

# 7. Verificar respuesta HTTP
echo "7. Verificando respuesta HTTP:"
curl -I http://localhost/ 2>&1 | head -10
echo ""

# 8. Verificar si el frontend necesita ser reconstruido
echo "8. Comparando fechas de archivos:"
if [ -f "/root/dobacksoft/frontend/dist/index.html" ] && [ -f "/var/www/html/index.html" ]; then
    dist_date=$(stat -c %Y /root/dobacksoft/frontend/dist/index.html)
    html_date=$(stat -c %Y /var/www/html/index.html)
    echo "   dist/index.html: $(date -d @$dist_date)"
    echo "   /var/www/html/index.html: $(date -d @$html_date)"
    if [ $dist_date -gt $html_date ]; then
        echo "   ⚠️ El frontend en dist/ es más reciente. Necesita copiarse."
    else
        echo "   ✅ Las fechas coinciden"
    fi
fi
echo ""

echo "✅ Diagnóstico completado"
echo ""
echo "💡 Soluciones posibles:"
echo "   1. Reconstruir frontend: cd /root/dobacksoft/frontend && npm run build"
echo "   2. Copiar frontend: sudo cp -r /root/dobacksoft/frontend/dist/* /var/www/html/"
echo "   3. Verificar permisos: sudo chown -R www-data:www-data /var/www/html/"
echo "   4. Ver logs del navegador (F12) para ver errores específicos"
echo ""
