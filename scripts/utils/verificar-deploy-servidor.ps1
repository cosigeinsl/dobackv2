# Script de Verificacion de Deploy en Servidor
# Verifica si el script deploy.sh existe y esta configurado correctamente

param(
    [string]$SSH_HOST = "srv844849.hstgr.cloud",
    [string]$SSH_USER = "root",
    [string]$APP_DIR = "/root/dobacksoft"
)

Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  VERIFICACION DE DEPLOY EN SERVIDOR" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Verificando servidor: $SSH_USER@$SSH_HOST" -ForegroundColor Yellow
Write-Host "Directorio de aplicacion: $APP_DIR" -ForegroundColor Yellow
Write-Host ""

# 1. Verificar conexion SSH
Write-Host "1. Verificando conexion SSH..." -ForegroundColor Yellow
try {
    $sshTest = ssh -o ConnectTimeout=5 -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "echo 'OK'" 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Conexion SSH exitosa" -ForegroundColor Green
    } else {
        Write-Host "   [ERROR] Error de conexion SSH" -ForegroundColor Red
        Write-Host "   $sshTest" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "   [ERROR] Error de conexion SSH: $_" -ForegroundColor Red
    exit 1
}

# 2. Verificar que el directorio existe
Write-Host ""
Write-Host "2. Verificando directorio de aplicacion..." -ForegroundColor Yellow
$dirCheck = ssh -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "test -d '$APP_DIR' && echo 'EXISTS' || echo 'NOT_EXISTS'" 2>&1
if ($dirCheck -match "EXISTS") {
    Write-Host "   [OK] Directorio $APP_DIR existe" -ForegroundColor Green
} else {
    Write-Host "   [ERROR] Directorio $APP_DIR NO existe" -ForegroundColor Red
    Write-Host "   Crear con: ssh ${SSH_USER}@${SSH_HOST} 'mkdir -p $APP_DIR'" -ForegroundColor Yellow
}

# 3. Verificar script deploy.sh
Write-Host ""
Write-Host "3. Verificando script deploy.sh..." -ForegroundColor Yellow
$scriptCheck = ssh -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "test -f '$APP_DIR/deploy.sh' && echo 'EXISTS' || echo 'NOT_EXISTS'" 2>&1
if ($scriptCheck -match "EXISTS") {
    Write-Host "   [OK] Script deploy.sh existe" -ForegroundColor Green
    
    # Verificar permisos
    $perms = ssh -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "ls -la '$APP_DIR/deploy.sh' | awk '{print `$1}'" 2>&1
    if ($perms -match "x") {
        Write-Host "   [OK] Script tiene permisos de ejecucion" -ForegroundColor Green
    } else {
        Write-Host "   [WARNING] Script NO tiene permisos de ejecucion" -ForegroundColor Yellow
        Write-Host "   Dar permisos con: ssh ${SSH_USER}@${SSH_HOST} 'chmod +x $APP_DIR/deploy.sh'" -ForegroundColor Yellow
    }
    
    # Mostrar primeras lineas del script
    Write-Host ""
    Write-Host "   Primeras lineas del script:" -ForegroundColor Cyan
    ssh -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "head -10 '$APP_DIR/deploy.sh'" 2>&1 | ForEach-Object {
        Write-Host "      $_" -ForegroundColor Gray
    }
} else {
    Write-Host "   [ERROR] Script deploy.sh NO existe" -ForegroundColor Red
    Write-Host ""
    Write-Host "   Crear script desde: scripts/utils/deploy-server.sh.example" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   Pasos para crear:" -ForegroundColor Yellow
    Write-Host "      1. Copiar deploy-server.sh.example a deploy.sh" -ForegroundColor White
    Write-Host "      2. Ajustar variables (APP_DIR, etc.)" -ForegroundColor White
    Write-Host "      3. Subir al servidor: scp deploy.sh ${SSH_USER}@${SSH_HOST}:$APP_DIR/" -ForegroundColor White
    Write-Host "      4. Dar permisos: ssh ${SSH_USER}@${SSH_HOST} 'chmod +x $APP_DIR/deploy.sh'" -ForegroundColor White
}

