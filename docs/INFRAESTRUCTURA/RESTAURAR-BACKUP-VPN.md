# Restaurar DobackSoft desde 0 en el VPN

Backup completo: BD PostgreSQL + Redis (opcional) + instrucciones.

---

## Generar el backup (en tu PC)

Desde la raíz del proyecto:

```powershell
# Backup BD + instrucciones (recomendado)
.\scripts\backup\backup-completo-vpn.ps1

# Incluir también Redis
.\scripts\backup\backup-completo-vpn.ps1 -IncluirRedis
```

Se genera en `backups\` un archivo ZIP: `dobacksoft_backup_completo_VPN_YYYYMMDD_HHMMSS.zip`

---

## Contenido del paquete

| Archivo | Descripción |
|---------|-------------|
| `dobacksoft_backup.sql.gz` | Backup PostgreSQL comprimido |
| `redis/dump.rdb` | Backup Redis (solo si usaste `-IncluirRedis`) |
| `RESTAURAR-BACKUP-VPN.md` | Instrucciones (también en este doc) |

---

## Restauración en el VPN (paso a paso)

### 1. Subir el paquete

Desde PowerShell en tu PC:

```powershell
scp backups\dobacksoft_backup_completo_VPN_YYYYMMDD_HHMMSS.zip root@srv844849.hstgr.cloud:/root/dobacksoft/backups/
```

### 2. Conectar al VPS

```bash
ssh root@srv844849.hstgr.cloud
```

### 3. Descomprimir

```bash
cd /root/dobacksoft/backups
unzip dobacksoft_backup_completo_VPN_YYYYMMDD_HHMMSS.zip -d .
```

### 4. Levantar BD y Redis

```bash
cd /root/dobacksoft
docker compose up -d db redis
```

Esperar 15-20 segundos.

### 5. Restaurar PostgreSQL

```bash
chmod +x scripts/backup/restore-backup-en-docker.sh
./scripts/backup/restore-backup-en-docker.sh ./backups/dobacksoft_backup.sql.gz
```

(Tardará 10-40 min según tamaño. No cerrar la sesión.)

### 6. Levantar todo el stack

```bash
docker compose up -d --build
```

### 7. Verificar

- Backend: `https://srv844849.hstgr.cloud:9998/health`
- Frontend: `https://srv844849.hstgr.cloud`

---

## Credenciales por defecto (tras seed)

| Org | Admin | Contraseña |
|-----|-------|------------|
| CMadrid | admin@cmadrid.com | admin123 |
| Demo | admin@demo.com | admin123 |
| Formación | admin@formacion.com | admin123 |

---

## Solución de problemas

- **Contenedor db no arranca:** `docker compose ps` y revisar logs con `docker compose logs db`
- **Restore lento:** Normal en backups grandes; esperar sin cerrar SSH
- **Migraciones Prisma:** `docker compose run --rm backend npx prisma migrate deploy --schema=prisma/schema.prisma`
