# Deploy Manual Simple - DobackSoft
# Script simplificado para deploy manual

param(
    [string]$SSH_HOST = "31.97.54.148",
    [string]$SSH_USER = "root"
)

Write-Host "Deploy Manual - DobackSoft" -ForegroundColor Cyan
Write-Host "Servidor: $SSH_USER@$SSH_HOST" -ForegroundColor Gray
Write-Host ""

# 1. Build Frontend
Write-Host "Construyendo Frontend..." -ForegroundColor Yellow
Set-Location frontend
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Fallo al construir Frontend" -ForegroundColor Red
    Set-Location ..
    exit 1
}
Set-Location ..

# 2. Copiar Backend
Write-Host "Copiando Backend..." -ForegroundColor Yellow
scp -r backend/* "${SSH_USER}@${SSH_HOST}:/root/dobacksoft/backend/"
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Fallo al copiar Backend" -ForegroundColor Red
    exit 1
}

# 3. Copiar Frontend
Write-Host "Copiando Frontend..." -ForegroundColor Yellow
ssh "${SSH_USER}@${SSH_HOST}" "mkdir -p /root/dobacksoft/frontend/dist"
scp -r frontend/dist/* "${SSH_USER}@${SSH_HOST}:/root/dobacksoft/frontend/dist/"
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Fallo al copiar Frontend" -ForegroundColor Red
    exit 1
}

# 4. Ejecutar deploy en servidor
Write-Host "Ejecutando deploy en servidor..." -ForegroundColor Yellow
ssh "${SSH_USER}@${SSH_HOST}" "cd /root/dobacksoft && ./deploy.sh"
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Fallo al ejecutar deploy" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "Deploy completado exitosamente!" -ForegroundColor Green

