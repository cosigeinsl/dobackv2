# 🚀 Script de Deploy vía Git Pull (Servidor)
# Uso: .\scripts\utils\deploy-git-pull.ps1

param(
    [string]$SSH_USER = "deploy",
    [string]$SSH_HOST = "",
    [int]$SSH_PORT = 22,
    [string]$APP_DIR = "/home/deploy/dobacksoft",
    [string]$BRANCH = "main"
)

# Validación
if ([string]::IsNullOrEmpty($SSH_HOST)) {
    Write-Host "❌ Error: Debes especificar SSH_HOST" -ForegroundColor Red
    Write-Host "   Uso: .\scripts\utils\deploy-git-pull.ps1 -SSH_HOST '123.45.67.89'" -ForegroundColor Yellow
    exit 1
}

Write-Host "🚀 Iniciando deploy vía Git Pull..." -ForegroundColor Cyan
Write-Host "   Servidor: ${SSH_USER}@${SSH_HOST}:${SSH_PORT}" -ForegroundColor Gray
Write-Host "   Directorio: ${APP_DIR}" -ForegroundColor Gray
Write-Host "   Rama: ${BRANCH}" -ForegroundColor Gray
Write-Host ""

# Ejecutar deploy en servidor (que hace git pull)
Write-Host "📥 Actualizando código y desplegando..." -ForegroundColor Yellow
ssh -p $SSH_PORT "${SSH_USER}@${SSH_HOST}" "cd $APP_DIR && git pull origin $BRANCH && ./deploy.sh"

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Error al ejecutar deploy" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ Deploy completado exitosamente!" -ForegroundColor Green

