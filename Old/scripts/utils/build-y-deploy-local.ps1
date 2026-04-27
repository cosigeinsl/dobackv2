# Build Local y Deploy - DobackSoft
# Hace build en Windows y copia al servidor

param(
    [string]$SSH_HOST = "31.97.54.148",
    [string]$SSH_USER = "root"
)

Write-Host "Build Local y Deploy - DobackSoft" -ForegroundColor Cyan
Write-Host ""

# 1. Build Frontend
Write-Host "Construyendo Frontend..." -ForegroundColor Yellow
Set-Location frontend

if (Test-Path dist) {
    Remove-Item -Recurse -Force dist
    Write-Host "   Limpiado directorio dist anterior" -ForegroundColor Gray
}

npm run build

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Fallo al construir Frontend" -ForegroundColor Red
    Set-Location ..
    exit 1
}

Write-Host "Frontend construido exitosamente" -ForegroundColor Green
Set-Location ..

# 2. Copiar Frontend al servidor
Write-Host ""
Write-Host "Copiando Frontend al servidor..." -ForegroundColor Yellow
ssh "${SSH_USER}@${SSH_HOST}" "mkdir -p /root/dobacksoft/frontend/dist"
scp -r frontend/dist/* "${SSH_USER}@${SSH_HOST}:/root/dobacksoft/frontend/dist/"

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Fallo al copiar Frontend" -ForegroundColor Red
    exit 1
}

Write-Host "Frontend copiado a /root/dobacksoft/frontend/dist/" -ForegroundColor Green

# 2.1. Copiar Frontend a /var/www/html y corregir permisos
Write-Host ""
Write-Host "Copiando Frontend a /var/www/html..." -ForegroundColor Yellow
$copyCommand = 'rm -rf /var/www/html/* && cp -r /root/dobacksoft/frontend/dist/* /var/www/html/ && chown -R www-data:www-data /var/www/html/ && find /var/www/html/ -type d -exec chmod 755 {} \; && find /var/www/html/ -type f -exec chmod 644 {} \;'
ssh "${SSH_USER}@${SSH_HOST}" $copyCommand

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Fallo al copiar Frontend a /var/www/html" -ForegroundColor Red
    exit 1
}

Write-Host "Frontend copiado a /var/www/html/ y permisos corregidos" -ForegroundColor Green

# 3. Reiniciar Backend
Write-Host ""
Write-Host "Reiniciando Backend..." -ForegroundColor Yellow
$restartBackendCmd = 'cd /root/dobacksoft/backend && pm2 restart dobacksoft-backend'
ssh "${SSH_USER}@${SSH_HOST}" $restartBackendCmd

if ($LASTEXITCODE -ne 0) {
    Write-Host "Advertencia: No se pudo reiniciar PM2 (puede que no este corriendo)" -ForegroundColor Yellow
    Write-Host "   Intentando iniciar..." -ForegroundColor Gray
    $startBackendCmd = 'cd /root/dobacksoft/backend && pm2 start ts-node --name dobacksoft-backend -- --transpile-only src/index.ts'
    ssh "${SSH_USER}@${SSH_HOST}" $startBackendCmd
}

# 4. Reiniciar Apache2
Write-Host ""
Write-Host "Reiniciando Apache2..." -ForegroundColor Yellow
ssh "${SSH_USER}@${SSH_HOST}" "systemctl restart apache2"

if ($LASTEXITCODE -ne 0) {
    Write-Host "Advertencia: No se pudo reiniciar Apache2" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Deploy completado exitosamente!" -ForegroundColor Green
Write-Host ""
Write-Host "Verificar servicios:" -ForegroundColor Cyan
$verifyCmd = "ssh ${SSH_USER}@${SSH_HOST} 'pm2 list'"
Write-Host "  $verifyCmd" -ForegroundColor Gray

