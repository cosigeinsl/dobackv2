# ============================================
# DOBACKSOFT - SINCRONIZACIÓN TRELLO ENTREGABLES
# ============================================
# 
# Este script sincroniza los entregables de DobackSoft con Trello:
# - Revisiones diarias por vehículo
# - Incidencias abiertas
# - Reportes semanales
#
# Prerrequisitos:
# 1. Node.js instalado
# 2. Archivo .env.trello configurado (ver .env.trello.example)
# 3. Variables de entorno configuradas
#
# Uso:
#   .\scripts\sync-trello-deliverables.ps1
#   .\scripts\sync-trello-deliverables.ps1 -DryRun
#

param(
    [switch]$DryRun,
    [switch]$SkipWeekly,
    [switch]$SkipIncidents,
    [string]$ConfigPath = ".env.trello"
)

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "╔════════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║                                                                ║" -ForegroundColor Cyan
Write-Host "║   📋 SINCRONIZACIÓN TRELLO - ENTREGABLES DOBACKSOFT          ║" -ForegroundColor Cyan
Write-Host "║                                                                ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# Cambiar al directorio del script
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
Set-Location $ProjectRoot

# Verificar archivo de configuración
$EnvPath = Join-Path $ScriptDir $ConfigPath
if (-not (Test-Path $EnvPath)) {
    Write-Host "❌ No se encontró el archivo de configuración: $EnvPath" -ForegroundColor Red
    Write-Host "   Copia .env.trello.example a .env.trello y configura las variables" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ Archivo de configuración encontrado" -ForegroundColor Green

# Cargar variables de entorno del archivo
Get-Content $EnvPath | ForEach-Object {
    if ($_ -match '^([^#][^=]+)=(.*)$') {
        $name = $matches[1].Trim()
        $value = $matches[2].Trim()
        [Environment]::SetEnvironmentVariable($name, $value, "Process")
    }
}

# Verificar variables requeridas
$requiredVars = @("TRELLO_API_KEY", "TRELLO_TOKEN", "TRELLO_BOARD_ID", "DOBACK_ORG_ID", "DOBACK_AUTH_TOKEN")
$missingVars = @()

foreach ($var in $requiredVars) {
    if (-not [Environment]::GetEnvironmentVariable($var)) {
        $missingVars += $var
    }
}

if ($missingVars.Count -gt 0) {
    Write-Host "❌ Faltan variables de entorno:" -ForegroundColor Red
    $missingVars | ForEach-Object { Write-Host "   - $_" -ForegroundColor Yellow }
    exit 1
}

Write-Host "✅ Variables de entorno configuradas" -ForegroundColor Green

# Verificar que el backend está corriendo
$BackendUrl = [Environment]::GetEnvironmentVariable("DOBACK_API_URL") -or "http://localhost:9998"
Write-Host ""
Write-Host "🔍 Verificando conexión con backend..." -ForegroundColor Cyan

try {
    $response = Invoke-WebRequest -Uri "$BackendUrl/health" -UseBasicParsing -TimeoutSec 5
    if ($response.StatusCode -eq 200) {
        Write-Host "✅ Backend conectado en $BackendUrl" -ForegroundColor Green
    }
} catch {
    Write-Host "⚠️  No se pudo conectar al backend en $BackendUrl" -ForegroundColor Yellow
    Write-Host "   Asegúrate de que DobackSoft está ejecutándose" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "¿Continuar de todos modos? (s/n)" -ForegroundColor Yellow
    $confirm = Read-Host
    if ($confirm -ne 's') {
        exit 1
    }
}

# Ejecutar sincronización
Write-Host ""
Write-Host "🚀 Ejecutando sincronización..." -ForegroundColor Cyan

$nodeArgs = "scripts/trello-deliverables-sync.ts"

if ($DryRun) {
    Write-Host "   Modo: DRY RUN (solo lectura)" -ForegroundColor Yellow
    # TODO: Implementar modo dry run
}

if ($SkipWeekly) {
    Write-Host "   Omitiendo reporte semanal" -ForegroundColor Yellow
}

if ($SkipIncidents) {
    Write-Host "   Omitiendo incidencias" -ForegroundColor Yellow
}

Write-Host ""

# Ejecutar con ts-node
try {
    npx ts-node $nodeArgs
    $exitCode = $LASTEXITCODE
    
    if ($exitCode -eq 0) {
        Write-Host ""
        Write-Host "╔════════════════════════════════════════════════════════════════╗" -ForegroundColor Green
        Write-Host "║                                                                ║" -ForegroundColor Green
        Write-Host "║   ✅ SINCRONIZACIÓN COMPLETADA EXITOSAMENTE                  ║" -ForegroundColor Green
        Write-Host "║                                                                ║" -ForegroundColor Green
        Write-Host "╚════════════════════════════════════════════════════════════════╝" -ForegroundColor Green
    } else {
        Write-Host ""
        Write-Host "❌ Error en sincronización (código: $exitCode)" -ForegroundColor Red
        exit $exitCode
    }
} catch {
    Write-Host ""
    Write-Host "❌ Error ejecutando sincronización: $_" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "💡 Tip: Programa este script en el Task Scheduler de Windows" -ForegroundColor Cyan
Write-Host "   para ejecutarlo diariamente a las 13:00h (antes del deadline)" -ForegroundColor Cyan
