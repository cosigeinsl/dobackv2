# Script para iniciar pruebas comprehensivas del sistema
# Este script espera a que el backend esté listo y luego ejecuta todas las pruebas

param(
    [int]$MaxWaitTime = 300
)

$ErrorActionPreference = "Continue"
$backendUrl = "http://localhost:9998"
$frontendUrl = "http://localhost:5174"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  INICIANDO PRUEBAS COMPREHENSIVAS" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Función para esperar backend
function Wait-ForBackendReady {
    $attempt = 0
    $maxAttempts = [math]::Floor($MaxWaitTime / 5)
    
    while ($attempt -lt $maxAttempts) {
        $attempt++
        Write-Host "  Intento $attempt/$maxAttempts - Verificando backend..." -ForegroundColor Gray
        
        try {
            $test = Invoke-RestMethod -Uri "$backendUrl/api/auth/test" -Method GET -TimeoutSec 3 -ErrorAction Stop
            Write-Host "  ✅ Backend listo!" -ForegroundColor Green
            return $true
        } catch {
            # Backend aún no listo
        }
        
        Start-Sleep -Seconds 5
    }
    
    Write-Host "  ⚠️  Timeout esperando backend" -ForegroundColor Yellow
    return $false
}

# Esperar backend
Write-Host "[1] Esperando a que el backend esté listo..." -ForegroundColor Yellow
$backendReady = Wait-ForBackendReady

if (-not $backendReady) {
    Write-Host ""
    Write-Host "⚠️  Backend no está completamente listo, pero continuando..." -ForegroundColor Yellow
    Write-Host "   Puedes hacer login manualmente en el navegador" -ForegroundColor Gray
    Write-Host ""
}

# Hacer login
Write-Host "[2] Intentando login automático..." -ForegroundColor Yellow
$loginSuccess = $false
$authToken = $null

try {
    $body = @{
        email = "antoniohermoso92@manager.com"
        password = "password123"
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "$backendUrl/api/auth/login" `
        -Method POST `
        -Body $body `
        -ContentType "application/json" `
        -ErrorAction Stop
    
    if ($response.data.token) {
        $authToken = $response.data.token
        $loginSuccess = $true
        Write-Host "  ✅ Login exitoso!" -ForegroundColor Green
        Write-Host "  Usuario: $($response.data.user.email)" -ForegroundColor Gray
    }
} catch {
    Write-Host "  ⚠️  Login automático no disponible: $($_.Exception.Message)" -ForegroundColor Yellow
    Write-Host "  Puedes hacer login manualmente en: $frontendUrl/login" -ForegroundColor Gray
}

Write-Host ""
Write-Host "[3] Ejecutando validación completa del sistema..." -ForegroundColor Yellow
Write-Host ""

# Ejecutar script de validación
$validationScript = Join-Path $PSScriptRoot "complete-system-validation.ps1"
if (Test-Path $validationScript) {
    & $validationScript -MaxWaitTime 60 -SkipLogin:($loginSuccess -eq $false)
} else {
    Write-Host "  ⚠️  Script de validación no encontrado: $validationScript" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PRUEBAS INICIADAS" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Siguiente paso: Navegar por el navegador y probar cada página" -ForegroundColor Cyan
Write-Host ""
