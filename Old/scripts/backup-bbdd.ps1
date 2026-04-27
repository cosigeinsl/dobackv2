# Backup de la base de datos DobackSoft
# Invoca el script completo de backup. Uso: .\scripts\backup-bbdd.ps1 [-Comprimir]
# El backup se guarda en backups/dobacksoft_backup_YYYYMMDD_HHMMSS.sql

param(
    [switch]$Comprimir
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backupScript = Join-Path $scriptDir "backup\backup-bbdd-desde-windows.ps1"

if (-not (Test-Path $backupScript)) {
    Write-Error "No se encontró $backupScript"
    exit 1
}

& $backupScript @PSBoundParameters