# 4. Verificar estructura de directorios
Write-Host ""
Write-Host "4. Verificando estructura de directorios..." -ForegroundColor Yellow
$backendDir = ssh -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "test -d '$APP_DIR/backend' && echo 'EXISTS' || echo 'NOT_EXISTS'" 2>&1
$frontendDir = ssh -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "test -d '$APP_DIR/frontend' && echo 'EXISTS' || echo 'NOT_EXISTS'" 2>&1

if ($backendDir -match "EXISTS") {
    Write-Host "   [OK] Directorio backend existe" -ForegroundColor Green
} else {
    Write-Host "   [INFO] Directorio backend NO existe (se creara en el primer deploy)" -ForegroundColor Yellow
}

if ($frontendDir -match "EXISTS") {
    Write-Host "   [OK] Directorio frontend existe" -ForegroundColor Green
} else {
    Write-Host "   [INFO] Directorio frontend NO existe (se creara en el primer deploy)" -ForegroundColor Yellow
}

# 5. Verificar PM2
Write-Host ""
Write-Host "5. Verificando PM2..." -ForegroundColor Yellow
$pm2Check = ssh -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "command -v pm2 > /dev/null && echo 'INSTALLED' || echo 'NOT_INSTALLED'" 2>&1
if ($pm2Check -match "INSTALLED") {
    Write-Host "   [OK] PM2 esta instalado" -ForegroundColor Green
    
    $pm2List = ssh -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "pm2 list 2>/dev/null | grep -q dobacksoft && echo 'RUNNING' || echo 'NOT_RUNNING'" 2>&1
    if ($pm2List -match "RUNNING") {
        Write-Host "   [OK] Backend esta corriendo en PM2" -ForegroundColor Green
    } else {
        Write-Host "   [INFO] Backend NO esta corriendo en PM2" -ForegroundColor Yellow
    }
} else {
    Write-Host "   [WARNING] PM2 NO esta instalado" -ForegroundColor Yellow
    Write-Host "   Instalar con: ssh ${SSH_USER}@${SSH_HOST} 'npm install -g pm2'" -ForegroundColor Yellow
}

# 6. Verificar Nginx
Write-Host ""
Write-Host "6. Verificando Nginx..." -ForegroundColor Yellow
$nginxCheck = ssh -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "systemctl is-active --quiet nginx && echo 'ACTIVE' || echo 'INACTIVE'" 2>&1
if ($nginxCheck -match "ACTIVE") {
    Write-Host "   [OK] Nginx esta activo" -ForegroundColor Green
} else {
    Write-Host "   [WARNING] Nginx NO esta activo" -ForegroundColor Yellow
}

# Resumen
Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  RESUMEN" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

$allGood = $true

if ($sshTest -match "OK") {
    Write-Host "[OK] Conexion SSH: OK" -ForegroundColor Green
} else {
    Write-Host "[ERROR] Conexion SSH: FALLO" -ForegroundColor Red
    $allGood = $false
}

if ($scriptCheck -match "EXISTS") {
    Write-Host "[OK] Script deploy.sh: EXISTE" -ForegroundColor Green
} else {
    Write-Host "[ERROR] Script deploy.sh: NO EXISTE" -ForegroundColor Red
    $allGood = $false
}

if ($allGood) {
    Write-Host ""
    Write-Host "[OK] Servidor listo para deploy automatico" -ForegroundColor Green
    Write-Host ""
    Write-Host "Proximo paso:" -ForegroundColor Cyan
    Write-Host "   Verificar que los secrets esten configurados en GitHub" -ForegroundColor White
    Write-Host "   https://github.com/hermoso92/dobackv2/settings/secrets/actions" -ForegroundColor Yellow
} else {
    Write-Host ""
    Write-Host "[WARNING] Hay problemas que deben resolverse antes del deploy" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Revisa los errores arriba y corrigelos" -ForegroundColor White
}

Write-Host ""
