# Script PowerShell para iniciar VNC desde Windows

$SERVER_IP = "31.97.54.148"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  INICIAR VNC DESDE WINDOWS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "1. Deteniendo sesiones VNC existentes..." -ForegroundColor Yellow
$output1 = ssh root@${SERVER_IP} "su - doback -c 'vncserver -kill :2 2>/dev/null || true'"
Write-Host $output1
Write-Host "   Sesiones detenidas" -ForegroundColor Green
Write-Host ""

Start-Sleep -Seconds 2

Write-Host "2. Iniciando VNC..." -ForegroundColor Yellow
$output2 = ssh root@${SERVER_IP} "su - doback -c 'vncserver :2 -geometry 1366x768 -depth 24 -localhost 2>&1'"
Write-Host $output2
Write-Host ""

Start-Sleep -Seconds 3

Write-Host "3. Verificando si VNC esta corriendo..." -ForegroundColor Yellow
$output3 = ssh root@${SERVER_IP} "ps aux | grep -E '[X]tigervnc.*:2' | grep doback"
if ($output3) {
    Write-Host "   VNC esta corriendo:" -ForegroundColor Green
    Write-Host $output3
} else {
    Write-Host "   ERROR: VNC NO esta corriendo" -ForegroundColor Red
}
Write-Host ""

Write-Host "4. Verificando puerto 5902..." -ForegroundColor Yellow
$output4 = ssh root@${SERVER_IP} "ss -tlnp 2>/dev/null | grep 5902 || netstat -tlnp 2>/dev/null | grep 5902"
if ($output4) {
    Write-Host "   Puerto 5902 esta escuchando:" -ForegroundColor Green
    Write-Host $output4
} else {
    Write-Host "   ERROR: Puerto 5902 NO esta escuchando" -ForegroundColor Red
}
Write-Host ""

Write-Host "5. Verificando logs de VNC..." -ForegroundColor Yellow
$output5 = ssh root@${SERVER_IP} "tail -30 /home/doback/.vnc/*:2.log 2>/dev/null | tail -20"
if ($output5) {
    Write-Host "   Ultimas lineas del log:" -ForegroundColor Cyan
    Write-Host $output5
} else {
    Write-Host "   No se encontraron logs" -ForegroundColor Yellow
}
Write-Host ""

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  RESUMEN" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

if ($output3) {
    Write-Host "VNC esta corriendo correctamente" -ForegroundColor Green
    Write-Host ""
    Write-Host "Para conectarte:" -ForegroundColor Yellow
    Write-Host "1. Ejecuta: .\conectar-vnc-tunel.ps1" -ForegroundColor White
    Write-Host "2. Abre tu cliente VNC y conectate a: localhost:59000" -ForegroundColor White
    Write-Host "3. Contrasena VNC: cosigein2025?" -ForegroundColor White
} else {
    Write-Host "VNC NO esta corriendo. Revisa los logs arriba." -ForegroundColor Red
    Write-Host ""
    Write-Host "Posibles soluciones:" -ForegroundColor Yellow
    Write-Host "1. Verifica que XFCE este instalado: ssh root@${SERVER_IP} 'dpkg -l | grep xfce4'" -ForegroundColor White
    Write-Host "2. Verifica permisos: ssh root@${SERVER_IP} 'ls -la /home/doback/.vnc/'" -ForegroundColor White
    Write-Host "3. Revisa logs completos: ssh root@${SERVER_IP} 'cat /home/doback/.vnc/*:2.log'" -ForegroundColor White
}
Write-Host ""

