# Script PowerShell para exportar e importar la base de datos completa

$SERVER_IP = "31.97.54.148"
$SSH_USER = "root"
$SSH_KEY = "$env:USERPROFILE\.ssh\id_ed25519"
$LOCAL_BACKUP_DIR = ".\backups"
$TIMESTAMP = Get-Date -Format "yyyyMMdd_HHmmss"
$BACKUP_FILE = "dobacksoft_completo_$TIMESTAMP.sql"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  EXPORTAR E IMPORTAR BBDD COMPLETA" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Crear directorio local de backups
Write-Host "1. Creando directorio de backups local..." -ForegroundColor Yellow
if (-not (Test-Path $LOCAL_BACKUP_DIR)) {
    New-Item -ItemType Directory -Path $LOCAL_BACKUP_DIR | Out-Null
}
Write-Host "   Directorio: $LOCAL_BACKUP_DIR" -ForegroundColor Green
Write-Host ""

# 2. Exportar base de datos completa desde el servidor
Write-Host "2. Exportando base de datos completa desde el servidor..." -ForegroundColor Yellow
Write-Host "   Esto puede tardar varios minutos..." -ForegroundColor Cyan
Write-Host ""

$exportScript = @"
#!/bin/bash
source /root/dobacksoft/.env
DB_PASSWORD=\$(echo \$DATABASE_URL | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_USER=\$(echo \$DATABASE_URL | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_HOST=\$(echo \$DATABASE_URL | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=\$(echo \$DATABASE_URL | sed -n 's|.*@[^:]*:\([^/]*\)/.*|\1|p')
DB_NAME="dobacksoft"

export PGPASSWORD="\$DB_PASSWORD"

# Hacer dump completo en formato SQL plano (sin restricciones)
echo "Exportando base de datos..."
pg_dump -h "\${DB_HOST:-localhost}" -p "\${DB_PORT:-5432}" -U "\$DB_USER" -d "\$DB_NAME" \
    --no-owner \
    --no-privileges \
    --format=plain \
    --verbose \
    > /tmp/$BACKUP_FILE 2>&1

if [ \$? -eq 0 ]; then
    echo "EXPORT_SUCCESS"
    echo "Tamaño: \$(du -h /tmp/$BACKUP_FILE | cut -f1)"
else
    echo "EXPORT_ERROR"
    exit 1
fi
"@

# Crear script temporal en el servidor
$tempScript = "/tmp/export_bbdd.sh"
ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "cat > $tempScript << 'EOFMARKER'
$exportScript
EOFMARKER
" 2>&1 | Out-Null

# Ejecutar script de exportación
$exportOutput = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "chmod +x $tempScript && bash $tempScript" 2>&1

Write-Host $exportOutput

if ($exportOutput -match "EXPORT_SUCCESS") {
    Write-Host "   Exportación exitosa" -ForegroundColor Green
} else {
    Write-Host "   ERROR en la exportación" -ForegroundColor Red
    exit 1
}
Write-Host ""

# 3. Descargar archivo desde el servidor
Write-Host "3. Descargando archivo desde el servidor..." -ForegroundColor Yellow
$remoteFile = "/tmp/$BACKUP_FILE"
$localFile = "$LOCAL_BACKUP_DIR\$BACKUP_FILE"

scp -i $SSH_KEY "${SSH_USER}@${SERVER_IP}:$remoteFile" $localFile 2>&1 | Out-Host

if (Test-Path $localFile) {
    $fileSize = (Get-Item $localFile).Length / 1MB
    Write-Host "   Archivo descargado: $localFile" -ForegroundColor Green
    Write-Host "   Tamaño: $([math]::Round($fileSize, 2)) MB" -ForegroundColor Green
} else {
    Write-Host "   ERROR: No se pudo descargar el archivo" -ForegroundColor Red
    exit 1
}
Write-Host ""

# 4. Preparar base de datos en el servidor
Write-Host "4. Preparando base de datos en el servidor..." -ForegroundColor Yellow

$prepareScript = @"
#!/bin/bash
source /root/dobacksoft/.env
DB_PASSWORD=\$(echo \$DATABASE_URL | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_USER=\$(echo \$DATABASE_URL | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_HOST=\$(echo \$DATABASE_URL | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=\$(echo \$DATABASE_URL | sed -n 's|.*@[^:]*:\([^/]*\)/.*|\1|p')
DB_NAME="dobacksoft"

export PGPASSWORD="\$DB_PASSWORD"

# Terminar conexiones activas
echo "Terminando conexiones activas..."
psql -h "\${DB_HOST:-localhost}" -p "\${DB_PORT:-5432}" -U "\$DB_USER" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '\$DB_NAME' AND pid <> pg_backend_pid();" 2>/dev/null || true

# Eliminar base de datos existente
echo "Eliminando base de datos existente..."
dropdb -h "\${DB_HOST:-localhost}" -p "\${DB_PORT:-5432}" -U "\$DB_USER" "\$DB_NAME" 2>/dev/null || true

# Crear nueva base de datos
echo "Creando nueva base de datos..."
createdb -h "\${DB_HOST:-localhost}" -p "\${DB_PORT:-5432}" -U "\$DB_USER" "\$DB_NAME"

if [ \$? -eq 0 ]; then
    echo "PREPARE_SUCCESS"
else
    echo "PREPARE_ERROR"
    exit 1
fi
"@

$prepareScriptFile = "/tmp/prepare_bbdd.sh"
ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "cat > $prepareScriptFile << 'EOFMARKER'
$prepareScript
EOFMARKER
" 2>&1 | Out-Null

$prepareOutput = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "chmod +x $prepareScriptFile && bash $prepareScriptFile" 2>&1

Write-Host $prepareOutput

if ($prepareOutput -match "PREPARE_SUCCESS") {
    Write-Host "   Base de datos preparada" -ForegroundColor Green
} else {
    Write-Host "   ERROR al preparar la base de datos" -ForegroundColor Red
    exit 1
}
Write-Host ""

# 5. Subir archivo al servidor
Write-Host "5. Subiendo archivo al servidor..." -ForegroundColor Yellow
$serverBackupDir = "/root/dobacksoft/backups"
$serverFile = "$serverBackupDir/$BACKUP_FILE"

ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "mkdir -p $serverBackupDir" 2>&1 | Out-Null
scp -i $SSH_KEY $localFile "${SSH_USER}@${SERVER_IP}:$serverFile" 2>&1 | Out-Host

Write-Host "   Archivo subido: $serverFile" -ForegroundColor Green
Write-Host ""

# 6. Importar archivo en el servidor
Write-Host "6. Importando archivo en el servidor..." -ForegroundColor Yellow
Write-Host "   Esto puede tardar varios minutos..." -ForegroundColor Cyan
Write-Host ""

$importScript = @"
#!/bin/bash
source /root/dobacksoft/.env
DB_PASSWORD=\$(echo \$DATABASE_URL | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_USER=\$(echo \$DATABASE_URL | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_HOST=\$(echo \$DATABASE_URL | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=\$(echo \$DATABASE_URL | sed -n 's|.*@[^:]*:\([^/]*\)/.*|\1|p')
DB_NAME="dobacksoft"
SQL_FILE="$serverFile"

export PGPASSWORD="\$DB_PASSWORD"

echo "Importando archivo SQL..."
psql -h "\${DB_HOST:-localhost}" -p "\${DB_PORT:-5432}" -U "\$DB_USER" -d "\$DB_NAME" \
    -v ON_ERROR_STOP=0 \
    -f "\$SQL_FILE" > /tmp/import_bbdd_completo.log 2>&1

IMPORT_EXIT=\$?

# Verificar importación
TABLE_COUNT=\$(psql -h "\${DB_HOST:-localhost}" -p "\${DB_PORT:-5432}" -U "\$DB_USER" -d "\$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
DB_SIZE=\$(psql -h "\${DB_HOST:-localhost}" -p "\${DB_PORT:-5432}" -U "\$DB_USER" -d "\$DB_NAME" -t -c "SELECT pg_size_pretty(pg_database_size('\$DB_NAME'));" 2>/dev/null | tr -d ' ')

echo "IMPORT_EXIT_CODE:\$IMPORT_EXIT"
echo "TABLE_COUNT:\$TABLE_COUNT"
echo "DB_SIZE:\$DB_SIZE"
"@

$importScriptFile = "/tmp/import_bbdd.sh"
ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "cat > $importScriptFile << 'EOFMARKER'
$importScript
EOFMARKER
" 2>&1 | Out-Null

$importOutput = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "chmod +x $importScriptFile && bash $importScriptFile" 2>&1

Write-Host $importOutput
Write-Host ""

# Extraer resultados
$tableCount = if ($importOutput -match "TABLE_COUNT:(\d+)") { $matches[1] } else { "0" }
$dbSize = if ($importOutput -match "DB_SIZE:(.+)") { $matches[1] } else { "0" }
$importExit = if ($importOutput -match "IMPORT_EXIT_CODE:(\d+)") { $matches[1] } else { "1" }

# 7. Resumen final
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PROCESO COMPLETADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Resumen:" -ForegroundColor Yellow
Write-Host "  Archivo exportado: $localFile" -ForegroundColor White
Write-Host "  Archivo en servidor: $serverFile" -ForegroundColor White
Write-Host "  Tablas importadas: $tableCount" -ForegroundColor $(if ([int]$tableCount -gt 0) { "Green" } else { "Red" })
Write-Host "  Tamaño de la base de datos: $dbSize" -ForegroundColor White
Write-Host "  Código de salida: $importExit" -ForegroundColor $(if ($importExit -eq "0") { "Green" } else { "Red" })
Write-Host ""

if ([int]$tableCount -gt 0) {
    Write-Host "   Importación exitosa!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Ahora puedes hacer el backup completo:" -ForegroundColor Cyan
    Write-Host "  ssh -i $SSH_KEY ${SSH_USER}@${SERVER_IP} 'bash /root/backup-bbdd-completo.sh'" -ForegroundColor White
} else {
    Write-Host "   ERROR: No se importaron tablas" -ForegroundColor Red
    Write-Host ""
    Write-Host "Revisando logs..." -ForegroundColor Yellow
    ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "tail -30 /tmp/import_bbdd_completo.log" 2>&1 | Select-Object -First 20
}
Write-Host ""

