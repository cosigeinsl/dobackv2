# Script simple para exportar base de datos completa

$SERVER_IP = "31.97.54.148"
$SSH_USER = "root"
$SSH_KEY = "$env:USERPROFILE\.ssh\id_ed25519"
$TIMESTAMP = Get-Date -Format "yyyyMMdd_HHmmss"
$BACKUP_FILE = "dobacksoft_completo_$TIMESTAMP.sql"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  EXPORTAR BASE DE DATOS COMPLETA" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Exportar desde el servidor
Write-Host "1. Exportando base de datos desde el servidor..." -ForegroundColor Yellow
Write-Host "   Esto puede tardar varios minutos..." -ForegroundColor Cyan
Write-Host ""

$exportCmd = @"
source /root/dobacksoft/.env && \
DB_PASSWORD=\$(echo \$DATABASE_URL | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p') && \
DB_USER=\$(echo \$DATABASE_URL | sed -n 's|.*://\([^:]*\):.*|\1|p') && \
DB_HOST=\$(echo \$DATABASE_URL | sed -n 's|.*@\([^:]*\):.*|\1|p') && \
DB_PORT=\$(echo \$DATABASE_URL | sed -n 's|.*@[^:]*:\([^/]*\)/.*|\1|p') && \
export PGPASSWORD="\$DB_PASSWORD" && \
pg_dump -h "\${DB_HOST:-localhost}" -p "\${DB_PORT:-5432}" -U "\$DB_USER" -d dobacksoft --no-owner --no-privileges --format=plain > /tmp/$BACKUP_FILE && \
echo "EXPORTADO: \$(du -h /tmp/$BACKUP_FILE | cut -f1)"
"@

$exportResult = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" $exportCmd 2>&1

Write-Host $exportResult
Write-Host ""

if ($exportResult -match "EXPORTADO:") {
    Write-Host "   Exportación exitosa" -ForegroundColor Green
    
    # 2. Descargar archivo
    Write-Host ""
    Write-Host "2. Descargando archivo..." -ForegroundColor Yellow
    
    if (-not (Test-Path ".\backups")) {
        New-Item -ItemType Directory -Path ".\backups" | Out-Null
    }
    
    $localFile = ".\backups\$BACKUP_FILE"
    scp -i $SSH_KEY "${SSH_USER}@${SERVER_IP}:/tmp/$BACKUP_FILE" $localFile 2>&1 | Out-Host
    
    if (Test-Path $localFile) {
        $size = (Get-Item $localFile).Length / 1MB
        Write-Host "   Archivo descargado: $localFile" -ForegroundColor Green
        Write-Host "   Tamaño: $([math]::Round($size, 2)) MB" -ForegroundColor Green
        Write-Host ""
        Write-Host "========================================" -ForegroundColor Cyan
        Write-Host "  EXPORTACION COMPLETA" -ForegroundColor Cyan
        Write-Host "========================================" -ForegroundColor Cyan
        Write-Host ""
        Write-Host "Archivo guardado en: $localFile" -ForegroundColor White
        Write-Host ""
        Write-Host "Ahora puedes importarlo con:" -ForegroundColor Cyan
        Write-Host "  bash scripts/utils/importar-backup-sql.sh" -ForegroundColor White
        Write-Host "  (después de copiar el archivo al servidor)" -ForegroundColor Gray
    } else {
        Write-Host "   ERROR: No se pudo descargar el archivo" -ForegroundColor Red
    }
} else {
    Write-Host "   ERROR en la exportación" -ForegroundColor Red
}

Write-Host ""

