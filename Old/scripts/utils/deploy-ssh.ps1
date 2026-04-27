# 🚀 Script de Deploy vía SSH/SCP (Manual)
# Uso: .\scripts\utils\deploy-ssh.ps1

param(
    [string]$SSH_USER = "deploy",
    [string]$SSH_HOST = "",
    [int]$SSH_PORT = 22,
    [string]$APP_DIR = "/home/deploy/dobacksoft",
    [switch]$SkipBuild = $false
)

# Validación
if ([string]::IsNullOrEmpty($SSH_HOST)) {
    Write-Host "❌ Error: Debes especificar SSH_HOST" -ForegroundColor Red
    Write-Host "   Uso: .\scripts\utils\deploy-ssh.ps1 -SSH_HOST '123.45.67.89'" -ForegroundColor Yellow
    exit 1
}

Write-Host "🚀 Iniciando deploy manual vía SSH..." -ForegroundColor Cyan
Write-Host "   Servidor: ${SSH_USER}@${SSH_HOST}:${SSH_PORT}" -ForegroundColor Gray
Write-Host "   Directorio: ${APP_DIR}" -ForegroundColor Gray
Write-Host ""

# 1. Build Frontend localmente (si no se omite)
if (-not $SkipBuild) {
    Write-Host "📦 Construyendo Frontend..." -ForegroundColor Yellow
    $originalLocation = Get-Location
    Set-Location frontend
    
    if (Test-Path "package.json") {
        npm run build
        if ($LASTEXITCODE -ne 0) {
            Write-Host "❌ Error al construir Frontend" -ForegroundColor Red
            Set-Location $originalLocation
            exit 1
        }
    } else {
        Write-Host "⚠️ No se encontró package.json en frontend/" -ForegroundColor Yellow
    }
    
    Set-Location $originalLocation
} else {
    Write-Host "⏭️ Omitiendo build de Frontend (SkipBuild)" -ForegroundColor Gray
}

# 2. Copiar Backend al servidor
Write-Host ""
Write-Host "📤 Copiando Backend al servidor..." -ForegroundColor Yellow
$backendPath = Join-Path (Get-Location) "backend"
if (Test-Path $backendPath) {
    scp -r -P $SSH_PORT "${backendPath}\*" "${SSH_USER}@${SSH_HOST}:${APP_DIR}/backend/"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ Error al copiar Backend" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "❌ No se encontró la carpeta backend/" -ForegroundColor Red
    exit 1
}

# 3. Copiar Frontend al servidor
Write-Host ""
Write-Host "📤 Copiando Frontend al servidor..." -ForegroundColor Yellow
$frontendDistPath = Join-Path (Get-Location) "frontend\dist"
if (Test-Path $frontendDistPath) {
    scp -r -P $SSH_PORT "${frontendDistPath}\*" "${SSH_USER}@${SSH_HOST}:${APP_DIR}/frontend/dist/"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ Error al copiar Frontend" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "⚠️ No se encontró frontend/dist/ - ¿se construyó correctamente?" -ForegroundColor Yellow
}

# 4. Ejecutar deploy en servidor
Write-Host ""
Write-Host "🔧 Ejecutando deploy en servidor..." -ForegroundColor Yellow
ssh -p $SSH_PORT "${SSH_USER}@${SSH_HOST}" "cd $APP_DIR && ./deploy.sh"
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Error al ejecutar deploy en servidor" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ Deploy completado exitosamente!" -ForegroundColor Green

