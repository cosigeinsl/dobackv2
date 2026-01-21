# 🔄 Script para Regenerar Prisma Client
# Soluciona el error de columna 'existe' que no existe

Write-Host "🔄 Regenerando Prisma Client..." -ForegroundColor Cyan
Write-Host ""

$projectRoot = $PSScriptRoot + "\.."
Set-Location $projectRoot

# 1. Detener procesos de Node.js que puedan estar usando Prisma Client
Write-Host "[1/4] Deteniendo procesos de Node.js..." -ForegroundColor Yellow
$nodeProcesses = Get-Process -Name "node" -ErrorAction SilentlyContinue
if ($nodeProcesses) {
    Write-Host "   Encontrados $($nodeProcesses.Count) procesos de Node.js" -ForegroundColor Gray
    foreach ($proc in $nodeProcesses) {
        try {
            Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
            Write-Host "   [OK] Proceso $($proc.Id) detenido" -ForegroundColor Green
        } catch {
            Write-Host "   [WARNING] No se pudo detener proceso $($proc.Id)" -ForegroundColor Yellow
        }
    }
    Start-Sleep -Seconds 2
} else {
    Write-Host "   [INFO] No hay procesos de Node.js ejecutándose" -ForegroundColor Gray
}
Write-Host ""

# 2. Limpiar caché de Prisma
Write-Host "[2/4] Limpiando caché de Prisma..." -ForegroundColor Yellow
$prismaCachePaths = @(
    (Join-Path $projectRoot "node_modules\.prisma"),
    (Join-Path $projectRoot "backend\node_modules\.prisma"),
    (Join-Path $projectRoot "node_modules\@prisma\client"),
    (Join-Path $projectRoot "backend\node_modules\@prisma\client")
)

foreach ($cachePath in $prismaCachePaths) {
    if (Test-Path $cachePath) {
        try {
            Remove-Item -Path $cachePath -Recurse -Force -ErrorAction SilentlyContinue
            Write-Host "   [OK] Caché limpiado: $cachePath" -ForegroundColor Green
        } catch {
            Write-Host "   [WARNING] No se pudo limpiar: $cachePath" -ForegroundColor Yellow
        }
    }
}
Write-Host ""

# 3. Regenerar Prisma Client
Write-Host "[3/4] Regenerando Prisma Client..." -ForegroundColor Yellow
try {
    $prismaOutput = npx prisma generate --schema=prisma/schema.prisma 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Prisma Client regenerado exitosamente" -ForegroundColor Green
    } else {
        Write-Host "   [ERROR] Error al regenerar Prisma Client" -ForegroundColor Red
        Write-Host "   Salida: $prismaOutput" -ForegroundColor Gray
        exit 1
    }
} catch {
    Write-Host "   [ERROR] Excepción al regenerar Prisma Client: $_" -ForegroundColor Red
    exit 1
}
Write-Host ""

# 4. Verificar generación
Write-Host "[4/4] Verificando generación..." -ForegroundColor Yellow
$prismaClientPath = Join-Path $projectRoot "node_modules\@prisma\client"
if (Test-Path $prismaClientPath) {
    Write-Host "   [OK] Prisma Client generado correctamente" -ForegroundColor Green
} else {
    Write-Host "   [WARNING] Prisma Client no encontrado en ubicación esperada" -ForegroundColor Yellow
}
Write-Host ""

Write-Host "✅ Proceso completado" -ForegroundColor Green
Write-Host ""
Write-Host "📝 PRÓXIMOS PASOS:" -ForegroundColor Cyan
Write-Host "1. Reiniciar el backend con: cd backend; npm run dev" -ForegroundColor White
Write-Host "2. O usar: .\iniciar.ps1" -ForegroundColor White
Write-Host ""
