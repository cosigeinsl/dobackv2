# 📊 GENERADOR DE REPORTE SEMANAL - DobackSoft
# Genera un reporte automático de actividad de la semana

param(
    [int]$Dias = 7,
    [string]$OutputDir = "docs\HISTORICO\estados",
    [switch]$IncluirLogs = $true,
    [switch]$IncluirStats = $true
)

$ErrorActionPreference = "Stop"

# Colores para output
function Write-ColorOutput($ForegroundColor, $Message) {
    $fc = $host.UI.RawUI.ForegroundColor
    $host.UI.RawUI.ForegroundColor = $ForegroundColor
    Write-Output $Message
    $host.UI.RawUI.ForegroundColor = $fc
}

Write-ColorOutput "Cyan" "[INFO] Generando Reporte Semanal de DobackSoft..."
Write-Output ""

# Fechas
$FechaFin = Get-Date
$FechaInicio = $FechaFin.AddDays(-$Dias)
$FechaReporte = Get-Date -Format "yyyy-MM-dd"
$NombreArchivo = "REPORTE-SEMANAL-$FechaReporte.md"

$fechaInicioStr = $FechaInicio.ToString('yyyy-MM-dd')
$fechaFinStr = $FechaFin.ToString('yyyy-MM-dd')
Write-ColorOutput "Yellow" "[INFO] Periodo: $fechaInicioStr a $fechaFinStr"
Write-Output ""

# Cambiar al directorio del proyecto
$ProyectoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $ProyectoRoot

# Inicializar reporte
$Reporte = "# REPORTE SEMANAL - DobackSoft`n`n**Fecha de Generacion:** $FechaReporte`n**Periodo Analizado:** $($FechaInicio.ToString('yyyy-MM-dd')) a $($FechaFin.ToString('yyyy-MM-dd'))`n**Dias Analizados:** $Dias`n`n---`n`n## RESUMEN EJECUTIVO`n`n"

# 1. COMMITS DE GIT
Write-ColorOutput "Green" "[INFO] Analizando commits de Git..."
try {
    $Commits = git log --since="$($FechaInicio.ToString('yyyy-MM-dd'))" --until="$($FechaFin.ToString('yyyy-MM-dd'))" --pretty=format:"%h|%an|%ad|%s" --date=short 2>&1
    
    if ($LASTEXITCODE -eq 0 -and $Commits) {
        $separador = '|'
        $CommitsArray = $Commits | Where-Object { $_ -match $separador }
        $TotalCommits = ($CommitsArray | Measure-Object).Count
        
        $Reporte += "`n### Commits Realizados`n`n**Total de commits:** $TotalCommits`n`n#### Desglose por Autor`n"
        
        # Agrupar por autor
        $PorAutor = $CommitsArray | ForEach-Object {
            $parts = $_ -split $separador
            [PSCustomObject]@{
                Hash = $parts[0]
                Autor = $parts[1]
                Fecha = $parts[2]
                Mensaje = $parts[3]
            }
        } | Group-Object Autor
        
        foreach ($grupo in $PorAutor) {
            $Reporte += "- **$($grupo.Name)**: $($grupo.Count) commits`n"
        }
        
        $Reporte += "`n#### Lista de Commits`n"
        
        foreach ($commit in ($CommitsArray | Select-Object -First 20)) {
            $parts = $commit -split $separador
            if ($parts.Count -ge 4) {
                $hash = $parts[0]
                $autor = $parts[1]
                $fecha = $parts[2]
                $mensaje = $parts[3]
                $Reporte += "- ``$hash`` - **$autor** ($fecha): $mensaje`n"
            }
        }
        
        if ($TotalCommits -gt 20) {
            $Reporte += "- ... y $($TotalCommits - 20) commits más`n"
        }
    } else {
        $Reporte += "- [AVISO] No se encontraron commits en este periodo o el repositorio no esta inicializado`n"
    }
} catch {
    $Reporte += "- [ERROR] Error al analizar commits: $($_.Exception.Message)`n"
}

