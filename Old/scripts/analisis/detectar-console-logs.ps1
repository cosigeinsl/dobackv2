# Script para detectar uso de console.log en el backend
# Viola las reglas del proyecto (debe usar logger)

# Configurar encoding UTF-8
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "Buscando console.log en backend..." -ForegroundColor Yellow
Write-Host ""

$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$backendPath = Join-Path $projectRoot "backend\src"

if (-not (Test-Path $backendPath)) {
    Write-Host "ERROR: No se encontro el directorio backend\src" -ForegroundColor Red
    exit 1
}

$files = Get-ChildItem -Path $backendPath -Recurse -Include *.ts,*.js | Where-Object { 
    $fullName = $_.FullName
    $fullName -notmatch 'node_modules' -and 
    $fullName -notmatch 'dist' -and 
    $fullName -notmatch '__tests__'
}

$consoleLogFiles = @()
$totalCount = 0

foreach ($file in $files) {
    try {
        $content = Get-Content $file.FullName -Raw -ErrorAction SilentlyContinue
        if ($content) {
            $pattern = 'console\.(log|error|warn|info|debug)'
            $matches = [regex]::Matches($content, $pattern)
            if ($matches.Count -gt 0) {
                $relativePath = $file.FullName.Replace($projectRoot + "\", "")
                $consoleLogFiles += [PSCustomObject]@{
                    File = $relativePath
                    Count = $matches.Count
                }
                $totalCount += $matches.Count
            }
        }
    } catch {
        # Ignorar errores de lectura
    }
}

Write-Host "RESULTADOS:" -ForegroundColor Cyan
Write-Host "   Total de archivos con console.*: $($consoleLogFiles.Count)" -ForegroundColor White
Write-Host "   Total de instancias: $totalCount" -ForegroundColor White
Write-Host ""

if ($consoleLogFiles.Count -gt 0) {
    Write-Host "ARCHIVOS AFECTADOS (top 20):" -ForegroundColor Yellow
    $consoleLogFiles | Sort-Object Count -Descending | Select-Object -First 20 | ForEach-Object {
        Write-Host "   $($_.File) - $($_.Count) instancias" -ForegroundColor Gray
    }
    
    Write-Host ""
    Write-Host "RECOMENDACION: Reemplazar console.* por logger de utils/logger" -ForegroundColor Yellow
    Write-Host ""
    
    # Guardar reporte
    $reportPath = Join-Path $projectRoot "temp\console-logs-report.json"
    $reportDir = Split-Path $reportPath -Parent
    if (-not (Test-Path $reportDir)) {
        New-Item -ItemType Directory -Path $reportDir -Force | Out-Null
    }
    
    $consoleLogFiles | Sort-Object Count -Descending | ConvertTo-Json -Depth 2 | Out-File $reportPath -Encoding UTF8
    Write-Host "Reporte guardado en: $reportPath" -ForegroundColor Green
} else {
    Write-Host "No se encontraron instancias de console.*" -ForegroundColor Green
}
