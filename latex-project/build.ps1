# ============================================================
# build.ps1 -- Script de compilacion LaTeX
# DobackSoft LaTeX Project
# ============================================================
#
# USO:
#   .\build.ps1                    -> Compila el informe (report)
#   .\build.ps1 -Template article  -> Compila el articulo
#   .\build.ps1 -Template report-complete -> Memoria completa con screenshots
#   .\build.ps1 -Template cv       -> Compila el CV
#   .\build.ps1 -Clean             -> Limpia archivos auxiliares
#   .\build.ps1 -All               -> Compila todas las plantillas
#
# PLANTILLAS: article | report | report-complete | presentation | thesis | book | cv
# ============================================================

param(
    [string]$Template = "report",
    [switch]$Clean,
    [switch]$All,
    [string]$Engine = "pdflatex"
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ScriptDir

function Write-Info  ($msg) { Write-Host "[INFO] $msg"  -ForegroundColor Cyan }
function Write-Ok    ($msg) { Write-Host "[OK]   $msg"  -ForegroundColor Green }
function Write-Warn  ($msg) { Write-Host "[WARN] $msg"  -ForegroundColor Yellow }
function Write-Err   ($msg) { Write-Host "[ERR]  $msg"  -ForegroundColor Red }

$Templates = @("article", "report", "report-complete", "presentation", "thesis", "book", "cv")

# ============================================================
# Compilar una plantilla
# ============================================================
function Build-Template {
    param([string]$Name)

    $TexFile = "templates\$Name.tex"
    $OutDir  = "dist\$Name"
    $OutPDF  = "$OutDir\$Name.pdf"

    if (-not (Test-Path $TexFile)) {
        Write-Err "No se encontro la plantilla: $TexFile"
        return $false
    }

    if (-not (Test-Path $OutDir)) {
        New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
    }

    Write-Info "Compilando: $Name ($Engine)..."

    & $Engine -interaction=nonstopmode -output-directory="$OutDir" "$TexFile" 2>&1 | Out-Null

    # Biber si hay bibliografia
    $AuxFile = "$OutDir\$Name.aux"
    if (Test-Path $AuxFile) {
        $auxContent = Get-Content $AuxFile -Raw -ErrorAction SilentlyContinue
        if ($auxContent -match "bibdata|bibstyle|backend=biber") {
            Write-Info "Ejecutando biber..."
            & biber --input-directory="$OutDir" "$Name" 2>&1 | Out-Null
        }
    }

    & $Engine -interaction=nonstopmode -output-directory="$OutDir" "$TexFile" 2>&1 | Out-Null
    & $Engine -interaction=nonstopmode -output-directory="$OutDir" "$TexFile" 2>&1 | Out-Null

    if (Test-Path $OutPDF) {
        $size = [math]::Round((Get-Item $OutPDF).Length / 1KB, 1)
        Write-Ok "Generado: $OutPDF ($size KB)"
        return $true
    } else {
        Write-Err "No se genero el PDF para: $Name"
        Write-Err "Revisa el log: $OutDir\$Name.log"
        return $false
    }
}

# ============================================================
# Limpiar archivos auxiliares
# ============================================================
function Clean-Project {
    Write-Info "Limpiando archivos auxiliares..."
    $extensions = @("*.aux","*.log","*.toc","*.lof","*.lot","*.out","*.bbl",
                    "*.bcf","*.blg","*.run.xml","*.idx","*.ind","*.ilg",
                    "*.nav","*.snm","*.vrb","*.synctex.gz","*.fls","*.fdb_latexmk")
    foreach ($ext in $extensions) {
        Get-ChildItem -Path . -Recurse -Filter $ext |
            Remove-Item -Force -ErrorAction SilentlyContinue
    }
    Write-Ok "Limpieza completada."
}

# ============================================================
# Verificar LaTeX
# ============================================================
function Test-LaTeXInstall {
    try {
        $ver = & $Engine --version 2>&1 | Select-Object -First 1
        Write-Info "Motor LaTeX: $ver"
        return $true
    } catch {
        Write-Err "No se encontro '$Engine'. Instala TeX Live o MiKTeX."
        Write-Info "  winget install MiKTeX.MiKTeX"
        Write-Info "  o: https://tug.org/texlive/"
        return $false
    }
}

# ============================================================
# MAIN
# ============================================================

Write-Host ""
Write-Host "============================================" -ForegroundColor Blue
Write-Host "  DobackSoft LaTeX Project -- Build System  " -ForegroundColor Blue
Write-Host "============================================" -ForegroundColor Blue
Write-Host ""

if (-not (Test-LaTeXInstall)) { exit 1 }

if (-not (Test-Path "dist")) {
    New-Item -ItemType Directory -Force -Path "dist" | Out-Null
}

if ($Clean) { Clean-Project; exit 0 }

if ($All) {
    Write-Info "Compilando todas las plantillas..."
    $success = 0; $fail = 0
    foreach ($t in $Templates) {
        if (Build-Template -Name $t) { $success++ } else { $fail++ }
    }
    Write-Host ""
    Write-Host "Resultado: $success OK, $fail errores" -ForegroundColor $(if ($fail -eq 0) { "Green" } else { "Yellow" })
    Write-Host ""
    Write-Info "PDFs generados en dist\:"
    Get-ChildItem -Path "dist" -Recurse -Filter "*.pdf" |
        ForEach-Object { Write-Host "  $($_.FullName)" -ForegroundColor Cyan }
    exit $(if ($fail -gt 0) { 1 } else { 0 })
}

if ($Template -notin $Templates) {
    Write-Err "Plantilla desconocida: '$Template'"
    Write-Info "Disponibles: $($Templates -join ', ')"
    exit 1
}

$ok = Build-Template -Name $Template

if ($ok) {
    Write-Host ""
    Write-Ok "Compilacion exitosa!"
    $pdf = "dist\$Template\$Template.pdf"
    if (Test-Path $pdf) { Start-Process $pdf }
    exit 0
} else {
    Write-Err "La compilacion fallo. Revisa el log en dist\$Template\"
    exit 1
}
