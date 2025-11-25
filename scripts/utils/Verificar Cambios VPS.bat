@echo off
REM Script para verificar cambios en el VPS - Doble click para ejecutar
cd /d "%~dp0\..\.."
powershell -ExecutionPolicy Bypass -File "%~dp0verificar-cambios-vps.ps1"

