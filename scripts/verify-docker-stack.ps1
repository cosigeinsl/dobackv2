# Verificación del stack Docker (DobackSoft)
# Comprueba: .env, contenedores en ejecución, health del backend y respuesta del frontend.
# Uso: desde la raíz del proyecto: .\scripts\verify-docker-stack.ps1

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Get-Item $scriptDir).Parent.FullName

$failures = [System.Collections.ArrayList]::new()
$isFullStack = $false
$composeFile = $null

# --- 1. Comprobar .env ---
$envPath = Join-Path $projectRoot ".env"
if (-not (Test-Path $envPath)) {
    [void]$failures.Add(".env no encontrado en la raíz del proyecto")
} else {
    $envContent = Get-Content $envPath -Raw -ErrorAction SilentlyContinue
    if ($envContent -and $envContent -notmatch 'DATABASE_URL\s*=') {
        [void]$failures.Add(".env existe pero no contiene DATABASE_URL (revisar .env.docker.example)")
    }
}

# --- 2. Comprobar Docker ---
try {
    $null = docker info 2>&1
} catch {
    [void]$failures.Add("Docker no está en ejecución o no está en el PATH")
}

Push-Location $projectRoot
try {
    # --- 3. Detectar modo (dev vs prod) y contenedores esperados ---
    foreach ($f in @("docker-compose.yml", "docker-compose.dev.yml")) {
        $path = Join-Path $projectRoot $f
        if (-not (Test-Path $path)) { continue }
        $q = docker compose -f $f ps -q 2>$null
        if ($q) {
            $composeFile = $f
            $isFullStack = ($f -eq "docker-compose.yml")
            break
        }
    }

    if (-not $composeFile) {
        [void]$failures.Add("No hay contenedores Docker en ejecución. Levantar con: docker compose -f docker-compose.dev.yml up -d  o  docker compose up -d")
    } else {
        # Contenedores que deben estar up
        $expectedServices = if ($isFullStack) { @("db", "redis", "backend", "frontend") } else { @("db", "redis") }
        foreach ($svc in $expectedServices) {
            $cid = docker compose -f $composeFile ps -q $svc 2>$null
            if (-not $cid) {
                [void]$failures.Add("Servicio '$svc' no está en ejecución (compose: $composeFile)")
            }
        }

        # --- 4. Health del backend (mismo puerto que en local: 9998) ---
        if ($isFullStack) {
            try {
                $r = Invoke-WebRequest -Uri "http://localhost:9998/api/health" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
                if ($r.StatusCode -ne 200) {
                    [void]$failures.Add("/api/health devolvió código $($r.StatusCode)")
                }
            } catch {
                [void]$failures.Add("Backend no responde en http://localhost:9998/api/health (error: $($_.Exception.Message))")
            }

            # --- 5. Frontend responde (mismo puerto que en local: 5174) ---
            try {
                $r = Invoke-WebRequest -Uri "http://localhost:5174/" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
                if ($r.StatusCode -ne 200) {
                    [void]$failures.Add("Frontend devolvió código $($r.StatusCode) en GET /")
                }
            } catch {
                [void]$failures.Add("Frontend no responde en http://localhost:5174/ (error: $($_.Exception.Message))")
            }
        } else {
            # Modo dev: opcional comprobar backend local en 9998
            try {
                $r = Invoke-WebRequest -Uri "http://localhost:9998/api/health" -UseBasicParsing -TimeoutSec 3 -ErrorAction SilentlyContinue
                if ($r.StatusCode -ne 200) {
                    [void]$failures.Add("Backend local devolvió código $($r.StatusCode) en :9998 (¿iniciar.ps1 en ejecución?)")
                }
            } catch {
                # En dev el backend puede no estar levantado; no lo consideramos fallo crítico
                # Opcional: añadir advertencia
            }
        }
    }
} finally {
    Pop-Location
}

# --- Resultado ---
$sep = "========================================"
Write-Host ""
Write-Host $sep -ForegroundColor Cyan
Write-Host "  VERIFICACION STACK DOCKER DOBACKSOFT" -ForegroundColor Cyan
Write-Host $sep -ForegroundColor Cyan
Write-Host "  Proyecto: $projectRoot" -ForegroundColor Gray
if ($composeFile) {
    $modo = if ($isFullStack) { "Prod (stack completo)" } else { "Dev (db + redis)" }
    Write-Host "  Modo: $modo | Compose: $composeFile" -ForegroundColor Gray
}
Write-Host ""

if ($failures.Count -eq 0) {
    Write-Host "  Todo correcto." -ForegroundColor Green
    Write-Host $sep -ForegroundColor Cyan
    Write-Host ""
    exit 0
}

Write-Host "  Comprobaciones fallidas:" -ForegroundColor Red
foreach ($f in $failures) {
    Write-Host "    - $f" -ForegroundColor Red
}
Write-Host $sep -ForegroundColor Cyan
Write-Host ""
exit 1
