# Backup y restauración de base de datos

Backup desde Windows contra PostgreSQL (local o remoto). Restauración en contenedor Docker (Dev o Prod).

---

## Modos

| Modo | BD | Cómo hacer backup |
|------|-----|-------------------|
| **Dev** | PostgreSQL en Docker (docker-compose.dev.yml) | Desde Windows: script lee `.env`, hace pg_dump contra localhost (o host.docker.internal desde contenedor) |
| **Prod/Comercial** | PostgreSQL en Docker (docker-compose.yml) | Mismo script; `DATABASE_URL` en `.env` puede apuntar a localhost o a servidor remoto (VPN) |

---

## 1. Backup desde Windows

### Requisitos

- Proyecto con `.env` en la raíz donde esté definido `DATABASE_URL`.
- Opción A: **Docker** instalado (para usar contenedor temporal con pg_dump).
- Opción B: **PostgreSQL cliente** en el PATH (`pg_dump`).

### Ejecución

Desde la **raíz del proyecto** (o desde cualquier sitio indicando la ruta al archivo de backup después):

```powershell
# Backup a .\backups\dobacksoft_backup_YYYYMMDD_HHMMSS.sql
.\scripts\backup\backup-bbdd-desde-windows.ps1

# Backup comprimido (.sql.gz)
.\scripts\backup\backup-bbdd-desde-windows.ps1 -Comprimir
```

El script:

1. Lee `DATABASE_URL` del `.env` de la raíz.
2. Parsea host, puerto, usuario, contraseña y nombre de BD.
3. Crea la carpeta `.\backups` si no existe.
4. Ejecuta el backup:
   - Si hay `pg_dump` en el PATH: lo usa directamente.
   - Si no: usa un contenedor Docker `postgres:17-alpine` (para BD en localhost usa `host.docker.internal`).
5. Comprueba que el archivo existe y tiene tamaño > 0.
6. Muestra la ruta del archivo y el tamaño.

### Verificación del backup

- Comprobar que el archivo existe en `.\backups\` y que el tamaño es razonable.
- Si es `.gz`, en WSL o Git Bash: `gzip -t .\backups\dobacksoft_backup_*.sql.gz` para comprobar integridad.

### BD en servidor remoto (VPN)

Pon en el `.env` de Windows una `DATABASE_URL` que apunte al host del servidor (IP o nombre resolvable por VPN). El mismo script funciona; no hace falta cambiar nada más.

---

## 1.1. Backup automático (Windows)

Para ejecutar el backup de forma programada (p. ej. diaria) en Windows:

1. **Requisitos:** `.env` en la raíz del proyecto con `DATABASE_URL` definido. Si la BD está en Docker (`DATABASE_URL` con `localhost`), el contenedor `db` debe estar levantado a la hora programada (p. ej. dejar `docker compose -f docker-compose.dev.yml up -d` o `docker compose up -d` según el modo).

2. **Script programable:** usar `scripts\backup\run-backup-programado.ps1`. Este script:
   - Comprueba que exista `.env` y que el contenedor `db` esté arriba si usas Docker con BD en localhost.
   - Ejecuta el backup con compresión (equivalente a `backup-bbdd-desde-windows.ps1 -Comprimir`).
   - Registra el resultado (éxito/fallo) en `.\backups\backup-YYYYMMDD.log` para poder revisar si el backup programado falló.

3. **Programar en el Programador de tareas de Windows:**
   - Abrir **Programador de tareas** (Taskschd.msc).
   - Crear tarea básica (o tarea nueva): nombre p. ej. "DobackSoft backup BD".
   - Desencadenador: **Diariamente** (o según necesites) a la hora deseada (p. ej. 03:00).
   - Acción: **Iniciar un programa**.
   - Programa/script: `powershell.exe`.
   - Argumentos: `-NoProfile -ExecutionPolicy Bypass -File "C:\ruta\completa\al\proyecto\scripts\backup\run-backup-programado.ps1"` (sustituir por la ruta real del proyecto).
   - Opcional: en "Configuración avanzada", marcar "Ejecutar con los privilegios más altos" si hace falta, y comprobar que la cuenta que ejecuta la tarea tiene acceso al proyecto y a Docker (si aplica).

4. **Comprobar que funcionó:** revisar `.\backups\backup-YYYYMMDD.log` (líneas con `OK` o `FAIL`) y que existan archivos `dobacksoft_backup_*.sql.gz` en `.\backups\`.

---

## 2. Restauración en Docker (Windows)

### Requisitos

- Contenedor `db` en marcha (con `docker-compose.dev.yml` o `docker-compose.yml`).

### Ejecución

Desde la **raíz del proyecto**:

```powershell
# Restaurar archivo .sql
.\scripts\backup\restore-backup-en-docker.ps1 .\backups\dobacksoft_backup_20260130_120000.sql

# Restaurar archivo .sql.gz
.\scripts\backup\restore-backup-en-docker.ps1 .\backups\dobacksoft_backup_20260130_120000.sql.gz
```

El script:

1. Comprueba que el archivo existe.
2. Detecta el contenedor `db` (dev o prod).
3. Crea la base de datos si no existe (usando `POSTGRES_USER` y `POSTGRES_DB` del `.env` o valores por defecto).
4. Restaura: si es `.gz`, descomprime y pasa por stdin a `psql` en el contenedor; si es `.sql`, pasa el contenido por stdin.

---

## 3. Restauración en Docker (Ubuntu / Linux)

Desde la **raíz del proyecto**:

```bash
chmod +x scripts/backup/restore-backup-en-docker.sh
./scripts/backup/restore-backup-en-docker.sh ./backups/dobacksoft_backup_20260130_120000.sql.gz
```

Misma lógica que en Windows: detecta contenedor `db`, crea BD si hace falta y restaura vía `psql` (o `gunzip -c ... | docker exec -i ... psql` para `.gz`).

---

## 4. Restauración manual (cualquier entorno)

1. Levantar solo los servicios de BD (y Redis si aplica):
   - Dev: `docker compose -f docker-compose.dev.yml up -d`
   - Prod: `docker compose up -d db redis` (o solo `db`)

2. Crear la base de datos si no existe:
   ```bash
   docker compose exec db psql -U postgres -d postgres -c "CREATE DATABASE dobacksoft;"
   ```

3. Restaurar (ejemplo con archivo comprimido):
   ```bash
   gunzip -c backups/dobacksoft_backup_YYYYMMDD_HHMMSS.sql.gz | docker compose exec -T db psql -U postgres -d dobacksoft
   ```

4. Levantar el resto del stack si usas compose completo: `docker compose up -d`.

---

## Resumen de scripts

| Script | Uso |
|--------|-----|
| `scripts/backup/backup-completo-vpn.ps1` | **Backup completo para VPN:** BD + Redis (opcional) + instrucciones de restauración. Genera ZIP listo para subir. |
| `scripts/backup/backup-bbdd-desde-windows.ps1` | Backup desde Windows (lee `.env`, escribe en `.\backups\`) |
| `scripts/backup/run-backup-programado.ps1` | Backup programable (comprueba .env y db, ejecuta backup comprimido, escribe log en `.\backups\backup-YYYYMMDD.log`) |
| `scripts/backup/restore-backup-en-docker.ps1` | Restaurar en contenedor db (Windows) |
| `scripts/backup/restore-backup-en-docker.sh` | Restaurar en contenedor db (Ubuntu/Linux) |
| `scripts/backup/backup-redis-en-docker.ps1` | Backup opcional de Redis (copia RDB a `.\backups\redis\`); ver doc. Docker/Redis |
