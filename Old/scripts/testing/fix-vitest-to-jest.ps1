# Script para convertir imports de vitest a jest
# Ejecuta desde la raíz del proyecto

$ErrorActionPreference = "Stop"

Write-Host "Convirtiendo tests de vitest a jest..." -ForegroundColor Cyan

$testFiles = Get-ChildItem -Path "backend\src" -Recurse -Include "*.test.ts" | Where-Object {
    $content = Get-Content $_.FullName -Raw
    $content -match "from ['\`"]vitest['\`"]"
}

$count = 0
foreach ($file in $testFiles) {
    Write-Host "Procesando: $($file.FullName)" -ForegroundColor Yellow
    
    $content = Get-Content $file.FullName -Raw
    
    # Reemplazar imports de vitest
    $content = $content -replace "import\s+\{([^}]+)\}\s+from\s+['\`"]vitest['\`"]", {
        param($match)
        $imports = $match.Groups[1].Value
        # Convertir vi a jest
        $imports = $imports -replace "\bvi\b", "jest"
        # Convertir beforeEach, afterEach, etc. de vitest a jest (son iguales)
        "import { $imports } from 'jest'"
    }
    
    # Reemplazar vi.fn() por jest.fn()
    $content = $content -replace "\bvi\.fn\(\)", "jest.fn()"
    $content = $content -replace "\bvi\.mock\(", "jest.mock("
    $content = $content -replace "\bvi\.spyOn\(", "jest.spyOn("
    $content = $content -replace "\bvi\.clearAllMocks\(", "jest.clearAllMocks()"
    $content = $content -replace "\bvi\.resetAllMocks\(", "jest.resetAllMocks()"
    
    # Guardar archivo
    Set-Content -Path $file.FullName -Value $content -NoNewline
    $count++
}

Write-Host "`n✅ Convertidos $count archivos de vitest a jest" -ForegroundColor Green
