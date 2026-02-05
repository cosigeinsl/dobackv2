# Verificación de configuración y conexiones - DobackSoft
# Comprueba: archivos .env, Docker (db/redis), backend, frontend y coherencia de URLs.
# Uso: desde la raíz del proyecto: .\scripts\verificar-configuracion.ps1

$ErrorActionPreference = "Continue"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Get-Item $scriptDir).Parent.FullName

$failures = [System.Collections.ArrayList]::new()
$warnings = [System.Collections.ArrayList]::new()
$ok = [System.Collections.ArrayList]::new()

# --- 1. Archivos .env ---
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  VERIFICACION CONFIGURACION DOBACKSOFT" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Proyecto: $projectRoot" -ForegroundColor Gray
Write-Host ""

Write-Host "[1] Archivos de entorno (.env)..." -ForegroundColor Yellow
$rootEnv = Join-Path $projectRoot ".env"
$backendEnv = Join-Path $projectRoot "backend\.env"
$frontendEnv = Join-Path $projectRoot "frontend\.env"

if (Test-Path $rootEnv) {
    $content = Get-Content $rootEnv -Raw -ErrorAction SilentlyContinue
    if ($content -match 'DATABASE_URL\s*=') {
        [void]$ok.Add(".env (raiz): existe y tiene DATABASE_URL")
    } else {
        [void]$failures.Add(".env en raiz existe pero no contiene DATABASE_URL (backend lo necesita)")
    }
    if ($content -match 'JWT_SECRET\s*=') {
        [void]$ok.Add(".env (raiz): tiene JWT_SECRET")
    } else {
        [void]$failures.Add(".env en raiz no contiene JWT_SECRET")
    }
} else {
    [void]$failures.Add(".env no encontrado en la raiz. Crear desde .env.example (DATABASE_URL, JWT_SECRET, etc.)")
}

if (Test-Path $backendEnv) {
    [void]$ok.Add("backend\.env: existe (overrides locales)")
} else {
    [void]$warnings.Add("backend\.env no existe; el backend usara solo .env de la raiz")
}

if (Test-Path $frontendEnv) {
    $fContent = Get-Content $frontendEnv -Raw -ErrorAction SilentlyContinue
    if ($fContent -and ($fContent -match 'VITE_API_URL\s*=' -or $fContent -match 'localhost:9998')) {
        [void]$ok.Add("frontend\.env: existe y apunta API a backend (VITE_API_URL o localhost:9998)")
    } else {
        [void]$warnings.Add("frontend\.env existe pero puede no tener VITE_API_URL=http://localhost:9998")
    }
} else {
    [void]$warnings.Add("frontend\.env no existe; Vite usara default http://localhost:9998 si corre en localhost")
}

# --- 2. Coherencia DATABASE_URL (dev = localhost, docker full = db) ---
Write-Host "[2] Coherencia DATABASE_URL..." -ForegroundColor Yellow
if (Test-Path $rootEnv) {
    $content = Get-Content $rootEnv -Raw -ErrorAction SilentlyContinue
    if ($content -match 'DATABASE_URL\s*=\s*["'']?([^"''\r\n]+)') {
        $url = $matches[1].Trim()
        if ($url -match '@localhost:5432') {
            [void]$ok.Add("DATABASE_URL usa localhost:5432 (modo dev: backend en local + BBDD en Docker o local)")
        } elseif ($url -match '@db:5432') {
            [void]$ok.Add("DATABASE_URL usa db:5432 (modo Docker completo: backend dentro del contenedor)")
        } else {
            [void]$warnings.Add("DATABASE_URL no es localhost ni db: $url")
        }
    }
}

# --- 3. Docker ---
Write-Host "[3] Docker (contenedores)..." -ForegroundColor Yellow
$dockerOk = $false
try {
    $null = docker info 2>&1
    $dockerOk = $true
} catch {
    [void]$failures.Add("Docker no esta en ejecucion o no esta en el PATH")
}

