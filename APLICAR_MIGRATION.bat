@echo off
echo ==========================================
echo   APLICAR MIGRATION 006: Case Studies
echo ==========================================
echo.

set MIGRATION_FILE=database\migrations\006_create_case_studies.sql

if not exist "%MIGRATION_FILE%" (
    echo ERROR: No se encontro el archivo de migracion
    echo Ruta esperada: %MIGRATION_FILE%
    pause
    exit /b 1
)

echo Archivo de migracion: %MIGRATION_FILE%
echo.
echo NOTA: Se te pedira la password de PostgreSQL
echo.
pause

echo.
echo Aplicando migracion...
echo.

psql -U postgres -d dobacksoft -f %MIGRATION_FILE%

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ==========================================
    echo   MIGRACION APLICADA CORRECTAMENTE
    echo ==========================================
    echo.
    echo Tabla creada: case_studies
    echo Indices creados: 8
    echo Triggers creados: 1
    echo.
    echo Verificar con:
    echo   psql -U postgres -d dobacksoft -c "\dt case_studies"
    echo.
) else (
    echo.
    echo ==========================================
    echo   ERROR AL APLICAR LA MIGRACION
    echo ==========================================
    echo.
    echo Posibles soluciones:
    echo   1. Verifica que PostgreSQL este corriendo
    echo   2. Verifica usuario y password
    echo   3. Verifica que la BD 'dobacksoft' existe
    echo.
)

pause
