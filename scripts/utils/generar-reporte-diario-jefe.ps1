# REPORTE DIARIO PARA JEFE - DobackSoft
# Genera un reporte día por día en lenguaje de negocio (no técnico)

param(
    [int]$Dias = 7,
    [string]$OutputDir = "docs\HISTORICO\estados",
    [string]$NombreDesarrollador = "Desarrollador"
)

$ErrorActionPreference = "Stop"

# Colores para output
function Write-ColorOutput($ForegroundColor, $Message) {
    $fc = $host.UI.RawUI.ForegroundColor
    $host.UI.RawUI.ForegroundColor = $ForegroundColor
    Write-Output $Message
    $host.UI.RawUI.ForegroundColor = $fc
}

Write-ColorOutput "Cyan" "[INFO] Generando Reporte Diario para Jefe..."
Write-Output ""

# Fechas
$FechaFin = Get-Date
$FechaInicio = $FechaFin.AddDays(-$Dias)
$FechaReporte = Get-Date -Format "yyyy-MM-dd"
$NombreArchivo = "REPORTE-DIARIO-JEFE-$FechaReporte.md"

$fechaInicioStr = $FechaInicio.ToString('yyyy-MM-dd')
$fechaFinStr = $FechaFin.ToString('yyyy-MM-dd')
Write-ColorOutput "Yellow" "[INFO] Periodo: $fechaInicioStr a $fechaFinStr"
Write-Output ""

# Cambiar al directorio del proyecto
$ProyectoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $ProyectoRoot

# Nombres de días en español
$diasSemana = @("Domingo", "Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado")

# Función para traducir mensajes de commit a lenguaje de negocio
function TraducirMensajeCommit($mensaje, $archivos) {
    $mensajeLower = $mensaje.ToLower()
    
    # Extraer el mensaje sin el prefijo (feat:, fix:, docs:, etc.)
    $mensajeLimpio = $mensaje -replace "^(feat|fix|docs|refactor|test|chore|perf|style|build|ci):\s*", ""
    $mensajeLimpio = $mensajeLimpio.Trim()
    
    # Si el mensaje limpio es descriptivo (más de 15 caracteres y contiene información útil), usarlo directamente
    if ($mensajeLimpio.Length -gt 15 -and $mensajeLimpio -notmatch "^(actualizacion|mejora|correccion|arreglo|fix|update|mejoras)$") {
        # Capitalizar primera letra
        $mensajeLimpio = $mensajeLimpio.Substring(0,1).ToUpper() + $mensajeLimpio.Substring(1)
        return $mensajeLimpio
    }
    
    # Patrones específicos y sus traducciones
    if ($mensajeLower -match "observabilidad|observability|monitoring|monitoreo") {
        return "Creacion de sistema de observabilidad para detectar fallos en la aplicacion"
    }
    if ($mensajeLower -match "cache|redis") {
        return "Creado sistema de cache (Redis)"
    }
    if ($mensajeLower -match "subida.*automatica|upload.*auto|ingesta") {
        if ($mensajeLower -notmatch "organizar|limpieza|documentos") {
            return "Revision completa del sistema de subida automatica de archivos"
        }
    }
    if ($mensajeLower -match "correlacion.*timestamp|correlacion.*gps|correlacion.*estabilidad") {
        return "Detectados fallos en la correlacion de timestamp entre estabilidad y GPS"
    }
    if ($mensajeLower -match "formacion|formación|estudiantes|ejercicios|visor") {
        if ($mensajeLower -match "mejora|completa|implementacion") {
            # Extraer detalles del mensaje
            if ($mensajeLimpio -match "estudiantes|ejercicios|visores") {
                return "Mejoras completas en el modulo de formacion: $mensajeLimpio"
            }
            return "Mejoras completas en el modulo de formacion: implementacion de estudiantes, ejercicios y visores"
        }
        return "Trabajo en el modulo de formacion"
    }
    # Verificar primero los patrones más específicos
    if ($mensajeLower -match "organizar.*documentos|limpieza.*archivos|documentos.*raiz") {
        return "Organizacion de documentacion y limpieza de archivos temporales"
    }
    if ($mensajeLower -match "documentacion.*commit|resumen.*trabajo|añadir.*documentacion") {
        return "Actualizacion de documentacion: añadida documentacion de commits y resumen de trabajo completado"
    }
    if ($mensajeLower -match "subida.*automatica|upload.*auto|ingesta") {
        return "Revision completa del sistema de subida automatica de archivos"
    }
    if ($mensajeLower -match "corregir|fix|solucionar|bug|error") {
        # Si el mensaje limpio es descriptivo, usarlo directamente
        if ($mensajeLimpio.Length -gt 15) {
            # Capitalizar primera letra
            $mensajeLimpio = $mensajeLimpio.Substring(0,1).ToUpper() + $mensajeLimpio.Substring(1)
            return $mensajeLimpio
        }
        return "Correccion de problemas detectados en el sistema"
    }
    if ($mensajeLower -match "mejora|optimizar|refactor|performance") {
        return "Mejora y optimizacion del rendimiento del sistema"
    }
    if ($mensajeLower -match "nueva funcionalidad|feat|implementar|agregar") {
        # Si el mensaje limpio es descriptivo, usarlo directamente
        if ($mensajeLimpio.Length -gt 15) {
            # Capitalizar primera letra
            $mensajeLimpio = $mensajeLimpio.Substring(0,1).ToUpper() + $mensajeLimpio.Substring(1)
            return $mensajeLimpio
        }
        return "Implementacion de nueva funcionalidad"
    }
    if ($mensajeLower -match "documentacion|docs|manual") {
        if ($mensajeLimpio.Length -gt 10) {
            return "Actualizacion de documentacion: $mensajeLimpio"
        }
        return "Actualizacion de documentacion"
    }
    if ($mensajeLower -match "test|prueba|validacion") {
        return "Pruebas y validacion del sistema"
    }
    
    # Si no hay patrón claro, analizar archivos modificados
    if ($archivos -and $archivos.Count -gt 0) {
        $backend = ($archivos | Where-Object { $_ -match "backend" }).Count
        $frontend = ($archivos | Where-Object { $_ -match "frontend" }).Count
        $docs = ($archivos | Where-Object { $_ -match "\.md$" }).Count
        
        if ($backend -gt 5 -and $frontend -gt 5) {
            return "Trabajo en funcionalidades del sistema (backend y frontend)"
        } elseif ($backend -gt 5) {
            return "Desarrollo de funcionalidades del servidor"
        } elseif ($frontend -gt 5) {
            return "Mejoras en la interfaz de usuario"
        } elseif ($docs -gt 10) {
            return "Actualizacion de documentacion del proyecto"
        }
    }
    
    # Si hay un mensaje limpio descriptivo, usarlo
    if ($mensajeLimpio.Length -gt 10 -and $mensajeLimpio.Length -lt 100) {
        return $mensajeLimpio
    }
    
    # Si no hay nada específico, usar el mensaje original simplificado
    $mensajeSimple = $mensaje -replace "^(feat|fix|docs|refactor|test|chore|perf|style|build|ci):\s*", ""
    $mensajeSimple = $mensajeSimple.Trim()
    if ($mensajeSimple.Length -gt 80) {
        $mensajeSimple = $mensajeSimple.Substring(0, 77) + "..."
    }
    return $mensajeSimple
}

