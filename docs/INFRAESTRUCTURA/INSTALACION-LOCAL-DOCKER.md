# Instalación y despliegue con Docker (Windows y Ubuntu)

Dos flujos: **Dev** (db + redis en Docker, backend y frontend en local) y **Prod/Comercial** (todo el stack en docker-compose).

---

## Modos de uso

| Modo | DB | Redis | Backend | Frontend |
|------|-----|-------|---------|----------|
| **Dev** | Docker | Docker | Local (iniciar.ps1) | Local (iniciar.ps1) |
| **Prod / Comercial** | Docker | Docker | Docker | Docker |

---

## Requisitos

- **Docker** y **Docker Compose** instalados.
  - Windows: [Docker Desktop](https://www.docker.com/products/docker-desktop/) (recomendado con WSL2).
  - Ubuntu: `docker` y `docker compose` (v2).

---

## Flujo Dev (Windows)

Backend y frontend en la máquina; solo PostgreSQL y Redis en Docker.

1. **Clonar o copiar el proyecto** y abrir una terminal en la raíz.

2. **Configurar entorno:**
   ```powershell
   copy .env.docker.example .env
   ```
   Editar `.env` y rellenar al menos:
   - `POSTGRES_PASSWORD`
   - `DATABASE_URL=postgresql://postgres:TU_PASSWORD@localhost:5432/dobacksoft`
   - `REDIS_URL=redis://localhost:6379`

3. **Levantar solo db y redis:**
   ```powershell
   docker compose -f docker-compose.dev.yml up -d
   ```

4. **Arrancar backend y frontend en local:**
   ```powershell
   .\iniciar.ps1
   ```

5. **Verificación:** abrir `http://localhost:5174` (frontend) y comprobar que la app carga y conecta al backend (puerto 9998). Opcional: ejecutar el script de verificación del stack:
   ```powershell
   .\scripts\verify-docker-stack.ps1
   ```

6. **Backup (opcional):** ver [BACKUP-RESTAURACION-BD.md](BACKUP-RESTAURACION-BD.md). Ejemplo:
   ```powershell
   .\scripts\backup\backup-bbdd-desde-windows.ps1
   ```
   Para backup automático programado (p. ej. diario), ver la sección "Backup automático" en ese mismo documento.

7. **Parar:** `docker compose -f docker-compose.dev.yml down` (opción `-v` borra volúmenes y datos).

---

## Flujo Prod / Comercial (Windows o Ubuntu)

Todo el stack en Docker: db, redis, backend, frontend. Una sola entrada en el navegador (puerto 80).

### Con backup existente (primera vez)

1. **Clonar o copiar el proyecto** y tener el archivo de backup en `.\backups\` (Windows) o `./backups/` (Ubuntu).

2. **Configurar entorno:**
   - Copiar `.env.docker.example` a `.env`.
   - Rellenar al menos: `POSTGRES_PASSWORD`, `JWT_SECRET`, `CORS_ORIGIN` (p. ej. `http://localhost`).

3. **Levantar solo db (y redis):**
   - Windows:
     ```powershell
     docker compose up -d db redis
     ```
   - Ubuntu:
     ```bash
     docker compose up -d db redis
     ```

4. **Restaurar el backup:**
   - Windows:
     ```powershell
     .\scripts\backup\restore-backup-en-docker.ps1 .\backups\dobacksoft_backup_YYYYMMDD_HHMMSS.sql.gz
     ```
   - Ubuntu:
     ```bash
     chmod +x scripts/backup/restore-backup-en-docker.sh
     ./scripts/backup/restore-backup-en-docker.sh ./backups/dobacksoft_backup_YYYYMMDD_HHMMSS.sql.gz
     ```

5. **Levantar todo el stack:**
   ```bash
   docker compose up -d
   ```

6. **Verificación:** abrir `http://localhost` y comprobar login y datos. Para una comprobación objetiva del stack (contenedores, backend `/api/health`, frontend):
   ```powershell
   .\scripts\verify-docker-stack.ps1
   ```

### Sin backup (BD vacía)

1. Configurar `.env` (igual que arriba).
2. Levantar todo:
   ```bash
   docker compose up -d
   ```
   Las migraciones Prisma se aplican al arrancar el backend y crean el esquema.

3. Verificación: abrir `http://localhost` o ejecutar `.\scripts\verify-docker-stack.ps1` para comprobar que todo responde correctamente.

### Parar y eliminar datos

```bash
docker compose down
```

Para borrar también los volúmenes (BD y Redis):

```bash
docker compose down -v
```

---

## Resolver fallos de migración Prisma (P3009, P3015)

Si el backend no arranca con *"migrate found failed migrations"* (P3009) o *"Could not find migration file at migration.sql"* (P3015):

1. **P3009 – migraciones fallidas en la BD:** resolver solo las que están fallidas:
   - `.\scripts\setup\resolve-all-prisma-migrations.ps1` (marca como "rolled back" para que Prisma las reaplique).
   - Si estás seguro de que el esquema ya está (p. ej. backup restaurado): `-MarkAsApplied`.
   - Reinicia: `docker compose up -d backend`.

2. **P3015 – carpeta de migración vacía en la imagen:** si el log dice *"Could not find the migration file at migration.sql"*, la imagen del backend puede tener una carpeta de migración vacía (p. ej. `20260111015402_add_performance_indexes_sprint1` sin `migration.sql`). Solución: **reconstruir la imagen** del backend para que use solo el contenido actual del repo (sin carpetas vacías):
   ```bash
   docker compose build --no-cache backend
   docker compose up -d backend
   ```
   La primera vez puede tardar varios minutos (contexto de build grande).

---

## Verificación rápida del stack

Después de `docker compose up -d` (o `docker compose -f docker-compose.dev.yml up -d` en Dev), puedes comprobar que todo está bien con un solo script:

```powershell
.\scripts\verify-docker-stack.ps1
```

El script comprueba: existencia de `.env`, contenedores en ejecución (db, redis y, en prod, backend y frontend), respuesta del backend (`/api/health`) y del frontend (`GET /`). Si algo falla, muestra la lista de comprobaciones fallidas.

---

## Redis

Redis se usa como **caché y sesión**. El volumen Docker (`dobacksoft_redis` o `dobacksoft_redis_dev`) ya persiste los datos entre reinicios. **No es obligatorio** hacer backup de Redis para el flujo actual; si en el futuro se usa Redis para datos críticos, se puede añadir un backup (p. ej. BGSAVE y copia de `dump.rdb`). Opcional: script de copia del RDB de Redis en Docker: `.\scripts\backup\backup-redis-en-docker.ps1` (guarda en `.\backups\redis\`). Ver [REDIS-PRODUCTION-SETUP.md](../REDIS-PRODUCTION-SETUP.md) si se despliega Redis en servidor propio.

---

## Rutas y scripts por plataforma

| Acción | Windows | Ubuntu |
|--------|---------|--------|
| Verificar stack | `.\scripts\verify-docker-stack.ps1` | (ejecutar desde WSL o equivalente) |
| Backup | `.\scripts\backup\backup-bbdd-desde-windows.ps1` | (mismo script desde WSL o usar pg_dump en el servidor) |
| Backup programado | `.\scripts\backup\run-backup-programado.ps1` (programar con Programador de tareas) | Ver [BACKUP-RESTAURACION-BD.md](BACKUP-RESTAURACION-BD.md) |
| Restaurar | `.\scripts\backup\restore-backup-en-docker.ps1 .\backups\archivo.sql.gz` | `./scripts/backup/restore-backup-en-docker.sh ./backups/archivo.sql.gz` |
| Carpeta backups | `.\backups\` | `./backups/` |
| Compose Dev | `docker compose -f docker-compose.dev.yml up -d` | Igual |
| Compose Prod | `docker compose up -d` | Igual |

---

## Checklist rápido

- **Qué compose usar:** Dev = `docker-compose.dev.yml` (solo db + redis); Prod = `docker-compose.yml` (stack completo).
- **Entorno:** copiar `.env.docker.example` a `.env` y rellenar al menos `POSTGRES_PASSWORD`, `DATABASE_URL`, `JWT_SECRET` (prod), `REDIS_URL`.
- **Levantar y verificar:** `docker compose up -d` (o con `-f docker-compose.dev.yml` en Dev) y luego `.\scripts\verify-docker-stack.ps1`.
- **Primer backup manual:** `.\scripts\backup\backup-bbdd-desde-windows.ps1 -Comprimir`.
- **Backup automático:** programar `.\scripts\backup\run-backup-programado.ps1` en el Programador de tareas de Windows (ver [BACKUP-RESTAURACION-BD.md](BACKUP-RESTAURACION-BD.md), sección "Backup automático").
- **Dónde se guardan los backups:** `.\backups\` (está en `.gitignore`).

---

## Resumen rápido

- **Dev:** `docker compose -f docker-compose.dev.yml up -d` → `.\iniciar.ps1` → desarrollo en local. Verificación: `.\scripts\verify-docker-stack.ps1`.
- **Prod/Comercial:** copiar `.env` → (opcional) restaurar backup → `docker compose up -d` → abrir `http://localhost`. Verificación: `.\scripts\verify-docker-stack.ps1`.

Documentación de backup y restauración: [BACKUP-RESTAURACION-BD.md](BACKUP-RESTAURACION-BD.md).
