# 🔄 SCRIPT DE REINICIO LIMPIO - DobackSoft
# Este script detiene todo y reinicia limpiamente el sistema

Write-Host "🛑 Deteniendo procesos existentes..." -ForegroundColor Yellow

# Detener TODOS los procesos Node
Get-Process -Name "node" -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2

# Detener PowerShell con título DobackSoft
Get-Process -Name "powershell" -ErrorAction SilentlyContinue | Where-Object {
    $_.MainWindowTitle -like "*DOBACKSOFT*"
} | Stop-Process -Force

Write-Host "✅ Procesos detenidos" -ForegroundColor Green
Start-Sleep -Seconds 2

Write-Host "🚀 Iniciando sistema..." -ForegroundColor Cyan

# Iniciar sistema completo
& ".\iniciar.ps1"

Write-Host "✅ Sistema iniciado. Espera 30 segundos antes de probar." -ForegroundColor Green