# Analizar commits y archivos por día
Write-ColorOutput "Green" "[INFO] Analizando trabajo realizado..."
$trabajoPorDia = @{}

try {
    # Obtener commits con formato simple
    $CommitsOutput = git log --since="$fechaInicioStr" --until="$fechaFinStr" --pretty=format:"%H|%ad|%s" --date=short 2>&1
    
    if ($LASTEXITCODE -eq 0 -and $CommitsOutput) {
        # Convertir a array de strings
        if ($CommitsOutput -is [string]) {
            $Commits = $CommitsOutput -split "`r?`n"
        } else {
            $Commits = @($CommitsOutput)
        }
        
        $separador = '|'
        # Filtrar líneas válidas que contengan el separador
        $CommitsArray = @()
        foreach ($linea in $Commits) {
            if ($linea -and $linea.Contains('|') -and $linea.Length -gt 10) {
                $CommitsArray += $linea
            }
        }
        
        if ($CommitsArray.Count -gt 0) {
            foreach ($commit in $CommitsArray) {
                $parts = $commit -split '\|', 3
                if ($parts.Count -ge 3) {
                    $hash = $parts[0].Trim()
                    $fecha = $parts[1].Trim()
                    $mensaje = $parts[2].Trim()
                    
                    # Validar que la fecha sea válida
                    try {
                        $fechaObj = [DateTime]::Parse($fecha)
                        $diaSemana = $fechaObj.DayOfWeek.value__
                        $nombreDia = $diasSemana[$diaSemana]
                        
                        if (-not $trabajoPorDia.ContainsKey($fecha)) {
                            $trabajoPorDia[$fecha] = @{
                                DiaSemana = $nombreDia
                                Fecha = $fecha
                                Actividades = @()
                            }
                        }
                        
                        # Obtener archivos modificados para este commit
                        $archivosCommit = @()
                        try {
                            $archivosOutput = git diff-tree --no-commit-id --name-only -r $hash 2>&1
                            if ($archivosOutput) {
                                if ($archivosOutput -is [string]) {
                                    $archivosCommit = $archivosOutput -split "`r?`n" | Where-Object { $_ -and $_ -notmatch "^\s*$" }
                                } else {
                                    $archivosCommit = $archivosOutput | Where-Object { $_ -and $_ -notmatch "^\s*$" }
                                }
                            }
                        } catch {
                            # Ignorar errores al obtener archivos
                        }
                        
                        $descripcion = TraducirMensajeCommit($mensaje, $archivosCommit)
                        if ($descripcion -and $descripcion.Length -gt 0) {
                            $trabajoPorDia[$fecha].Actividades += $descripcion
                        }
                    } catch {
                        # Ignorar fechas inválidas
                    }
                }
            }
        }
    }
} catch {
    Write-ColorOutput "Yellow" "[AVISO] Error al analizar commits: $($_.Exception.Message)"
}

