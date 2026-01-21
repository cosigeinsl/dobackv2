# Script para analizar documentación y encontrar duplicados/obsoletos
# Fecha: 2026-01-15

$rootPath = "c:\Users\Cosigein SL\Desktop\DobackSoft"
$docsPath = Join-Path $rootPath "docs"
$outputPath = Join-Path $rootPath "temp\analisis_documentacion.json"

Write-Host "🔍 Analizando documentación..." -ForegroundColor Cyan

# Buscar todos los archivos .md
$allDocs = Get-ChildItem -Path $rootPath -Recurse -Include *.md -File | 
    Where-Object { 
        $_.FullName -notmatch 'node_modules|\.git|\.next|dist|build|temp' 
    } | 
    Select-Object @{
        Name='Ruta'
        Expression={$_.FullName.Replace($rootPath + '\', '')}
    }, @{
        Name='Nombre'
        Expression={$_.Name}
    }, @{
        Name='Tamaño'
        Expression={$_.Length}
    }, @{
        Name='Fecha'
        Expression={$_.LastWriteTime.ToString('yyyy-MM-dd')}
    }, @{
        Name='Ubicacion'
        Expression={
            if ($_.FullName -like "*\docs\*") { "docs" }
            elseif ($_.FullName -like "*\backend\*") { "backend" }
            elseif ($_.FullName -like "*\frontend\*") { "frontend" }
            elseif ($_.FullName -like "*\scripts\*") { "scripts" }
            else { "raiz" }
        }
    }

# Agrupar por nombre para encontrar duplicados
$duplicados = $allDocs | Group-Object -Property Nombre | 
    Where-Object { $_.Count -gt 1 } | 
    Select-Object @{
        Name='Nombre'
        Expression={$_.Name}
    }, @{
        Name='Cantidad'
        Expression={$_.Count}
    }, @{
        Name='Ubicaciones'
        Expression={($_.Group | Select-Object -ExpandProperty Ruta) -join '; '}
    }

# Identificar archivos en raíz que deberían estar en docs/
$enRaiz = $allDocs | Where-Object { 
    $_.Ubicacion -eq "raiz" -and 
    $_.Nombre -ne "README.md" -and
    $_.Ruta -notlike ".cursor\*"
}

# Identificar archivos obsoletos (más de 6 meses sin modificar)
$fechaLimite = (Get-Date).AddMonths(-6)
$obsoletos = $allDocs | Where-Object { 
    [DateTime]::Parse($_.Fecha) -lt $fechaLimite -and
    $_.Ruta -like "*HISTORICO*" -or
    $_.Ruta -like "*versiones-anteriores*"
}

# Crear reporte
$reporte = @{
    TotalArchivos = $allDocs.Count
    Duplicados = @($duplicados)
    EnRaiz = @($enRaiz)
    Obsoletos = @($obsoletos)
    PorUbicacion = $allDocs | Group-Object -Property Ubicacion | 
        Select-Object @{
            Name='Ubicacion'
            Expression={$_.Name}
        }, @{
            Name='Cantidad'
            Expression={$_.Count}
        }
}

$reporte | ConvertTo-Json -Depth 10 | Out-File -FilePath $outputPath -Encoding UTF8

Write-Host "✅ Análisis completado. Resultados en: $outputPath" -ForegroundColor Green
Write-Host "📊 Total archivos: $($allDocs.Count)" -ForegroundColor Yellow
Write-Host "🔄 Duplicados: $($duplicados.Count)" -ForegroundColor Yellow
Write-Host "Archivos en raiz (deben moverse): $($enRaiz.Count)" -ForegroundColor Yellow
