# Script para configurar SMTP en DobackSoft
# Ejecutar como administrador si es necesario

Write-Host "📧 CONFIGURACIÓN SMTP - DOBACKSOFT" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Verificar si el archivo config.env existe
$configPath = "config.env"
if (-not (Test-Path $configPath)) {
    Write-Host "❌ Error: No se encontró el archivo config.env" -ForegroundColor Red
    Write-Host "   Asegúrate de estar en el directorio backend/ de DobackSoft" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ Archivo config.env encontrado" -ForegroundColor Green
Write-Host ""

# Mostrar instrucciones
Write-Host "🔧 INSTRUCCIONES PARA CONFIGURAR GMAIL SMTP:" -ForegroundColor Yellow
Write-Host "1. Ve a: https://myaccount.google.com/security" -ForegroundColor White
Write-Host "2. Activa 'Verificación en 2 pasos'" -ForegroundColor White
Write-Host "3. Ve a: https://myaccount.google.com/apppasswords" -ForegroundColor White
Write-Host "4. Genera una 'App Password' para 'DobackSoft Reportes'" -ForegroundColor White
Write-Host ""

# Solicitar configuración SMTP
Write-Host "📝 CONFIGURACIÓN SMTP:" -ForegroundColor Cyan

$smtpHost = Read-Host "SMTP Host (presiona Enter para usar smtp.gmail.com)"
if ([string]::IsNullOrWhiteSpace($smtpHost)) {
    $smtpHost = "smtp.gmail.com"
}

$smtpPort = Read-Host "SMTP Port (presiona Enter para usar 587)"
if ([string]::IsNullOrWhiteSpace($smtpPort)) {
    $smtpPort = "587"
}

$smtpUser = Read-Host "Email (tu-email@gmail.com)"
$smtpPass = Read-Host "App Password (16 caracteres generados por Gmail)" -MaskInput
$smtpFrom = Read-Host "Email remitente (presiona Enter para usar el mismo email)"

if ([string]::IsNullOrWhiteSpace($smtpFrom)) {
    $smtpFrom = $smtpUser
}

# Leer el archivo config.env actual
$configContent = Get-Content $configPath -Raw

# Actualizar las variables SMTP
$configContent = $configContent -replace '(?m)^SMTP_HOST=.*$', "SMTP_HOST=`"$smtpHost`""
$configContent = $configContent -replace '(?m)^SMTP_PORT=.*$', "SMTP_PORT=$smtpPort"
$configContent = $configContent -replace '(?m)^SMTP_USER=.*$', "SMTP_USER=`"$smtpUser`""
$configContent = $configContent -replace '(?m)^SMTP_PASS=.*$', "SMTP_PASS=`"$smtpPass`""
$configContent = $configContent -replace '(?m)^SMTP_FROM=.*$', "SMTP_FROM=`"$smtpFrom`""

# Guardar el archivo actualizado
$configContent | Set-Content $configPath -Encoding UTF8

Write-Host ""
Write-Host "✅ Configuración SMTP guardada en config.env" -ForegroundColor Green
Write-Host ""

# Probar la configuración
Write-Host "🧪 Probando configuración SMTP..." -ForegroundColor Cyan
try {
    & npm run test:smtp
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "🎉 ¡CONFIGURACIÓN COMPLETADA EXITOSAMENTE!" -ForegroundColor Green
        Write-Host "   El sistema de reportes automatizados está listo para funcionar" -ForegroundColor White
        Write-Host ""
        Write-Host "📋 PRÓXIMOS PASOS:" -ForegroundColor Cyan
        Write-Host "1. Reinicia el servidor backend" -ForegroundColor White
        Write-Host "2. Ve a /admin → 'Reportes Automatizados'" -ForegroundColor White
        Write-Host "3. Configura destinatarios y habilita reportes" -ForegroundColor White
        Write-Host "4. Los reportes se enviarán automáticamente según la frecuencia" -ForegroundColor White
    } else {
        Write-Host ""
        Write-Host "❌ Error en la configuración SMTP" -ForegroundColor Red
        Write-Host "   Revisa las credenciales e intenta nuevamente" -ForegroundColor Yellow
        Write-Host "   Consulta CONFIGURACION_SMTP.md para más detalles" -ForegroundColor Yellow
    }
} catch {
    Write-Host ""
    Write-Host "❌ Error ejecutando la prueba SMTP" -ForegroundColor Red
    Write-Host "   Error: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "   Asegúrate de que Node.js y npm estén instalados" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "📖 Para más información consulta: CONFIGURACION_SMTP.md" -ForegroundColor Blue
Write-Host ""
Read-Host "Presiona Enter para continuar"