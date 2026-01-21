# Script para limpiar código basura dejado por la conversión
$ErrorActionPreference = "Stop"

Write-Host "Limpiando archivos de test..." -ForegroundColor Cyan

$testFiles = Get-ChildItem -Path "backend\src" -Recurse -Include "*.test.ts"

$count = 0
foreach ($file in $testFiles) {
    $content = Get-Content $file.FullName -Raw
    $originalContent = $content
    
    # Eliminar líneas con código basura de PowerShell
    $content = $content -replace "(?m)^\s*param\([^)]+\)\s*$", ""
    $content = $content -replace "(?m)^\s*\$imports\s*=[^;]+;\s*$", ""
    $content = $content -replace "(?m)^\s*#\s*Convertir[^\r\n]+\s*$", ""
    $content = $content -replace "(?m)^\s*\$imports\s*=[^;]+;\s*$", ""
    $content = $content -replace "(?m)^\s*""\s*;\s*$", ""
    $content = $content -replace "(?m)^\s*import\s+\{\s*\$imports\s*\}\s*from\s+['\`"]jest['\`"];\s*$", ""
    
    # Eliminar líneas vacías múltiples
    $content = $content -replace "(?m)\r?\n\s*\r?\n\s*\r?\n+", "`r`n`r`n"
    
    # Corregir jest.clearAllMocks())
    $content = $content -replace "jest\.clearAllMocks\(\)\);", "jest.clearAllMocks();"
    
    if ($content -ne $originalContent) {
        Set-Content -Path $file.FullName -Value $content -NoNewline
        Write-Host "Limpiado: $($file.FullName)" -ForegroundColor Yellow
        $count++
    }
}

Write-Host "`n✅ Limpiados $count archivos" -ForegroundColor Green
