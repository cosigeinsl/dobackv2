@echo off
REM Ver logs del backend en el VPS en vivo (Ctrl+C para salir)
ssh root@srv844849.hstgr.cloud "cd /root/dobacksoft && docker compose logs -f backend"
pause
