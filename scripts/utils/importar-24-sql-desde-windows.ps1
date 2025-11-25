# Script PowerShell para importar 24.sql desde Windows

$SERVER_IP = "31.97.54.148"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  IMPORTAR 24.SQL DESDE WINDOWS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "1. Verificando archivo 24.sql en el servidor..." -ForegroundColor Yellow
$fileExists = ssh root@${SERVER_IP} "test -f /home/doback/Desktop/24.sql && echo 'existe' || echo 'no existe'"
if ($fileExists -match "no existe") {
    Write-Host "   ERROR: No se encontro el archivo /home/doback/Desktop/24.sql" -ForegroundColor Red
    Write-Host "   Verifica que el archivo existe en el escritorio de doback" -ForegroundColor Yellow
    exit 1
}
Write-Host "   Archivo encontrado" -ForegroundColor Green
Write-Host ""

Write-Host "2. Copiando script de importacion al servidor..." -ForegroundColor Yellow
$scriptPath = Join-Path $PSScriptRoot "importar-24-sql.sh"
if (Test-Path $scriptPath) {
    scp $scriptPath root@${SERVER_IP}:/root/importar-24-sql.sh
    ssh root@${SERVER_IP} "chmod +x /root/importar-24-sql.sh"
    Write-Host "   Script copiado" -ForegroundColor Green
} else {
    Write-Host "   ERROR: No se encontro el script importar-24-sql.sh" -ForegroundColor Red
    exit 1
}
Write-Host ""

Write-Host "3. Ejecutando script de importacion..." -ForegroundColor Yellow
Write-Host "   (Este proceso puede tardar varios minutos)" -ForegroundColor Cyan
Write-Host ""

# Ejecutar el script - necesitamos pasar la entrada interactiva
ssh -t root@${SERVER_IP} "bash /root/importar-24-sql.sh"

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PROCESO COMPLETADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Si hubo errores, revisa los logs en el servidor:" -ForegroundColor Yellow
Write-Host "  - Importacion SQL: /tmp/import_24_sql.log" -ForegroundColor White
Write-Host "  - Prisma migrations: /tmp/prisma_migrate.log" -ForegroundColor White
Write-Host "  - Prisma generate: /tmp/prisma_generate.log" -ForegroundColor White
Write-Host ""
Write-Host "Para verificar la base de datos:" -ForegroundColor Yellow
Write-Host "  ssh root@${SERVER_IP} 'psql -h localhost -U postgres -d dobacksoft -c \"\\dt\"'" -ForegroundColor White
Write-Host ""