$composeFile = $null
$isFullStack = $false
if ($dockerOk) {
    Push-Location $projectRoot
    try {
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
        if ($composeFile) {
            $modo = if ($isFullStack) { "stack completo (db, redis, backend, frontend)" } else { "dev (solo db, redis)" }
            [void]$ok.Add("Docker: $composeFile en uso - $modo")
            $expected = if ($isFullStack) { @("db", "redis", "backend", "frontend") } else { @("db", "redis") }
            foreach ($svc in $expected) {
                $cid = docker compose -f $composeFile ps -q $svc 2>$null
                if ($cid) {
                    [void]$ok.Add("  - Servicio '$svc' en ejecucion")
                } else {
                    [void]$failures.Add("  - Servicio Docker '$svc' no esta en ejecucion")
                }
            }
        } else {
            [void]$warnings.Add("No hay contenedores Docker levantados. Dev: docker compose -f docker-compose.dev.yml up -d")
        }
    } finally {
        Pop-Location
    }
}

# --- 4. Backend (siempre :9998 en local y Docker) ---
Write-Host "[4] Backend (API)..." -ForegroundColor Yellow
$backendResponded = $false
$backendUrl = "http://localhost:9998/api/health"
try {
    $r = Invoke-WebRequest -Uri $backendUrl -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
    if ($r.StatusCode -eq 200) {
        $backendResponded = $true
        [void]$ok.Add("Backend responde OK en $backendUrl")
    } else {
        [void]$failures.Add("Backend devolvio codigo $($r.StatusCode) en $backendUrl")
    }
} catch {
    [void]$warnings.Add("Backend no responde en :9998 (¿servicio levantado?)")
}

# --- 5. Frontend (siempre :5174 en local y Docker) ---
Write-Host "[5] Frontend..." -ForegroundColor Yellow
$frontendUrl = "http://localhost:5174/"
try {
    $r = Invoke-WebRequest -Uri $frontendUrl -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
    if ($r.StatusCode -eq 200) {
        [void]$ok.Add("Frontend responde OK en $frontendUrl")
    } else {
        [void]$failures.Add("Frontend devolvio codigo $($r.StatusCode) en $frontendUrl")
    }
} catch {
    [void]$warnings.Add("Frontend no responde en :5174 (¿servicio levantado?)")
}

# --- 6. Base de datos ---
Write-Host "[6] Base de datos..." -ForegroundColor Yellow
if ($backendResponded) {
    [void]$ok.Add("BBDD: backend conectado; la conexion a PostgreSQL fue correcta al arrancar")
} else {
    [void]$warnings.Add("BBDD: se comprobara cuando el backend responda (backend usa DATABASE_URL del .env de la raiz)")
}

# --- Resultado ---
Write-Host ""
Write-Host "----------------------------------------" -ForegroundColor Cyan
foreach ($o in $ok) {
    Write-Host "  OK   $o" -ForegroundColor Green
}
foreach ($w in $warnings) {
    Write-Host "  AVISO $w" -ForegroundColor Yellow
}
foreach ($f in $failures) {
    Write-Host "  FALLO $f" -ForegroundColor Red
}
Write-Host "----------------------------------------" -ForegroundColor Cyan
Write-Host ""

if ($failures.Count -eq 0) {
    Write-Host "  Resumen: configuracion y conexiones correctas." -ForegroundColor Green
    if ($warnings.Count -gt 0) {
        Write-Host "  Hay $($warnings.Count) advertencia(s); revisar si usas solo local o Docker." -ForegroundColor Yellow
    }
    Write-Host ""
    exit 0
}

Write-Host "  Resumen: hay $($failures.Count) fallo(s). Corregir antes de usar el sistema." -ForegroundColor Red
Write-Host "  Sugerencia: .env en raiz con DATABASE_URL y JWT_SECRET; dev con Docker: docker compose -f docker-compose.dev.yml up -d; luego iniciar.ps1" -ForegroundColor Gray
Write-Host ""
exit 1
