# Script para verificar si los cambios estan en el VPS
# Uso: .\scripts\utils\verificar-cambios-vps.ps1

# Configuracion SSH
$SSH_USER = "root"
$SSH_HOST = "31.97.54.148"
$SSH_PORT = 22
$APP_DIR = "/root/dobacksoft"

# Obtener el path de la clave SSH
$SSH_KEY_PATH = Join-Path $env:USERPROFILE ".ssh\id_ed25519"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  VERIFICAR CAMBIOS EN VPS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Funcion helper para ejecutar comandos SSH
function Invoke-SSHCommand {
    param([string]$Command)
    
    if (Test-Path $SSH_KEY_PATH) {
        ssh -i $SSH_KEY_PATH -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" $Command
    }
    else {
        ssh -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" $Command
    }
}

Write-Host "1. Verificando cambios de INGESTA (agrupacion de archivos)..." -ForegroundColor Yellow
Write-Host ""

$ingestionCheck = "cd $APP_DIR/backend/src/services && if grep -q 'hasEstabilidad.*hasGPS.*hasRotativo' IngestionService.ts; then echo 'OK: Validacion de agrupacion encontrada'; grep -A 5 'hasEstabilidad.*hasGPS.*hasRotativo' IngestionService.ts | head -10; else echo 'ERROR: Validacion de agrupacion NO encontrada'; fi"

Invoke-SSHCommand -Command $ingestionCheck

Write-Host ""
Write-Host "2. Verificando cambios de CAMBIO DE CONTRASENA..." -ForegroundColor Yellow
Write-Host ""

$passwordCheck = "cd $APP_DIR/frontend/src/pages && if grep -q 'showChangePassword' Perfil.tsx; then echo 'OK: Funcionalidad de cambio de contrasena encontrada'; grep -n 'showChangePassword\|changePassword\|Cambiar Contrasena' Perfil.tsx | head -5; else echo 'ERROR: Funcionalidad de cambio de contrasena NO encontrada'; fi"

Invoke-SSHCommand -Command $passwordCheck

Write-Host ""
Write-Host "3. Verificando endpoint de cambio de contrasena en backend..." -ForegroundColor Yellow
Write-Host ""

$endpointCheck = "cd $APP_DIR/backend/src/routes && if grep -q 'change-password' auth.ts; then echo 'OK: Endpoint /api/auth/change-password encontrado'; grep -n 'change-password' auth.ts; else echo 'ERROR: Endpoint /api/auth/change-password NO encontrado'; fi"

Invoke-SSHCommand -Command $endpointCheck

Write-Host ""
Write-Host "4. Verificando ultima fecha de modificacion de archivos..." -ForegroundColor Yellow
Write-Host ""

$dateCheck = "ls -lh $APP_DIR/backend/src/services/IngestionService.ts $APP_DIR/frontend/src/pages/Perfil.tsx $APP_DIR/backend/src/routes/auth.ts 2>/dev/null | awk '{print \$6, \$7, \$8, \$9}'"

Invoke-SSHCommand -Command $dateCheck

Write-Host ""
Write-Host "5. Verificando version del codigo (ultimo commit)..." -ForegroundColor Yellow
Write-Host ""

$gitCheck = "cd $APP_DIR && git log --oneline -1 2>/dev/null || echo 'No se puede verificar'"

Invoke-SSHCommand -Command $gitCheck

Write-Host ""
Write-Host "6. Verificando si el backend tiene axios instalado..." -ForegroundColor Yellow
Write-Host ""

$axiosCheck = "cd $APP_DIR/backend && if grep -q axios package.json; then echo 'OK: axios esta en package.json'; grep axios package.json | head -1; else echo 'ERROR: axios NO esta en package.json'; fi && if [ -d node_modules/axios ]; then echo 'OK: axios esta instalado'; else echo 'ERROR: axios NO esta instalado'; fi"

Invoke-SSHCommand -Command $axiosCheck

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  VERIFICACION COMPLETADA" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Presiona Enter para salir..." -ForegroundColor Gray
$null = Read-Host
