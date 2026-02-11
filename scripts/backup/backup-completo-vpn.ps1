# Backup completo para restaurar DobackSoft desde 0 en el VPN
# Genera: BD PostgreSQL comprimida + Redis (opcional) + instrucciones de restauración
# Uso: .\scripts\backup\backup-completo-vpn.ps1
#      .\scripts\backup\backup-completo-vpn.ps1 -IncluirRedis
#      .\scripts\backup\backup-completo-vpn.ps1 -ProjectRoot "C:\ruta\al\proyecto"

param(
    [switch]$IncluirRedis,
    [string]$ProjectRoot = ""
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if ([string]::IsNullOrEmpty($ProjectRoot)) {
    $ProjectRoot = (Get-Item $scriptDir).Parent.Parent.FullName
}
$ProjectRoot = (Resolve-Path $ProjectRoot).Path

$envPath = Join-Path $ProjectRoot ".env"
if (-not (Test-Path $envPath)) {
    Write-Host "ERROR: No se encontró .env en: $ProjectRoot" -ForegroundColor Red
    exit 1
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupsDir = Join-Path $ProjectRoot "backups"
$vpnDir = Join-Path $backupsDir "backup_completo_vpn_$timestamp"
$zipFile = Join-Path $backupsDir "dobacksoft_backup_completo_VPN_$timestamp.zip"

if (-not (Test-Path $backupsDir)) {
    New-Item -ItemType Directory -Path $backupsDir -Force | Out-Null
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  BACKUP COMPLETO PARA VPN" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Proyecto: $ProjectRoot" -ForegroundColor Gray
Write-Host "  Destino: $vpnDir" -ForegroundColor Gray
Write-Host ""

# 1. Backup BD
Write-Host "[1/4] Backup de base de datos PostgreSQL..." -ForegroundColor Yellow
$backupScript = Join-Path $scriptDir "backup-bbdd-desde-windows.ps1"
$null = Push-Location $ProjectRoot
try {
    & $backupScript -Comprimir
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Fallo en backup de BD" -ForegroundColor Red
        exit 1
    }
} finally {
    Pop-Location
}

$sqlBackups = Get-ChildItem -Path $backupsDir -Filter "dobacksoft_backup_$timestamp*.sql*" -ErrorAction SilentlyContinue
if (-not $sqlBackups) {
    $sqlBackups = Get-ChildItem -Path $backupsDir -Filter "dobacksoft_backup_*.sql*" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
}
if (-not $sqlBackups) {
    Write-Host "ERROR: No se encontró archivo de backup SQL generado" -ForegroundColor Red
    exit 1
}
$sqlFile = $sqlBackups[0]
Write-Host "      OK: $($sqlFile.Name)" -ForegroundColor Green

# 2. Crear carpeta temporal para el paquete
New-Item -ItemType Directory -Path $vpnDir -Force | Out-Null

# 3. Copiar backup SQL al paquete
Copy-Item $sqlFile.FullName -Destination (Join-Path $vpnDir "dobacksoft_backup.sql.gz") -Force
Write-Host "[2/4] Backup SQL incluido en paquete" -ForegroundColor Green

# 4. Backup Redis (opcional)
if ($IncluirRedis) {
    Write-Host "[3/4] Backup de Redis..." -ForegroundColor Yellow
    $redisScript = Join-Path $scriptDir "backup-redis-en-docker.ps1"
    if (Test-Path $redisScript) {
        $null = Push-Location $ProjectRoot
        try {
            & $redisScript
            $redisBackups = Get-ChildItem -Path (Join-Path $backupsDir "redis") -Filter "dump_*.rdb" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
            if ($redisBackups) {
                $redisDir = Join-Path $vpnDir "redis"
                New-Item -ItemType Directory -Path $redisDir -Force | Out-Null
                Copy-Item $redisBackups[0].FullName -Destination (Join-Path $redisDir "dump.rdb") -Force
                Write-Host "      OK: Redis incluido" -ForegroundColor Green
            }
        } catch {
            Write-Host "      WARN: Redis no disponible (continuando sin Redis)" -ForegroundColor Yellow
        } finally {
            Pop-Location
        }
    }
} else {
    Write-Host "[3/4] Redis omitido (usa -IncluirRedis para incluirlo)" -ForegroundColor Gray
}

# 5. Crear instrucciones de restauración
$restoreDoc = @"
# Restaurar DobackSoft desde 0 en el VPN

**Backup generado:** $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")

## Contenido del paquete

- \`dobacksoft_backup.sql.gz\` - Backup completo de PostgreSQL
- \`redis/dump.rdb\` - Backup de Redis (si se incluyó)

## Requisitos previos en el VPS

- Docker y Docker Compose instalados
- Proyecto clonado en \`/root/dobacksoft\` (o ruta configurada)
- Archivo \`.env\` configurado

## Pasos de restauración

### 1. Subir el paquete al VPS

Desde PowerShell en tu PC (ajusta usuario y host):

```powershell
scp dobacksoft_backup_completo_VPN_$timestamp.zip root@srv844849.hstgr.cloud:/root/dobacksoft/backups/
```

En el VPS, descomprimir:

```bash
cd /root/dobacksoft/backups
unzip dobacksoft_backup_completo_VPN_$timestamp.zip -d .
# Quedan: dobacksoft_backup.sql.gz, RESTAURAR-BACKUP-VPN.md, redis/ en backups/
```

### 2. Levantar solo BD y Redis

```bash
cd /root/dobacksoft
docker compose up -d db redis
```

Esperar 15-20 segundos a que Postgres esté listo.

### 3. Restaurar el backup de PostgreSQL

```bash
cd /root/dobacksoft
chmod +x scripts/backup/restore-backup-en-docker.sh
./scripts/backup/restore-backup-en-docker.sh ./backups/dobacksoft_backup.sql.gz
```

(El restore puede tardar 10-40 minutos según tamaño. No cierres la sesión.)

### 4. Restaurar Redis (opcional, si incluiste dump.rdb)

```bash
docker compose stop redis
# Copiar dump.rdb al volumen de Redis (ajusta ruta si usaste otro nombre al descomprimir)
docker compose run --rm -v \$(pwd)/backups/redis:/backup redis cp /backup/dump.rdb /data/dump.rdb
docker compose up -d redis
```

### 5. Levantar todo el stack

```bash
cd /root/dobacksoft
docker compose up -d --build
```

### 6. Verificar

- Backend: https://srv844849.hstgr.cloud:9998/health
- Frontend: https://srv844849.hstgr.cloud
- Login: admin@cmadrid.com / admin123 (o según seed)

## Credenciales por defecto (tras seed)

| Org   | Admin              | Manager             | Contraseña |
|-------|--------------------|---------------------|------------|
| CMadrid   | admin@cmadrid.com   | manager@cmadrid.com | admin123   |
| Demo      | admin@demo.com     | manager@demo.com    | admin123   |
| Formación | admin@formacion.com | manager@formacion.com | admin123 |

## Solución de problemas

- **Error de conexión a BD:** Verificar que el contenedor \`db\` está Up: \`docker compose ps\`
- **Restore muy lento:** Normal en backups grandes; esperar sin cerrar la sesión
- **Migraciones Prisma:** Si el backend no arranca por migraciones, ejecutar:
  \`\`\`bash
  docker compose run --rm backend npx prisma migrate deploy --schema=prisma/schema.prisma
  \`\`\`
"@

$restorePath = Join-Path $vpnDir "RESTAURAR-BACKUP-VPN.md"
$restoreDoc | Out-File -FilePath $restorePath -Encoding UTF8
Write-Host "[4/4] Instrucciones creadas: RESTAURAR-BACKUP-VPN.md" -ForegroundColor Green

# 6. Crear ZIP
Write-Host ""
Write-Host "Creando paquete ZIP..." -ForegroundColor Yellow
if (Test-Path $zipFile) { Remove-Item $zipFile -Force }
Compress-Archive -Path "$vpnDir\*" -DestinationPath $zipFile -Force
Remove-Item $vpnDir -Recurse -Force

$zipSize = [math]::Round((Get-Item $zipFile).Length / 1MB, 2)
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  BACKUP COMPLETO LISTO" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Archivo: $zipFile" -ForegroundColor Green
Write-Host "  Tamaño: $zipSize MB" -ForegroundColor Green
Write-Host ""
Write-Host "Para subir al VPN:" -ForegroundColor Cyan
Write-Host "  scp $zipFile root@srv844849.hstgr.cloud:/root/dobacksoft/backups/" -ForegroundColor Gray
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
