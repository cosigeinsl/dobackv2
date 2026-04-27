# Genera SQL con los datos para exportar de local a producción
# Uso: .\export-data.sql.ps1
# Requiere: variables de entorno o editar $LOCAL_DB y $OUTPUT_FILE abajo

$LOCAL_HOST = if ($env:PGHOST) { $env:PGHOST } else { "localhost" }
$LOCAL_PORT = if ($env:PGPORT) { $env:PGPORT } else { "5432" }
$LOCAL_USER = if ($env:PGUSER) { $env:PGUSER } else { "postgres" }
$LOCAL_DB   = if ($env:PGDATABASE) { $env:PGDATABASE } else { "dobacksoft" }
$OUTPUT_FILE = "export_to_production_$(Get-Date -Format 'yyyyMMdd_HHmmss').sql"

# Tablas en orden (pg_dump respeta FKs automáticamente)
$TABLES = @(
    '"Organization"',
    '"User"',
    '"Park"',
    '"Zone"',
    '"Vehicle"',
    '"TrainingUser"',
    '"TrainingRfidCard"',
    '"TrainingRoute"',
    '"TrainingKiosk"',
    '"TrainingExamConfig"',
    '"case_studies"',
    '"conductores"',
    '"conductor_badges"',
    '"conductor_exercises"',
    '"conductor_progress"'
)

$tableArgs = ($TABLES | ForEach-Object { "-t", $_ }) -join " "

Write-Host "Exportando desde $LOCAL_HOST`:$LOCAL_PORT/$LOCAL_DB..." -ForegroundColor Cyan
Write-Host "Archivo de salida: $OUTPUT_FILE" -ForegroundColor Cyan

$env:PGPASSWORD = $env:DATABASE_URL -replace '.*://[^:]*:([^@]*)@.*', '$1'
if (-not $env:PGPASSWORD) {
    Write-Host "Configura PGPASSWORD o extrae el password de DATABASE_URL" -ForegroundColor Yellow
}

pg_dump -h $LOCAL_HOST -p $LOCAL_PORT -U $LOCAL_USER -d $LOCAL_DB `
    --data-only --inserts `
    -t '"Organization"' -t '"User"' -t '"Park"' -t '"Zone"' -t '"Vehicle"' `
    -t '"TrainingUser"' -t '"TrainingRfidCard"' -t '"TrainingRoute"' `
    -t '"TrainingKiosk"' -t '"TrainingExamConfig"' `
    -t '"case_studies"' -t '"conductores"' -t '"conductor_badges"' `
    -t '"conductor_exercises"' -t '"conductor_progress"' `
    > $OUTPUT_FILE 2>&1

if ($LASTEXITCODE -eq 0) {
    Write-Host "OK: $OUTPUT_FILE generado" -ForegroundColor Green
    Write-Host "Para importar en producción: psql -h PROD_HOST -U postgres -d dobacksoft -f $OUTPUT_FILE" -ForegroundColor Yellow
} else {
    Write-Host "Error en pg_dump. Revisa conexión y credenciales." -ForegroundColor Red
}
