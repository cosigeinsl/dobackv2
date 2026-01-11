# ================================================
# APLICAR ÍNDICES PARA OPTIMIZACIÓN DE TIMELINE
# ================================================
#
# Este script aplica los índices necesarios para
# mejorar el performance del timeline de 23-39s a <5s
#
# IMPACTO ESPERADO: 70% reducción de tiempo
# ================================================

param(
    [string]$DbUrl = $env:DATABASE_URL
)

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  OPTIMIZACIÓN TIMELINE - Aplicar Índices" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# Verificar que DATABASE_URL esté configurado
if (-not $DbUrl) {
    Write-Host "❌ ERROR: DATABASE_URL no está configurado" -ForegroundColor Red
    Write-Host ""
    Write-Host "Configure DATABASE_URL en .env o páselo como parámetro:" -ForegroundColor Yellow
    Write-Host "  .\scripts\setup\apply-timeline-indexes.ps1 -DbUrl 'postgresql://...'" -ForegroundColor Yellow
    Write-Host ""
    exit 1
}

Write-Host "✅ DATABASE_URL configurado" -ForegroundColor Green
Write-Host ""

# Ruta al archivo SQL
$sqlFile = "database\migrations\add_timeline_indexes.sql"

if (-not (Test-Path $sqlFile)) {
    Write-Host "❌ ERROR: No se encuentra $sqlFile" -ForegroundColor Red
    exit 1
}

Write-Host "📄 Ejecutando: $sqlFile" -ForegroundColor Cyan
Write-Host ""

# Ejecutar el SQL usando psql
try {
    # Extraer componentes de la URL de PostgreSQL
    if ($DbUrl -match "postgresql://([^:]+):([^@]+)@([^:]+):(\d+)/(.+)") {
        $user = $matches[1]
        $password = $matches[2]
        $host = $matches[3]
        $port = $matches[4]
        $database = $matches[5]
        
        Write-Host "🔗 Conectando a: $host:$port/$database" -ForegroundColor Cyan
        Write-Host ""
        
        # Establecer PGPASSWORD como variable de entorno temporal
        $env:PGPASSWORD = $password
        
        # Ejecutar psql
        psql -h $host -p $port -U $user -d $database -f $sqlFile
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host ""
            Write-Host "✅ Índices aplicados correctamente" -ForegroundColor Green
            Write-Host ""
            Write-Host "================================================" -ForegroundColor Cyan
            Write-Host "  VERIFICACIÓN" -ForegroundColor Cyan
            Write-Host "================================================" -ForegroundColor Cyan
            Write-Host ""
            Write-Host "Para verificar que los índices están creados:" -ForegroundColor Yellow
            Write-Host ""
            Write-Host "SELECT indexname FROM pg_indexes" -ForegroundColor Gray
            Write-Host "WHERE tablename IN ('StabilityMeasurement', 'GPSMeasurement')" -ForegroundColor Gray
            Write-Host "ORDER BY indexname;" -ForegroundColor Gray
            Write-Host ""
        } else {
            Write-Host ""
            Write-Host "❌ ERROR al aplicar índices" -ForegroundColor Red
            Write-Host ""
            exit 1
        }
        
        # Limpiar PGPASSWORD
        Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
        
    } else {
        Write-Host "❌ ERROR: Formato de DATABASE_URL inválido" -ForegroundColor Red
        Write-Host "Formato esperado: postgresql://user:password@host:port/database" -ForegroundColor Yellow
        exit 1
    }
    
} catch {
    Write-Host ""
    Write-Host "❌ ERROR: $_" -ForegroundColor Red
    Write-Host ""
    Write-Host "Asegúrese de que psql está instalado y disponible en PATH" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Para instalar psql:" -ForegroundColor Yellow
    Write-Host "  1. Descargar PostgreSQL: https://www.postgresql.org/download/windows/" -ForegroundColor Gray
    Write-Host "  2. Durante instalación, seleccionar 'Command Line Tools'" -ForegroundColor Gray
    Write-Host "  3. Añadir a PATH: C:\Program Files\PostgreSQL\{version}\bin" -ForegroundColor Gray
    Write-Host ""
    exit 1
}

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  SIGUIENTE PASO" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Reinicia el backend para aplicar los cambios:" -ForegroundColor Yellow
Write-Host "  Ctrl+C en la terminal del backend" -ForegroundColor Gray
Write-Host "  .\iniciar.ps1" -ForegroundColor Gray
Write-Host ""
Write-Host "Timeline esperado: 23-39s → <5s (primera vez)" -ForegroundColor Green
Write-Host "                   <5s → <500ms (con cache, 30min)" -ForegroundColor Green
Write-Host ""
