# Script para copiar backup SQL al servidor
# Uso: .\scripts\utils\copiar-backup-sql-al-servidor.ps1

Write-Host "[*] Copiando backup SQL al servidor..." -ForegroundColor Cyan
Write-Host ""

# Configuración
$SSH_USER = "root"
$SSH_HOST = "31.97.54.148"
$APP_DIR = "/root/dobacksoft"
$BACKUP_FILE = "plano2411.sql"

# Verificar que el archivo existe localmente
if (-not (Test-Path $BACKUP_FILE)) {
    Write-Host "[ERROR] No se encontro el archivo $BACKUP_FILE en la raiz del proyecto" -ForegroundColor Red
    Write-Host ""
    Write-Host "[INFO] Archivos .sql encontrados:" -ForegroundColor Yellow
    Get-ChildItem -Path . -Filter "*.sql" | Select-Object Name, @{Name="Tamano";Expression={"{0:N2} MB" -f ($_.Length / 1MB)}}
    exit 1
}

$fileSize = (Get-Item $BACKUP_FILE).Length / 1MB
Write-Host "[OK] Archivo encontrado: $BACKUP_FILE" -ForegroundColor Green
Write-Host "   Tamano: $([math]::Round($fileSize, 2)) MB" -ForegroundColor Gray
Write-Host ""

# Confirmar copia
Write-Host "[INFO] Detalles de la copia:" -ForegroundColor Yellow
Write-Host "   Origen: $(Resolve-Path $BACKUP_FILE)" -ForegroundColor Gray
Write-Host "   Destino: $SSH_USER@$SSH_HOST:$APP_DIR/$BACKUP_FILE" -ForegroundColor Gray
Write-Host ""
$confirm = Read-Host "Continuar? (s/n)"

if ($confirm -ne "s" -and $confirm -ne "S") {
    Write-Host "[CANCELADO] Operacion cancelada" -ForegroundColor Red
    exit 0
}

Write-Host ""
Write-Host "[*] Copiando archivo al servidor..." -ForegroundColor Yellow
Write-Host "   Esto puede tardar varios minutos si el archivo es grande..." -ForegroundColor Gray
Write-Host ""

# Copiar archivo
try {
    scp -o StrictHostKeyChecking=no $BACKUP_FILE ${SSH_USER}@${SSH_HOST}:${APP_DIR}/
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] Archivo copiado exitosamente" -ForegroundColor Green
        Write-Host ""
        Write-Host "[INFO] Proximos pasos:" -ForegroundColor Yellow
        Write-Host "   1. Conecta al servidor: ssh $SSH_USER@$SSH_HOST" -ForegroundColor Gray
        Write-Host "   2. Ejecuta el script de importacion:" -ForegroundColor Gray
        Write-Host "      cd /root/dobacksoft && git pull origin main" -ForegroundColor Gray
        Write-Host "      chmod +x scripts/utils/importar-backup-sql.sh" -ForegroundColor Gray
        Write-Host "      bash scripts/utils/importar-backup-sql.sh" -ForegroundColor Gray
        Write-Host ""
    } else {
        Write-Host "[ERROR] Fallo al copiar el archivo" -ForegroundColor Red
        Write-Host "   Verifica la conexion SSH y los permisos" -ForegroundColor Yellow
        exit 1
    }
} catch {
    Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
