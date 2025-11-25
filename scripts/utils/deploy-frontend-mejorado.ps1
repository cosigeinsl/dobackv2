# Script mejorado para deploy del frontend que limpia archivos viejos

$SERVER_IP = "31.97.54.148"
$SSH_USER = "root"
$SSH_KEY = "$env:USERPROFILE\.ssh\id_ed25519"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DEPLOY FRONTEND MEJORADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Build local
Write-Host "1. Construyendo frontend localmente..." -ForegroundColor Yellow
Set-Location frontend

if (-not (Test-Path "node_modules")) {
    Write-Host "   Instalando dependencias..." -ForegroundColor Cyan
    npm install
}

npm run build

if ($LASTEXITCODE -ne 0) {
    Write-Host "   ERROR: Build falló" -ForegroundColor Red
    exit 1
}

Write-Host "   Build completado" -ForegroundColor Green
Write-Host ""

# 2. Limpiar archivos viejos en el servidor
Write-Host "2. Limpiando archivos viejos en el servidor..." -ForegroundColor Yellow
$cleanCmd = "rm -rf /var/www/html/assets /var/www/html/*.js /var/www/html/*.js.map /var/www/html/*.css /var/www/html/*.css.map 2>/dev/null; echo 'LIMPIEZA_COMPLETA'"
$cleanResult = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" $cleanCmd 2>&1

if ($cleanResult -match "LIMPIEZA_COMPLETA") {
    Write-Host "   Archivos viejos eliminados" -ForegroundColor Green
} else {
    Write-Host "   Advertencia: Algunos archivos no se pudieron eliminar" -ForegroundColor Yellow
}
Write-Host ""

# 3. Copiar archivos nuevos
Write-Host "3. Copiando archivos nuevos al servidor..." -ForegroundColor Yellow
Set-Location dist
scp -r * "${SSH_USER}@${SERVER_IP}:/var/www/html/" 2>&1 | Out-Host

if ($LASTEXITCODE -eq 0) {
    Write-Host "   Archivos copiados exitosamente" -ForegroundColor Green
} else {
    Write-Host "   ERROR: No se pudieron copiar los archivos" -ForegroundColor Red
    exit 1
}
Write-Host ""

# 4. Verificar
Write-Host "4. Verificando deploy..." -ForegroundColor Yellow
$verifyResult = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "curl -s -I http://localhost/ | head -1"
Write-Host $verifyResult

if ($verifyResult -match "200 OK") {
    Write-Host "   Frontend desplegado correctamente" -ForegroundColor Green
} else {
    Write-Host "   Advertencia: Verifica manualmente" -ForegroundColor Yellow
}
Write-Host ""

Set-Location ..\..
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DEPLOY COMPLETADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

