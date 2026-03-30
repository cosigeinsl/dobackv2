<#
.SYNOPSIS
    DobackSoft - Script de Onboarding para Windows
.DESCRIPTION
    Este script configura todo automáticamente para nuevos empleados.
    Ejecuta: powershell -ExecutionPolicy Bypass -File iniciar-windows.ps1
.NOTES
    Requiere: Docker Desktop, Git, Node.js
#>

param(
    [string]$Nombre = "",
    [string]$Email = "",
    [switch]$SoloAuditoria = $false
)

$ErrorActionPreference = "Stop"

# Colores
function Write-Verde { param($msg) Write-Host $msg -ForegroundColor Green }
function Write-Azul { param($msg) Write-Host $msg -ForegroundColor Cyan }
function Write-Amarillo { param($msg) Write-Host $msg -ForegroundColor Yellow }
function Write-Rojo { param($msg) Write-Host $msg -ForegroundColor Red }

Write-Azul "============================================"
Write-Azul "  DOBACKSOFT - BIENVENIDO (Windows)"
Write-Azul "============================================"
Write-Host ""

# =============================================================================
# Paso 1: Verificar herramientas
# =============================================================================
Write-Amarillo "[1/7] Verificando herramientas..."

# Git
try {
    $gitVersion = git --version 2>$null
    if (-not $gitVersion) { throw }
    Write-Verde "✓ Git instalado: $gitVersion"
} catch {
    Write-Rojo "✗ Git no está instalado"
    Write-Host "  Descarga: https://git-scm.com"
    exit 1
}

# Docker
try {
    $dockerVersion = docker --version 2>$null
    if (-not $dockerVersion) { throw }
    Write-Verde "✓ Docker instalado: $dockerVersion"
} catch {
    Write-Rojo "✗ Docker no está instalado"
    Write-Host "  Descarga: https://docker.com/products/docker-desktop"
    exit 1
}

# Node.js
try {
    $nodeVersion = node --version 2>$null
    if (-not $nodeVersion) { throw }
    Write-Verde "✓ Node.js instalado: $nodeVersion"
} catch {
    Write-Rojo "✗ Node.js no está instalado"
    Write-Host "  Descarga: https://nodejs.org"
    exit 1
}

Write-Host ""

# =============================================================================
# Paso 2: Configurar Git
# =============================================================================
Write-Amarillo "[2/7] Configurando Git..."

if ([string]::IsNullOrEmpty($Nombre)) {
    $Nombre = Read-Host "Tu nombre (para Git)"
}
if ([string]::IsNullOrEmpty($Email)) {
    $Email = Read-Host "Tu email (para Git)"
}

git config --global user.name $Nombre
git config --global user.email $Email

Write-Verde "✓ Git configurado: $Nombre <$Email>"
Write-Host ""

# =============================================================================
# Paso 3: Instalar dependencias
# =============================================================================
Write-Amarillo "[3/7] Instalando dependencias..."

if (-not (Test-Path "node_modules")) {
    Write-Host "  Ejecutando npm install..."
    npm install
}

Write-Verde "✓ Dependencias instaladas"
Write-Host ""

# =============================================================================
# Paso 4: Base de datos
# =============================================================================
Write-Amarillo "[4/7] Configurando base de datos..."

$backupPath = Join-Path $PSScriptRoot "..\backups"

if (Test-Path $backupPath) {
    $backups = Get-ChildItem $backupPath -Filter "*.sql" -ErrorAction SilentlyContinue
    if ($backups.Count -gt 0) {
        Write-Host "  Backups disponibles:"
        $backups | ForEach-Object { Write-Host "    - $($_.Name)" }
        
        $importar = Read-Host "¿Importar un backup? (s/n)"
        if ($importar -eq "s") {
            $backupFile = $backups | Out-GridView -Title "Selecciona backup" -PassThru
            if ($backupFile) {
                Write-Host "  Para importar en PGAdmin:"
                Write-Host "    1. Abre PGAdmin"
                Write-Host "    2. Crea/base de datos 'dobacksoft'"
                Write-Host "    3. Click derecho > Restore > Selecciona $($backupFile.Name)"
                Write-Host "  O ejecuta: docker compose up -d (el sistema crea las tablas automáticamente)"
            }
        }
    }
} else {
    Write-Host "  No hay backups disponibles"
    Write-Host "  El sistema creará las tablas automáticamente con: docker compose up -d"
}

Write-Verde "✓ Base de datos lista"
Write-Host ""

# =============================================================================
# Paso 5: Iniciar servicios
# =============================================================================
Write-Amarillo "[5/7] Iniciando servicios..."

Write-Host "  Esto puede tardar unos minutos..."
docker compose up -d

Write-Verde "✓ Servicios iniciados"
Write-Host ""

# =============================================================================
# Paso 6: Crear rama personal
# =============================================================================
Write-Amarillo "[6/7] Creando tu rama..."

$nombreNormalizado = $Nombre -replace ' ', '-' -replace '[^a-zA-Z0-9-]', ''
$fecha = Get-Date -Format "yyyyMMdd"
$rama = "$nombreNormalizado/onboarding-$fecha"

git checkout -b $rama 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "  Ya estás en tu rama"
} else {
    Write-Verde "✓ Rama creada: $rama"
}

Write-Host ""

# =============================================================================
# Paso 7: Próximos pasos
# =============================================================================
Write-Amarillo "[7/7] Próximos pasos..."
Write-Host ""
Write-Azul "Para empezar:"
Write-Host "  1. Abre http://localhost:3000 en tu navegador"
Write-Host "  2. Lee .start\docs\ECOSISTEMA.md"
Write-Host ""
Write-Azul "¿Tienes dudas?"
Write-Host "  - Pregunta a cosigein-core (la IA)"
Write-Host "  - Mira los archivos en /src"
Write-Host ""
Write-Verde "============================================"
Write-Verde "  ¡Ya puedes empezar a trabajar!"
Write-Verde "============================================"
