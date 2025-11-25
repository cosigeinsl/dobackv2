# Script para diagnosticar problemas de ingesta en el VPS
# Uso: .\scripts\utils\diagnosticar-ingesta-vps.ps1

# Configuracion SSH
$SSH_USER = "root"
$SSH_HOST = "31.97.54.148"
$SSH_PORT = 22
$APP_DIR = "/root/dobacksoft"

# Obtener el path de la clave SSH
$SSH_KEY_PATH = Join-Path $env:USERPROFILE ".ssh\id_ed25519"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DIAGNOSTICO DE INGESTA - VPS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Funcion helper para ejecutar comandos SSH
function Invoke-SSHCommand {
    param([string]$Command)
    
    if (Test-Path $SSH_KEY_PATH) {
        ssh -i $SSH_KEY_PATH -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" $Command
    } else {
        ssh -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" $Command
    }
}

Write-Host "1. Verificando carpeta de ingesta..." -ForegroundColor Yellow
Write-Host ""

$folderCheck = "if [ -d /root/dobacksoft/data/datosDoback ]; then echo 'OK: Carpeta de ingesta existe'; ls -la /root/dobacksoft/data/datosDoback | head -10; else echo 'ERROR: Carpeta de ingesta no existe'; fi"

Invoke-SSHCommand -Command $folderCheck

Write-Host ""
Write-Host "2. Listando archivos en carpeta de ingesta (ejemplo DOBACK023)..." -ForegroundColor Yellow
Write-Host ""

$fileList = "find /root/dobacksoft/data/datosDoback -name '*DOBACK023*' -type f | head -20 | while read f; do echo \"\$(basename \$f) - \$(ls -lh \$f | awk '{print \$5}')\"; done"

Invoke-SSHCommand -Command $fileList

Write-Host ""
Write-Host "3. Verificando jobs de ingesta en la base de datos..." -ForegroundColor Yellow
Write-Host ""

$dbCheck = "cd $APP_DIR/backend && node -e \"const { PrismaClient } = require('@prisma/client'); const prisma = new PrismaClient(); (async () => { const jobs = await prisma.ingestionJob.findMany({ where: { status: 'PENDING' }, take: 10, orderBy: { detectedAt: 'desc' } }); console.log('Jobs PENDING encontrados:', jobs.length); jobs.forEach(j => console.log(\`  - \${j.fileName} (\${j.fileType}) - \${j.status}\`)); const byType = await prisma.ingestionJob.groupBy({ by: ['fileType'], where: { status: 'PENDING' }, _count: true }); console.log('\\nPor tipo:'); byType.forEach(g => console.log(\`  - \${g.fileType}: \${g._count}\`)); await prisma.\$disconnect(); })().catch(e => { console.error('Error:', e.message); process.exit(1); });\""

Invoke-SSHCommand -Command $dbCheck

Write-Host ""
Write-Host "4. Verificando archivos por tipo (ejemplo fecha 20251008)..." -ForegroundColor Yellow
Write-Host ""

$typeCheck = "find /root/dobacksoft/data/datosDoback -name '*20251008*' -type f | while read f; do echo \"\$(basename \$f)\"; done | sort"

Invoke-SSHCommand -Command $typeCheck

Write-Host ""
Write-Host "5. Verificando si hay archivos que no se parsearon correctamente..." -ForegroundColor Yellow
Write-Host ""

$parseCheck = "find /root/dobacksoft/data/datosDoback -name '*.txt' -type f | head -30 | while read f; do name=\$(basename \$f); if ! echo \"\$name\" | grep -qE '^(GPS|ESTABILIDAD|ROTATIVO|CAN)_DOBACK[0-9]+_[0-9]{8}\\.txt$'; then echo \"Formato no reconocido: \$name\"; fi; done"

Invoke-SSHCommand -Command $parseCheck

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DIAGNOSTICO COMPLETADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Presiona Enter para salir..." -ForegroundColor Gray
$null = Read-Host

