# 🐳 Script de Deploy con Docker Compose
# Uso: .\scripts\utils\deploy-docker.ps1

param(
    [string]$SSH_USER = "deploy",
    [string]$SSH_HOST = "",
    [int]$SSH_PORT = 22,
    [string]$APP_DIR = "/home/deploy/dobacksoft",
    [string]$DOCKER_COMPOSE_FILE = "docker-compose.prod.yml"
)

# Validación
if ([string]::IsNullOrEmpty($SSH_HOST)) {
    Write-Host "❌ Error: Debes especificar SSH_HOST" -ForegroundColor Red
    Write-Host "   Uso: .\scripts\utils\deploy-docker.ps1 -SSH_HOST '123.45.67.89'" -ForegroundColor Yellow
    exit 1
}

Write-Host "🐳 Iniciando deploy con Docker Compose..." -ForegroundColor Cyan
Write-Host "   Servidor: ${SSH_USER}@${SSH_HOST}:${SSH_PORT}" -ForegroundColor Gray
Write-Host "   Directorio: ${APP_DIR}" -ForegroundColor Gray
Write-Host ""

# 1. Copiar docker-compose.prod.yml al servidor (si existe localmente)
$localDockerCompose = Join-Path (Get-Location) $DOCKER_COMPOSE_FILE
if (Test-Path $localDockerCompose) {
    Write-Host "📤 Copiando docker-compose.prod.yml..." -ForegroundColor Yellow
    scp -P $SSH_PORT $localDockerCompose "${SSH_USER}@${SSH_HOST}:${APP_DIR}/"
} else {
    Write-Host "⚠️ No se encontró $DOCKER_COMPOSE_FILE localmente" -ForegroundColor Yellow
    Write-Host "   Usando el que existe en el servidor..." -ForegroundColor Gray
}

# 2. Ejecutar deploy con Docker en servidor
Write-Host ""
Write-Host "🐳 Ejecutando deploy con Docker..." -ForegroundColor Yellow
ssh -p $SSH_PORT "${SSH_USER}@${SSH_HOST}" @"
cd $APP_DIR
git pull origin main
docker-compose -f $DOCKER_COMPOSE_FILE build
docker-compose -f $DOCKER_COMPOSE_FILE down
docker-compose -f $DOCKER_COMPOSE_FILE up -d
docker-compose -f $DOCKER_COMPOSE_FILE exec -T backend npx prisma migrate deploy
docker-compose -f $DOCKER_COMPOSE_FILE ps
"@

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Error al ejecutar deploy con Docker" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ Deploy con Docker completado exitosamente!" -ForegroundColor Green

