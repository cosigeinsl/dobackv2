# Comparar BBDD local y BBDD en Docker

Guía para comprobar que la base de datos en Docker tiene el **mismo esquema** y los **mismos datos** que la que tenías en local.

---

## 1. Comparar con el script de reporte (recomendado)

El script `scripts/verificar_bbdd_comparar.ts` genera un informe con **todas las tablas** y su **conteo de filas**. Si ejecutas el script contra local y contra Docker y los informes son idénticos, las dos BBDD tienen las mismas tablas y la misma cantidad de datos.

### Pasos

**A) Generar reporte de la BBDD local**

1. Asegúrate de que tu PostgreSQL **local** está corriendo y que `.env` (en la raíz del proyecto) apunta a él:
   - `DATABASE_URL=postgresql://postgres:cosigein@localhost:5432/dobacksoft`
2. Desde la raíz del proyecto (el script usa `DATABASE_URL` del entorno; si no está cargado, en PowerShell puedes hacer: `Get-Content .env | ForEach-Object { if ($_ -match '^([^#=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($Matches[1].Trim(), $Matches[2].Trim(), 'Process') } }` y luego ejecutar el script):
   ```powershell
   cd c:\Users\Cosigein SL\Desktop\DobackSoft
   npx ts-node scripts/verificar_bbdd_comparar.ts > reporte_local.txt
   ```
   Si falla por Prisma o rutas, prueba desde `backend`:  
   `cd backend` y luego `npx ts-node -r dotenv/config ../scripts/verificar_bbdd_comparar.ts` (con `dotenv` config apuntando al `.env` de la raíz si hace falta).
3. Revisa que no haya errores y que `reporte_local.txt` tenga líneas con tablas y números.

**B) Generar reporte de la BBDD en Docker**

1. Para la BD en Docker necesitas que el contenedor esté arriba y que el puerto 5432 sea el del contenedor (o que cambies temporalmente el puerto del contenedor si tu local sigue usando 5432).
2. Si **apagaste** PostgreSQL local y **solo** tienes Docker en 5432, deja en `.env`:
   - `DATABASE_URL=postgresql://postgres:TU_PASSWORD@localhost:5432/dobacksoft`
   (localhost:5432 ahora es el contenedor.)
3. Desde la raíz del proyecto:
   ```powershell
   npx ts-node scripts/verificar_bbdd_comparar.ts > reporte_docker.txt
   ```

**C) Comparar los dos reportes**

```powershell
diff reporte_local.txt reporte_docker.txt
```

- Si **no hay salida**: los dos informes son iguales → mismas tablas y mismos conteos.
- Si hay diferencias: verás qué tablas o conteos cambian (por ejemplo una tabla con menos filas en Docker).

---

## 2. Clonar local → Docker y luego verificar

Si quieres **pasar** toda la BBDD local a Docker y comprobar que quedó igual:

1. **Backup de la BBDD local** (con local en 5432 y `.env` apuntando a local):
   ```powershell
   .\scripts\backup\backup-bbdd-desde-windows.ps1
   ```
   Se crea un archivo en `backups\dobacksoft_backup_YYYYMMDD_HHmmss.sql` (o `.sql.gz` si usas `-Comprimir`).

2. **Levantar solo el servicio `db` en Docker** (para no pisar el backend/frontend):
   ```powershell
   docker compose up -d db
   ```

3. **Restaurar el backup en el contenedor**:
   ```powershell
   .\scripts\backup\restore-backup-en-docker.ps1 .\backups\dobacksoft_backup_XXXXXXXX_XXXXXX.sql
   ```
   (Sustituye por el nombre del archivo generado en el paso 1.)

4. **Comparar** con el script:
   - Cambia `.env` para que `DATABASE_URL` apunte al Docker (localhost:5432 si solo tienes el contenedor en 5432).
   - Genera reporte Docker:  
     `npx ts-node scripts/verificar_bbdd_comparar.ts > reporte_docker.txt`
   - Vuelve a generar el reporte local (con PostgreSQL local en otro puerto o en otra máquina) y compara con `diff`, **o** compara manualmente los conteos de `reporte_local.txt` (que generaste antes del backup) con `reporte_docker.txt`.

---

## 3. Comparar solo el esquema (opcional)

Para comprobar que **tablas, columnas e índices** son iguales (sin mirar datos):

1. Exportar esquema de la BBDD local (con `pg_dump` en el PATH o desde un contenedor):
   ```powershell
   $env:PGPASSWORD = "cosigein"
   pg_dump -h localhost -p 5432 -U postgres -d dobacksoft --schema-only --no-owner > esquema_local.sql
   ```

2. Exportar esquema de la BBDD en Docker (mismo puerto 5432 si ahora es el contenedor):
   ```powershell
   pg_dump -h localhost -p 5432 -U postgres -d dobacksoft --schema-only --no-owner > esquema_docker.sql
   ```

3. Comparar:
   ```powershell
   diff esquema_local.sql esquema_docker.sql
   ```

Si no hay diferencias, el esquema es el mismo.

---

## Resumen rápido

| Objetivo                         | Acción                                                                 |
|----------------------------------|------------------------------------------------------------------------|
| Ver si local y Docker son iguales| Ejecutar `verificar_bbdd_comparar.ts` contra cada una y `diff` los TXT |
| Pasar local a Docker             | Backup local → `restore-backup-en-docker.ps1` → verificar con el script |
| Ver si el esquema es igual       | `pg_dump --schema-only` de cada una y `diff` de los `.sql`             |

El script de comparación usa la `DATABASE_URL` del `.env`; solo tienes que asegurarte de que, en cada ejecución, esa URL apunte a la BBDD que quieres medir (local o Docker).