# 2. ARCHIVOS MODIFICADOS
Write-ColorOutput "Green" "[INFO] Analizando archivos modificados..."
try {
    $ArchivosModificados = git diff --name-status HEAD~$Dias..HEAD 2>&1
    
    if ($LASTEXITCODE -eq 0 -and $ArchivosModificados) {
        $ArchivosArray = $ArchivosModificados | Where-Object { $_ -match "^\w" }
        $TotalArchivos = ($ArchivosArray | Measure-Object).Count
        
        # Contar por tipo
        $PorTipo = @{
            "Backend (TS)" = 0
            "Frontend (TSX)" = 0
            "Frontend (TS)" = 0
            "Documentación (MD)" = 0
            "Scripts (PS1)" = 0
            "Scripts (JS/TS)" = 0
            "Otros" = 0
        }
        
        foreach ($archivo in $ArchivosArray) {
            $nombre = ($archivo -split "\s+")[-1]
            $ext = [System.IO.Path]::GetExtension($nombre).ToLower()
            
            if ($nombre -match "backend.*\.ts$") { $PorTipo["Backend (TS)"]++ }
            elseif ($nombre -match "frontend.*\.tsx$") { $PorTipo["Frontend (TSX)"]++ }
            elseif ($nombre -match "frontend.*\.ts$") { $PorTipo["Frontend (TS)"]++ }
            elseif ($ext -eq ".md") { $PorTipo["Documentación (MD)"]++ }
            elseif ($ext -eq ".ps1") { $PorTipo["Scripts (PS1)"]++ }
            elseif ($ext -in @(".js", ".ts") -and $nombre -match "scripts") { $PorTipo["Scripts (JS/TS)"]++ }
            else { $PorTipo["Otros"]++ }
        }
        
        $Reporte += "`n### Archivos Modificados`n`n**Total de archivos:** $TotalArchivos`n`n#### Por Tipo de Archivo`n"
        
        foreach ($tipo in $PorTipo.GetEnumerator() | Where-Object { $_.Value -gt 0 } | Sort-Object Value -Descending) {
            $Reporte += "- **$($tipo.Key)**: $($tipo.Value) archivos`n"
        }
    } else {
        $Reporte += "- [AVISO] No se encontraron archivos modificados en este periodo`n"
    }
} catch {
    $Reporte += "- [ERROR] Error al analizar archivos: $($_.Exception.Message)`n"
}

# 3. LOGS DEL SISTEMA
if ($IncluirLogs) {
    Write-ColorOutput "Green" "[INFO] Analizando logs del sistema..."
    try {
        $LogsDir = Join-Path $ProyectoRoot "logs"
        if (Test-Path $LogsDir) {
            $LogsRecientes = Get-ChildItem $LogsDir -Filter "*.log" | 
                Where-Object { $_.LastWriteTime -ge $FechaInicio -and $_.LastWriteTime -le $FechaFin } |
                Sort-Object LastWriteTime -Descending
            
            if ($LogsRecientes) {
                $TotalLogs = ($LogsRecientes | Measure-Object).Count
                $TotalSize = ($LogsRecientes | Measure-Object -Property Length -Sum).Sum / 1MB
                
                $Reporte += "`n### Logs del Sistema`n`n**Archivos de log generados:** $TotalLogs`n**Tamano total:** $([math]::Round($TotalSize, 2)) MB`n`n#### Archivos de Log Recientes`n"
                
                foreach ($log in ($LogsRecientes | Select-Object -First 10)) {
                    $logName = $log.Name
                    $logDate = $log.LastWriteTime.ToString('yyyy-MM-dd HH:mm')
                    $logSize = [math]::Round($log.Length / 1KB, 2)
                    $Reporte += "- ``$logName`` - $logDate - $logSize KB`n"
                }
            } else {
                $Reporte += "- [INFO] No se generaron logs nuevos en este periodo`n"
            }
        } else {
            $Reporte += "- [AVISO] Directorio de logs no encontrado`n"
        }
    } catch {
        $Reporte += "- [ERROR] Error al analizar logs: $($_.Exception.Message)`n"
    }
}

