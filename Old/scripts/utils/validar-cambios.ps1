# ✅ Script de Validación de Cambios - Sistema DobackSoft
# Validación rápida de las modificaciones implementadas

Write-Host "═══════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  VALIDACIÓN DE CAMBIOS - AUDITORÍA COMPLETA 2026-01-13" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

$todoCount = 0
$completedCount = 0

# ✅ FASE 1: Verificar Corrección turn_direction
Write-Host "🔍 FASE 1: Verificando corrección turn_direction..." -ForegroundColor Yellow

$eventDetailsFile = "frontend\src\components\EventDetailsModal.tsx"
if (Test-Path $eventDetailsFile) {
    $content = Get-Content $eventDetailsFile -Raw
    
    # Verificar tipo correcto en interfaz
    if ($content -match "turn_direction\?: 'derecha' \| 'izquierda' \| 'frontal' \| 'recto'") {
        Write-Host "   ✅ Tipo turn_direction correcto en interfaz (string)" -ForegroundColor Green
        $completedCount++
    } else {
        Write-Host "   ❌ Tipo turn_direction incorrecto en interfaz" -ForegroundColor Red
    }
    
    # Verificar lógica de comparación con strings
    if ($content -match "event\.turn_direction === 'izquierda'") {
        Write-Host "   ✅ Lógica de comparación usa strings" -ForegroundColor Green
        $completedCount++
    } else {
        Write-Host "   ❌ Lógica de comparación incorrecta" -ForegroundColor Red
    }
    
    $todoCount += 2
} else {
    Write-Host "   ⚠️  Archivo no encontrado: $eventDetailsFile" -ForegroundColor Red
}

Write-Host ""

# ✅ FASE 2: Verificar Campos Nuevos
Write-Host "🔍 FASE 2: Verificando campos nuevos vertical_accel y angular_velocity..." -ForegroundColor Yellow

if (Test-Path $eventDetailsFile) {
    $content = Get-Content $eventDetailsFile -Raw
    
    # Verificar vertical_accel
    if ($content -match "vertical_accel\?: number") {
        Write-Host "   ✅ Campo vertical_accel definido en interfaz" -ForegroundColor Green
        $completedCount++
    } else {
        Write-Host "   ❌ Campo vertical_accel no definido" -ForegroundColor Red
    }
    
    if ($content -match "Acel\. Vertical: \{event\.vertical_accel\.toFixed\(2\)\}") {
        Write-Host "   ✅ Campo vertical_accel visualizado en modal" -ForegroundColor Green
        $completedCount++
    } else {
        Write-Host "   ❌ Campo vertical_accel no visualizado" -ForegroundColor Red
    }
    
    # Verificar angular_velocity
    if ($content -match "angular_velocity\?: number") {
        Write-Host "   ✅ Campo angular_velocity definido en interfaz" -ForegroundColor Green
        $completedCount++
    } else {
        Write-Host "   ❌ Campo angular_velocity no definido" -ForegroundColor Red
    }
    
    if ($content -match "Vel\. Angular: \{event\.angular_velocity\.toFixed\(1\)\}") {
        Write-Host "   ✅ Campo angular_velocity visualizado en modal" -ForegroundColor Green
        $completedCount++
    } else {
        Write-Host "   ❌ Campo angular_velocity no visualizado" -ForegroundColor Red
    }
    
    $todoCount += 4
}

Write-Host ""

# ✅ FASE 3: Verificar Deprecation de Rutas
Write-Host "🔍 FASE 3: Verificando deprecation de rutas de upload..." -ForegroundColor Yellow

$uploadFile = "backend\src\routes\upload.ts"
if (Test-Path $uploadFile) {
    $content = Get-Content $uploadFile -Raw
    
    if ($content -match "RUTA DEPRECATED USADA") {
        Write-Host "   ✅ Warning de deprecation añadido" -ForegroundColor Green
        $completedCount++
    } else {
        Write-Host "   ❌ Warning de deprecation no encontrado" -ForegroundColor Red
    }
    
    $todoCount++
} else {
    Write-Host "   ⚠️  Archivo no encontrado: $uploadFile" -ForegroundColor Red
}

Write-Host ""

# ✅ FASE 4: Verificar Documentación
Write-Host "🔍 FASE 4: Verificando documentación creada..." -ForegroundColor Yellow

$docs = @(
    "docs\API_UPLOAD.md",
    "docs\FLUJO_COMPLETO_SISTEMA.md",
    "docs\CAMPOS_NUEVOS_GUIA.md",
    "docs\TESTING_MANUAL.md"
)

foreach ($doc in $docs) {
    if (Test-Path $doc) {
        Write-Host "   ✅ Documento creado: $doc" -ForegroundColor Green
        $completedCount++
    } else {
        Write-Host "   ❌ Documento faltante: $doc" -ForegroundColor Red
    }
    $todoCount++
}

Write-Host ""

# ✅ FASE 5: Verificar Tests
Write-Host "🔍 FASE 5: Verificando tests de integración creados..." -ForegroundColor Yellow

$tests = @(
    "backend\src\test\integration\upload-to-events.test.ts",
    "frontend\src\test\integration\stability-visualization.test.tsx"
)

foreach ($test in $tests) {
    if (Test-Path $test) {
        Write-Host "   ✅ Test creado: $test" -ForegroundColor Green
        $completedCount++
    } else {
        Write-Host "   ❌ Test faltante: $test" -ForegroundColor Red
    }
    $todoCount++
}

Write-Host ""

# ✅ Resumen Final
Write-Host "═══════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  RESUMEN DE VALIDACIÓN" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "   Total de verificaciones: $todoCount" -ForegroundColor White
Write-Host "   Completadas: $completedCount" -ForegroundColor Green
Write-Host "   Faltantes: $($todoCount - $completedCount)" -ForegroundColor $(if ($todoCount -eq $completedCount) { "Green" } else { "Red" })
Write-Host ""

$percentage = [math]::Round(($completedCount / $todoCount) * 100, 2)
if ($percentage -eq 100) {
    Write-Host "   Progreso: $percentage%" -ForegroundColor Green
} else {
    Write-Host "   Progreso: $percentage%" -ForegroundColor Yellow
}

if ($percentage -eq 100) {
    Write-Host ""
    Write-Host "   ✅ ¡TODAS LAS MODIFICACIONES VERIFICADAS EXITOSAMENTE!" -ForegroundColor Green
    Write-Host ""
    Write-Host "   📋 SIGUIENTE PASO:" -ForegroundColor Cyan
    Write-Host "   1. Iniciar el sistema: .\iniciar.ps1" -ForegroundColor White
    Write-Host "   2. Seguir guía de testing manual: docs\TESTING_MANUAL.md" -ForegroundColor White
    Write-Host ""
} else {
    Write-Host ""
    Write-Host "   ⚠️  Hay elementos pendientes. Revisar detalles arriba." -ForegroundColor Yellow
    Write-Host ""
}

Write-Host "═══════════════════════════════════════════════════════" -ForegroundColor Cyan
