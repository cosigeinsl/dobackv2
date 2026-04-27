# 🔍 Script de Verificación de Deploy en GitHub Actions
# Verifica si el deploy automático está configurado correctamente

Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "  VERIFICACIÓN DE DEPLOY GITHUB ACTIONS" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""

# 1. Verificar que el workflow existe
Write-Host "1️⃣ Verificando workflow de deploy..." -ForegroundColor Yellow
if (Test-Path ".github/workflows/deploy.yml") {
    Write-Host "   ✅ Workflow deploy.yml existe" -ForegroundColor Green
} else {
    Write-Host "   ❌ Workflow deploy.yml NO existe" -ForegroundColor Red
    exit 1
}

# 2. Verificar secrets necesarios
Write-Host ""
Write-Host "2️⃣ Secrets necesarios en GitHub:" -ForegroundColor Yellow
Write-Host "   Debes configurar estos secrets en:" -ForegroundColor White
Write-Host "   https://github.com/hermoso92/dobackv2/settings/secrets/actions" -ForegroundColor Cyan
Write-Host ""
Write-Host "   Secrets requeridos:" -ForegroundColor White
Write-Host "   [ ] SSH_PRIVATE_KEY      - Clave privada SSH para conectar al servidor" -ForegroundColor White
Write-Host "   [ ] SSH_HOST             - srv844849.hstgr.cloud" -ForegroundColor White
Write-Host "   [ ] SSH_USER             - root" -ForegroundColor White
Write-Host "   [ ] APP_DIR               - /root/dobacksoft" -ForegroundColor White
Write-Host "   [ ] PRODUCTION_API_URL    - https://srv844849.hstgr.cloud:9998" -ForegroundColor White
Write-Host "   [ ] BACKEND_URL           - https://srv844849.hstgr.cloud:9998" -ForegroundColor White
Write-Host "   [ ] FRONTEND_URL          - https://srv844849.hstgr.cloud" -ForegroundColor White
Write-Host ""

# 3. Verificar script deploy.sh en servidor
Write-Host "3️⃣ Script deploy.sh en servidor:" -ForegroundColor Yellow
Write-Host "   El workflow intenta ejecutar: /root/dobacksoft/deploy.sh" -ForegroundColor White
Write-Host "   Verifica que existe en el servidor con:" -ForegroundColor White
Write-Host "   ssh root@srv844849.hstgr.cloud 'ls -la /root/dobacksoft/deploy.sh'" -ForegroundColor Cyan
Write-Host ""

# 4. Verificar ejecuciones recientes
Write-Host "4️⃣ Verificar ejecuciones en GitHub Actions:" -ForegroundColor Yellow
Write-Host "   Ve a: https://github.com/hermoso92/dobackv2/actions" -ForegroundColor Cyan
Write-Host "   Busca el workflow 'Deploy to Production'" -ForegroundColor White
Write-Host "   Verifica si se ejecutó después de tu último push a main" -ForegroundColor White
Write-Host ""

# 5. Resumen
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "  RESUMEN" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""
Write-Host "✅ Workflow configurado: deploy.yml existe" -ForegroundColor Green
Write-Host ""
Write-Host "⚠️  Para que el deploy funcione necesitas:" -ForegroundColor Yellow
Write-Host "   1. Configurar todos los secrets en GitHub" -ForegroundColor White
Write-Host "   2. Asegurar que deploy.sh existe en el servidor" -ForegroundColor White
Write-Host "   3. Verificar que la clave SSH funciona" -ForegroundColor White
Write-Host ""
Write-Host "📖 Documentación completa:" -ForegroundColor Cyan
Write-Host "   docs/INFRAESTRUCTURA/CONFIGURACION_SECRETS_GITHUB.md" -ForegroundColor White
Write-Host ""

