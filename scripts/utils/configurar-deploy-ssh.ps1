# Script de Configuracion de Deploy SSH
# Ayuda a configurar la clave SSH para GitHub Actions

param(
    [string]$SSH_HOST = "srv844849.hstgr.cloud",
    [string]$SSH_USER = "root",
    [string]$SSH_KEY_PATH = "$env:USERPROFILE\.ssh\id_ed25519"
)

Write-Host "Configuracion de Deploy SSH - DobackSoft" -ForegroundColor Cyan
Write-Host ""

# Verificar que existe la clave SSH
if (-not (Test-Path $SSH_KEY_PATH)) {
    Write-Host "ERROR: No se encontro la clave SSH en: $SSH_KEY_PATH" -ForegroundColor Red
    Write-Host "   Ejecuta primero: ssh-keygen -t ed25519 -C 'tu-email@ejemplo.com'" -ForegroundColor Yellow
    exit 1
}

Write-Host "OK: Clave SSH encontrada: $SSH_KEY_PATH" -ForegroundColor Green
Write-Host ""

# Mostrar clave publica
Write-Host "CLAVE PUBLICA (para copiar al servidor):" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Gray
$publicKey = Get-Content "$SSH_KEY_PATH.pub"
Write-Host $publicKey -ForegroundColor White
Write-Host "========================================" -ForegroundColor Gray
Write-Host ""

# Mostrar clave privada para GitHub Secrets
Write-Host "CLAVE PRIVADA (para GitHub Secret SSH_PRIVATE_KEY):" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Gray
$privateKey = Get-Content $SSH_KEY_PATH
Write-Host $privateKey -ForegroundColor White
Write-Host "========================================" -ForegroundColor Gray
Write-Host ""

# Copiar al portapapeles
Write-Host "Copiar clave privada al portapapeles? (S/N)" -ForegroundColor Yellow
$copiarClip = Read-Host

if ($copiarClip -eq "S" -or $copiarClip -eq "s") {
    Get-Content $SSH_KEY_PATH | Set-Clipboard
    Write-Host "OK: Clave privada copiada al portapapeles" -ForegroundColor Green
    Write-Host "   Ahora ve a GitHub -> Settings -> Secrets -> New repository secret" -ForegroundColor Cyan
    Write-Host "   Nombre: SSH_PRIVATE_KEY" -ForegroundColor Cyan
    Write-Host "   Valor: Pega el contenido (Ctrl+V)" -ForegroundColor Cyan
}

Write-Host ""

# Resumen de Secrets necesarios
Write-Host "SECRETS NECESARIOS EN GITHUB:" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Gray
Write-Host ""
Write-Host "1. SSH_PRIVATE_KEY" -ForegroundColor Yellow
Write-Host "   Valor: [Clave privada completa mostrada arriba]" -ForegroundColor White
Write-Host ""
Write-Host "2. SSH_HOST" -ForegroundColor Yellow
Write-Host "   Valor: $SSH_HOST" -ForegroundColor White
Write-Host ""
Write-Host "3. SSH_USER" -ForegroundColor Yellow
Write-Host "   Valor: $SSH_USER" -ForegroundColor White
Write-Host ""
Write-Host "4. SSH_PORT" -ForegroundColor Yellow
Write-Host "   Valor: 22" -ForegroundColor White
Write-Host ""
Write-Host "5. APP_DIR" -ForegroundColor Yellow
Write-Host "   Valor: /root/dobacksoft" -ForegroundColor White
Write-Host ""
Write-Host "6. PRODUCTION_API_URL" -ForegroundColor Yellow
Write-Host "   Valor: https://$SSH_HOST:9998" -ForegroundColor White
Write-Host "   (O tu dominio personalizado)" -ForegroundColor Gray
Write-Host ""
Write-Host "7. BACKEND_URL" -ForegroundColor Yellow
Write-Host "   Valor: https://$SSH_HOST:9998" -ForegroundColor White
Write-Host "   (O tu dominio personalizado)" -ForegroundColor Gray
Write-Host ""
Write-Host "8. FRONTEND_URL" -ForegroundColor Yellow
Write-Host "   Valor: https://$SSH_HOST" -ForegroundColor White
Write-Host "   (O tu dominio personalizado)" -ForegroundColor Gray
Write-Host ""
Write-Host "========================================" -ForegroundColor Gray
Write-Host ""

# Probar conexion SSH
Write-Host "Probar conexion SSH? (S/N)" -ForegroundColor Yellow
$probar = Read-Host

if ($probar -eq "S" -or $probar -eq "s") {
    Write-Host "Probando conexion SSH..." -ForegroundColor Yellow
    Write-Host "   Conectando a $SSH_USER@$SSH_HOST..." -ForegroundColor Gray
    
    $testResult = ssh -o ConnectTimeout=5 -o BatchMode=yes "$SSH_USER@$SSH_HOST" "echo Conexion exitosa" 2>&1
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "OK: Conexion SSH exitosa (sin contrasena)" -ForegroundColor Green
    } else {
        Write-Host "ADVERTENCIA: Conexion requiere contrasena o hay un problema" -ForegroundColor Yellow
        Write-Host "   Asegurate de haber copiado la clave publica al servidor" -ForegroundColor Gray
    }
}

Write-Host ""
Write-Host "Configuracion completada" -ForegroundColor Green
Write-Host ""
Write-Host "Siguiente paso:" -ForegroundColor Cyan
Write-Host "   1. Configura los secrets en GitHub (lista arriba)" -ForegroundColor White
Write-Host "   2. Copia la clave publica al servidor (comando abajo)" -ForegroundColor White
Write-Host "   3. Clona el repositorio en el servidor" -ForegroundColor White
Write-Host "   4. Configura el script deploy.sh en el servidor" -ForegroundColor White
Write-Host "   5. Haz un push a main para activar el deploy automatico" -ForegroundColor White
Write-Host ""
Write-Host "COMANDO PARA COPIAR CLAVE PUBLICA AL SERVIDOR:" -ForegroundColor Yellow
Write-Host "type `"$SSH_KEY_PATH.pub`" | ssh $SSH_USER@$SSH_HOST `"mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && chmod 700 ~/.ssh`"" -ForegroundColor White