# 4. ESTADÍSTICAS ADICIONALES
if ($IncluirStats) {
    Write-ColorOutput "Green" "[INFO] Calculando estadisticas adicionales..."
    try {
        # Archivos nuevos en docs/HISTORICO/estados
        $EstadosDir = Join-Path $ProyectoRoot "docs\HISTORICO\estados"
        if (Test-Path $EstadosDir) {
            $DocsNuevos = Get-ChildItem $EstadosDir -Filter "*.md" | 
                Where-Object { $_.LastWriteTime -ge $FechaInicio -and $_.LastWriteTime -le $FechaFin }
            
            if ($DocsNuevos) {
                $Reporte += "`n### Documentacion Generada`n`n**Documentos nuevos en ``docs/HISTORICO/estados/``:** $($DocsNuevos.Count)`n`n"
                foreach ($doc in ($DocsNuevos | Select-Object -First 5)) {
                    $docName = $doc.Name
                    $docDate = $doc.LastWriteTime.ToString('yyyy-MM-dd')
                    $Reporte += "- ``$docName`` - $docDate`n"
                }
            }
        }
        
        # Tamaño del proyecto
        $BackendSize = if (Test-Path "backend\src") { 
            (Get-ChildItem "backend\src" -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1MB 
        } else { 0 }
        
        $FrontendSize = if (Test-Path "frontend\src") { 
            (Get-ChildItem "frontend\src" -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1MB 
        } else { 0 }
        
        $Reporte += "`n### Estadisticas del Proyecto`n`n- **Tamano Backend:** $([math]::Round($BackendSize, 2)) MB`n- **Tamano Frontend:** $([math]::Round($FrontendSize, 2)) MB`n"
    } catch {
        $Reporte += "- [ERROR] Error al calcular estadisticas: $($_.Exception.Message)`n"
    }
}

# 5. ACTIVIDAD POR MÓDULO
Write-ColorOutput "Green" "[INFO] Analizando actividad por modulo..."
try {
    $Modulos = @{
        "Backend" = "backend\src"
        "Frontend" = "frontend\src"
        "Scripts" = "scripts"
        "Documentación" = "docs"
    }
    
    $Reporte += "`n### Actividad por Modulo`n`n"
    
    foreach ($modulo in $Modulos.GetEnumerator()) {
        $ruta = Join-Path $ProyectoRoot $modulo.Value
        if (Test-Path $ruta) {
            try {
                $ArchivosModulo = git log --since="$($FechaInicio.ToString('yyyy-MM-dd'))" --until="$($FechaFin.ToString('yyyy-MM-dd'))" --name-only --pretty=format: -- "$($modulo.Value)/*" 2>&1 | 
                    Where-Object { $_ -and $_ -notmatch "^$" } | 
                    Select-Object -Unique
                
                $TotalModulo = ($ArchivosModulo | Measure-Object).Count
                
                if ($TotalModulo -gt 0) {
                    $Reporte += "- **$($modulo.Key)**: $TotalModulo archivos modificados`n"
                } else {
                    $Reporte += "- **$($modulo.Key)**: Sin cambios`n"
                }
            } catch {
                $Reporte += "- **$($modulo.Key)**: Error al analizar`n"
            }
        }
    }
} catch {
        $Reporte += "- [ERROR] Error al analizar modulos: $($_.Exception.Message)`n"
}

# 6. PRÓXIMOS PASOS (basado en documentación)
Write-ColorOutput "Green" "[INFO] Buscando proximos pasos en documentacion..."
try {
    $Pendientes = Get-ChildItem (Join-Path $ProyectoRoot "docs") -Recurse -Filter "*PENDIENTE*.md" -ErrorAction SilentlyContinue |
        Where-Object { $_.LastWriteTime -ge $FechaInicio } |
        Select-Object -First 3
    
    if ($Pendientes) {
        $Reporte += "`n### Proximos Pasos Identificados`n`n"
        foreach ($pendiente in $Pendientes) {
            $rutaRelativa = $pendiente.FullName.Replace($ProyectoRoot, '').TrimStart('\')
            $Reporte += "- Revisar: ``$rutaRelativa```n"
        }
    }
} catch {
    # Ignorar errores
}

# Finalizar reporte
$Reporte += "`n---`n`n## NOTAS`n`n- Este reporte se genera automaticamente usando ``scripts/utils/generar-reporte-semanal.ps1```n- Para generar un reporte personalizado, ejecuta: ``.\scripts\utils\generar-reporte-semanal.ps1 -Dias 14```n- Los reportes se guardan en ``docs/HISTORICO/estados/```n`n---`n`n**Generado automaticamente el:** $FechaReporte $(Get-Date -Format "HH:mm:ss")`n"

# Guardar reporte
$OutputPath = Join-Path $ProyectoRoot $OutputDir
if (-not (Test-Path $OutputPath)) {
    New-Item -ItemType Directory -Path $OutputPath -Force | Out-Null
}

$ArchivoCompleto = Join-Path $OutputPath $NombreArchivo
$Reporte | Out-File -FilePath $ArchivoCompleto -Encoding UTF8

Write-ColorOutput "Green" "[OK] Reporte generado exitosamente!"
Write-Output ""
Write-ColorOutput "Cyan" "[INFO] Archivo: $ArchivoCompleto"
Write-Output ""

# Mostrar resumen
Write-ColorOutput "Yellow" "[RESUMEN]"
Write-Output "  - Archivo generado: $NombreArchivo"
Write-Output "  - Ubicacion: $OutputDir"
$tamano = [math]::Round((Get-Item $ArchivoCompleto).Length / 1KB, 2)
Write-Output "  - Tamano: $tamano KB"
Write-Output ""

Write-ColorOutput "Green" "[OK] Reporte semanal completado!"