# Si no hay commits, analizar archivos modificados por día
if ($trabajoPorDia.Count -eq 0) {
    Write-ColorOutput "Yellow" "[INFO] No se encontraron commits, analizando archivos modificados..."
    
    try {
        $ArchivosModificados = git log --since="$fechaInicioStr" --until="$fechaFinStr" --pretty=format:"%ad" --date=short --name-only 2>&1
        
        if ($LASTEXITCODE -eq 0 -and $ArchivosModificados) {
            $lineas = $ArchivosModificados -split "`n"
            $fechaActual = $null
            $archivosDia = @()
            
            foreach ($linea in $lineas) {
                if ($linea -match "^\d{4}-\d{2}-\d{2}$") {
                    # Es una fecha
                    if ($fechaActual -and $archivosDia.Count -gt 0) {
                        $diaSemana = (Get-Date $fechaActual).DayOfWeek.value__
                        $nombreDia = $diasSemana[$diaSemana]
                        
                        if (-not $trabajoPorDia.ContainsKey($fechaActual)) {
                            $trabajoPorDia[$fechaActual] = @{
                                DiaSemana = $nombreDia
                                Fecha = $fechaActual
                                Actividades = @()
                            }
                        }
                        
                        $backend = ($archivosDia | Where-Object { $_ -match "backend" }).Count
                        $frontend = ($archivosDia | Where-Object { $_ -match "frontend" }).Count
                        $docs = ($archivosDia | Where-Object { $_ -match "\.md$" }).Count
                        
                        if ($backend -gt 0 -and $frontend -gt 0) {
                            $trabajoPorDia[$fechaActual].Actividades += "Trabajo en funcionalidades del sistema (backend y frontend)"
                        } elseif ($backend -gt 0) {
                            $trabajoPorDia[$fechaActual].Actividades += "Desarrollo de funcionalidades del servidor"
                        } elseif ($frontend -gt 0) {
                            $trabajoPorDia[$fechaActual].Actividades += "Mejoras en la interfaz de usuario"
                        } elseif ($docs -gt 0) {
                            $trabajoPorDia[$fechaActual].Actividades += "Actualizacion de documentacion"
                        } else {
                            $trabajoPorDia[$fechaActual].Actividades += "Mantenimiento y mejoras del sistema"
                        }
                    }
                    
                    $fechaActual = $linea
                    $archivosDia = @()
                } elseif ($linea -and $linea -notmatch "^\s*$" -and $fechaActual) {
                    $archivosDia += $linea.Trim()
                }
            }
        }
    } catch {
        # Ignorar errores
    }
}

# Generar reporte
$Reporte = "# REPORTE DE TRABAJO SEMANAL - DobackSoft`n`n"
$Reporte += "**Desarrollador:** $NombreDesarrollador`n"
$Reporte += "**Periodo:** $fechaInicioStr a $fechaFinStr`n`n"
$Reporte += "---`n`n"

if ($trabajoPorDia.Count -gt 0) {
    # Ordenar por fecha
    $fechasOrdenadas = $trabajoPorDia.Keys | Sort-Object
    
    foreach ($fecha in $fechasOrdenadas) {
        $dia = $trabajoPorDia[$fecha]
        $Reporte += "**$($dia.DiaSemana) ($fecha):**`n`n"
        
        # Eliminar duplicados y ordenar
        $actividadesUnicas = $dia.Actividades | Select-Object -Unique
        
        foreach ($actividad in $actividadesUnicas) {
            $Reporte += "- $actividad`n"
        }
        
        $Reporte += "`n"
    }
} else {
    $Reporte += "No se encontraron actividades registradas en este periodo.`n`n"
    $Reporte += "**Nota:** Esto puede deberse a que:`n"
    $Reporte += "- No se han realizado commits en este periodo`n"
    $Reporte += "- El repositorio no esta inicializado`n"
    $Reporte += "- Los cambios aun no se han guardado en Git`n`n"
}

$Reporte += "---`n`n"
$Reporte += "**Generado automaticamente el:** $FechaReporte $(Get-Date -Format "HH:mm:ss")`n"

# Guardar reporte
$OutputPath = Join-Path $ProyectoRoot $OutputDir
if (-not (Test-Path $OutputPath)) {
    New-Item -ItemType Directory -Path $OutputPath -Force | Out-Null
}

$ArchivoCompleto = Join-Path $OutputPath $NombreArchivo
# Usar UTF8 con BOM para que los acentos se vean bien
$Utf8WithBom = New-Object System.Text.UTF8Encoding $true
[System.IO.File]::WriteAllText($ArchivoCompleto, $Reporte, $Utf8WithBom)

Write-ColorOutput "Green" "[OK] Reporte diario generado exitosamente!"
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
Write-Output "  [TIP] Puedes copiar el contenido de este archivo y enviarlo a tu jefe por email."
Write-Output ""

Write-ColorOutput "Green" "[OK] Reporte diario completado!"
