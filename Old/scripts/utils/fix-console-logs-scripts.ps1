# Script para reemplazar console.log por logger en scripts de auditoría
# Uso: .\scripts\utils\fix-console-logs-scripts.ps1

$backendScripts = "backend\src\scripts\auditoria"

Write-Host "🔍 Buscando archivos con console.log en $backendScripts..."

$files = Get-ChildItem -Path $backendScripts -Filter "*.ts" -Recurse

$totalReplaced = 0
$filesProcessed = 0

foreach ($file in $files) {
    $content = Get-Content $file.FullName -Raw
    $originalContent = $content
    
    # Verificar si tiene console.log
    if ($content -match "console\.(log|error|warn|debug)") {
        # Verificar si ya tiene logger importado
        $hasLogger = $content -match "import.*logger|import.*createLogger|from.*logger"
        
        if (-not $hasLogger) {
            # Añadir import de logger
            $relativePath = "..\..\utils\logger"
            $importLine = "import { createLogger } from '$relativePath';`nconst logger = createLogger('$($file.BaseName)');`n`n"
            
            # Insertar después de otros imports
            if ($content -match "(import\s+.*?from\s+['""].*?['""];?\s*\n)+") {
                $lastImport = ($content -split "`n" | Where-Object { $_ -match "import\s+.*?from" } | Select-Object -Last 1)
                $insertIndex = $content.IndexOf($lastImport) + $lastImport.Length
                $content = $content.Insert($insertIndex, "`n$importLine")
            } else {
                $content = $importLine + $content
            }
        }
        
        # Reemplazar console.log, console.error, console.warn, console.debug
        $content = $content -replace "console\.log\(", "logger.info("
        $content = $content -replace "console\.error\(", "logger.error("
        $content = $content -replace "console\.warn\(", "logger.warn("
        $content = $content -replace "console\.debug\(", "logger.debug("
        
        if ($content -ne $originalContent) {
            $replaced = ([regex]::Matches($originalContent, "console\.(log|error|warn|debug)")).Count
            Set-Content -Path $file.FullName -Value $content -NoNewline
            Write-Host "✅ $($file.Name): $replaced reemplazos"
            $totalReplaced += $replaced
            $filesProcessed++
        }
    }
}

Write-Host "`n📊 Resumen:"
Write-Host "   Archivos procesados: $filesProcessed"
Write-Host "   Total reemplazos: $totalReplaced"
Write-Host "`n✅ Proceso completado"
