#!/bin/bash
# Script para verificar la estructura de archivos en el servidor

echo "🔍 ESTRUCTURA DE ARCHIVOS EN EL SERVIDOR"
echo "========================================"
echo ""

echo "1. Código fuente (producción - clonado desde GitHub):"
echo "   📁 /root/dobacksoft/"
if [ -d "/root/dobacksoft" ]; then
    echo "   ✅ Existe"
    echo "   Tamaño: $(du -sh /root/dobacksoft 2>/dev/null | cut -f1)"
    echo "   Contenido:"
    ls -lh /root/dobacksoft/ | head -15
else
    echo "   ❌ No existe"
fi
echo ""

echo "2. Frontend construido (en el repositorio):"
echo "   📁 /root/dobacksoft/frontend/dist/"
if [ -d "/root/dobacksoft/frontend/dist" ]; then
    echo "   ✅ Existe"
    echo "   Archivos:"
    ls -lh /root/dobacksoft/frontend/dist/ | head -10
else
    echo "   ❌ No existe"
fi
echo ""

echo "3. Frontend servido por Apache2:"
echo "   📁 /var/www/html/"
if [ -d "/var/www/html" ]; then
    echo "   ✅ Existe"
    echo "   Archivos:"
    ls -lh /var/www/html/ | head -10
    echo "   Origen: Copiado desde /root/dobacksoft/frontend/dist/"
else
    echo "   ❌ No existe"
fi
echo ""

echo "4. Backend en ejecución (PM2):"
echo "   📁 /root/dobacksoft/backend/"
if [ -d "/root/dobacksoft/backend" ]; then
    echo "   ✅ Existe"
    echo "   Estado PM2:"
    pm2 list | grep dobacksoft-backend || echo "   ⚠️ Backend no está corriendo"
else
    echo "   ❌ No existe"
fi
echo ""

echo "5. Scripts antiguos (desarrollo local):"
echo "   📁 /home/doback/DobackSoftV2/DobackSoft/"
if [ -d "/home/doback/DobackSoftV2/DobackSoft" ]; then
    echo "   ✅ Existe (desarrollo local)"
    echo "   Tamaño: $(du -sh /home/doback/DobackSoftV2/DobackSoft 2>/dev/null | cut -f1)"
    echo "   Contenido:"
    ls -lh /home/doback/DobackSoftV2/DobackSoft/ | head -10
    echo ""
    echo "   ⚠️ Estos son archivos de desarrollo local, no se usan en producción"
else
    echo "   ❌ No existe"
fi
echo ""

echo "6. Resumen de rutas:"
echo "   📦 Código fuente: /root/dobacksoft/"
echo "   🌐 Frontend servido: /var/www/html/"
echo "   ⚙️ Backend ejecutándose: /root/dobacksoft/backend/ (PM2)"
echo "   🔧 Scripts desarrollo: /home/doback/DobackSoftV2/DobackSoft/ (no se usan en producción)"
echo ""

echo "✅ Verificación completada"
