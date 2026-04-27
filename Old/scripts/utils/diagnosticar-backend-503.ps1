# Script para diagnosticar error 503 en backend
# Uso: .\scripts\utils\diagnosticar-backend-503.ps1

Write-Host "🔍 Diagnóstico de Error 503 en Backend" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Configuración SSH
$SSH_USER = "root"
$SSH_HOST = "31.97.54.148"
$SSH_PORT = 22
$APP_DIR = "/root/dobacksoft"
$BACKEND_DIR = "$APP_DIR/backend"

Write-Host "📡 Conectando al servidor..." -ForegroundColor Yellow
Write-Host "   Host: $SSH_HOST" -ForegroundColor Gray
Write-Host "   Usuario: $SSH_USER" -ForegroundColor Gray
Write-Host ""

# Comando SSH para diagnóstico completo
$diagnosticScript = @"
echo "=========================================="
echo "  DIAGNÓSTICO BACKEND - ERROR 503"
echo "=========================================="
echo ""

# 1. Verificar PM2
echo "1️⃣ Verificando PM2..."
echo "   Estado de PM2:"
pm2 list | grep dobacksoft-backend || echo "   ❌ Backend no encontrado en PM2"
echo ""

# 2. Verificar logs recientes
echo "2️⃣ Últimos logs del backend (50 líneas):"
echo "   --- Logs de salida ---"
pm2 logs dobacksoft-backend --lines 50 --nostream 2>/dev/null | tail -30 || echo "   ❌ No se pudieron leer logs"
echo ""

echo "   --- Logs de error ---"
pm2 logs dobacksoft-backend --err --lines 50 --nostream 2>/dev/null | tail -30 || echo "   ❌ No se pudieron leer logs de error"
echo ""

# 3. Verificar puerto 9998
echo "3️⃣ Verificando puerto 9998..."
if netstat -tuln 2>/dev/null | grep -q ":9998"; then
    echo "   ✅ Puerto 9998 está en uso"
    netstat -tuln 2>/dev/null | grep ":9998"
else
    echo "   ❌ Puerto 9998 NO está en uso"
fi
echo ""

# 4. Verificar proceso Node
echo "4️⃣ Verificando procesos Node..."
ps aux | grep -E "(node|ts-node)" | grep -v grep || echo "   ❌ No se encontraron procesos Node"
echo ""

# 5. Verificar archivo .env
echo "5️⃣ Verificando archivo .env..."
if [ -f "$APP_DIR/backend/.env" ]; then
    echo "   ✅ Archivo .env existe"
    echo "   Variables configuradas:"
    grep -E "^(PORT|DATABASE_URL|JWT_SECRET|NODE_ENV)=" "$APP_DIR/backend/.env" 2>/dev/null | sed 's/=.*/=***/' || echo "   ⚠️ No se encontraron variables críticas"
else
    echo "   ❌ Archivo .env NO existe"
fi
echo ""

# 6. Verificar conexión a base de datos
echo "6️⃣ Verificando conexión a base de datos..."
cd "$BACKEND_DIR"
if [ -f ".env" ]; then
    export \$(cat .env | grep -v '^#' | xargs)
    if command -v psql &> /dev/null; then
        DB_HOST=\$(echo \$DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
        DB_PORT=\$(echo \$DATABASE_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
        if [ -n "\$DB_HOST" ] && [ -n "\$DB_PORT" ]; then
            if timeout 5 bash -c "echo > /dev/tcp/\$DB_HOST/\$DB_PORT" 2>/dev/null; then
                echo "   ✅ Base de datos accesible en \$DB_HOST:\$DB_PORT"
            else
                echo "   ❌ Base de datos NO accesible en \$DB_HOST:\$DB_PORT"
            fi
        fi
    fi
fi
echo ""

# 7. Verificar health endpoint localmente
echo "7️⃣ Verificando health endpoint (localhost)..."
if curl -s http://localhost:9998/health > /dev/null 2>&1; then
    echo "   ✅ Backend responde en localhost:9998"
    curl -s http://localhost:9998/health | head -5
else
    echo "   ❌ Backend NO responde en localhost:9998"
    echo "   Intentando con más detalle:"
    curl -v http://localhost:9998/health 2>&1 | head -20
fi
echo ""

# 8. Verificar Apache2/Nginx
echo "8️⃣ Verificando Apache2/Nginx..."
if systemctl is-active --quiet apache2; then
    echo "   ✅ Apache2 está activo"
    systemctl status apache2 --no-pager | head -5
elif systemctl is-active --quiet nginx; then
    echo "   ✅ Nginx está activo"
    systemctl status nginx --no-pager | head -5
else
    echo "   ⚠️ Ni Apache2 ni Nginx están activos"
fi
echo ""

# 9. Verificar configuración de proxy
echo "9️⃣ Verificando configuración de proxy..."
if [ -f "/etc/apache2/sites-available/000-default.conf" ]; then
    echo "   Configuración Apache2 encontrada:"
    grep -A 5 "ProxyPass.*9998" /etc/apache2/sites-available/000-default.conf 2>/dev/null || echo "   ⚠️ No se encontró ProxyPass para puerto 9998"
elif [ -f "/etc/nginx/sites-available/default" ]; then
    echo "   Configuración Nginx encontrada:"
    grep -A 5 "proxy_pass.*9998" /etc/nginx/sites-available/default 2>/dev/null || echo "   ⚠️ No se encontró proxy_pass para puerto 9998"
fi
echo ""

# 10. Intentar reiniciar backend
echo "🔟 Intentando reiniciar backend..."
cd "$BACKEND_DIR"
pm2 restart dobacksoft-backend --update-env 2>&1
sleep 3
pm2 list | grep dobacksoft-backend
echo ""

echo "=========================================="
echo "  FIN DEL DIAGNÓSTICO"
echo "=========================================="
"@

# Ejecutar diagnóstico
ssh -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" $diagnosticScript

Write-Host ""
Write-Host "✅ Diagnóstico completado" -ForegroundColor Green
Write-Host ""
Write-Host "📋 Próximos pasos:" -ForegroundColor Yellow
Write-Host "   1. Revisa los logs de PM2 mostrados arriba" -ForegroundColor Gray
Write-Host "   2. Si el backend no está corriendo, ejecuta:" -ForegroundColor Gray
Write-Host "      ssh ${SSH_USER}@${SSH_HOST} 'cd ${BACKEND_DIR} && pm2 start ts-node --name dobacksoft-backend -- --transpile-only src/index.ts'" -ForegroundColor Cyan
Write-Host "   3. Si hay errores en los logs, compártelos para análisis" -ForegroundColor Gray

