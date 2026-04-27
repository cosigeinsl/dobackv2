# ✅ Script para crear tabla de cache de geocoding
# Ejecuta: .\scripts\setup\apply-geocode-cache.ps1

Write-Host "🗺️ Creando tabla de cache de geocoding..." -ForegroundColor Cyan

# Leer credenciales de .env
$envFile = Get-Content ".env" | Where-Object { $_ -match "^DATABASE_URL=" }
if ($envFile) {
    $dbUrl = $envFile -replace "^DATABASE_URL=", "" -replace '"', ''
    
    # Parsear URL de PostgreSQL
    if ($dbUrl -match "postgresql://([^:]+):([^@]+)@([^:]+):(\d+)/(.+)") {
        $user = $matches[1]
        $pass = $matches[2]
        $host = $matches[3]
        $port = $matches[4]
        $db = $matches[5]
        
        Write-Host "📦 Base de datos: ${db}@${host}:${port}" -ForegroundColor Yellow
        
        # Configurar PGPASSWORD para autenticación
        $env:PGPASSWORD = $pass
        
        # Ejecutar migración
        Write-Host "⚙️ Aplicando migración..." -ForegroundColor Cyan
        
        psql -h $host -p $port -U $user -d $db -f "database/migrations/create_geocode_cache.sql"
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✅ Tabla GeocodeCache creada exitosamente" -ForegroundColor Green
            
            # Verificar tabla
            Write-Host "`n📊 Verificando tabla..." -ForegroundColor Cyan
            $query = "SELECT COUNT(*) as total FROM ""GeocodeCache"";"
            psql -h $host -p $port -U $user -d $db -c $query
            
            Write-Host "`n✅ Cache de geocoding listo para usar" -ForegroundColor Green
            Write-Host "ℹ️ La primera vez que se geocodifique una ubicación, se llamará a Nominatim" -ForegroundColor Yellow
            Write-Host "ℹ️ Las siguientes veces, se usará el cache (instantáneo)" -ForegroundColor Yellow
        } else {
            Write-Host "❌ Error aplicando migración" -ForegroundColor Red
            exit 1
        }
        
        # Limpiar variable de entorno
        Remove-Item Env:PGPASSWORD
        
    } else {
        Write-Host "❌ No se pudo parsear DATABASE_URL" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "❌ No se encontró DATABASE_URL en .env" -ForegroundColor Red
    exit 1
}
