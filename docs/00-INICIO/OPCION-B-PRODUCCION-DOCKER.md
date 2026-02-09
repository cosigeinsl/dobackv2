# Opción B: Producción 100% Docker en el VPS

Guía para tener todo el stack (db, redis, backend, frontend) en Docker en el VPS y actualizar con un solo comando. Repo: hermoso92/dobackv2. Producción: srv844849.hstgr.cloud.

**Para no saltarte nada:** usa la lista numerada en [PASO-A-PASO-OPCION-B-DOCKER](PASO-A-PASO-OPCION-B-DOCKER.md).

---

## 1. Inventario: qué hay en Windows (local)

| Elemento | Estado / Uso |
|----------|---------------|
| Código | Carpeta del proyecto (DobackSoft o dobackv2 clonado). |
| PostgreSQL | **Dos opciones:** (A) Instalado en Windows (pgAdmin), puerto 5432 — es el que usas día a día. (B) Docker: `docker-compose.dev.yml` (db + redis) configurado en local; no lo utilizas pero está disponible. |
| Redis | Disponible en Docker con `docker-compose.dev.yml` (no lo usas). No instalado en Windows. |
| Backend | Se arranca con `iniciar.ps1` (Node/ts-node), puerto 9998. |
| Frontend | Se arranca con `iniciar.ps1` (Vite), puerto 5174. |
| Script de inicio | `iniciar.ps1`: libera 9998/5174, inicia backend y frontend (no arranca Docker). |
| .env | En raíz o en backend; `DATABASE_URL` apunta a Postgres (localhost:5432 — Windows o el del contenedor si usas docker-compose.dev.yml). |

Opción B no obliga a cambiar Windows; puedes seguir desarrollando con Postgres local y `iniciar.ps1`. Inventario detallado: [docs/plans/2026-02-09-inventario-completo-local-ubuntu-repo.md](../plans/2026-02-09-inventario-completo-local-ubuntu-repo.md).

---

## 2. Inventario: qué hay en Ubuntu (VPS)

Lo que asume el deploy actual (antes de pasar a Docker):

| Elemento | Situación actual |
|----------|-------------------|
| Ruta de la app | `APP_DIR` (secret), típicamente `/root/dobacksoft`. |
| Backend | PM2 (`ts-node` con `src/index.ts`). Puerto 9998. |
| Frontend | Archivos estáticos en Apache2 o Nginx (`/var/www/html`). |
| PostgreSQL | Instalado en el servidor; `DATABASE_URL` en `.env`. |
| Redis | No lo instala el workflow; si se usa, hay que instalarlo a mano. |
| Ingesta | `INGESTION_DATA_FOLDER` en `.env`; node-cron cada 6 h dentro del backend. |

Tras migrar a Opción B: todo lo anterior se sustituye por Docker (db, redis, backend, frontend) y el script `scripts/deploy/actualizar-vps-docker.sh`.

---

## 3. Pasos para Opción B (en el VPS)

### 3.1 Backup de la BD actual

Antes de tocar nada en el servidor:

- Desde Windows (con acceso al VPS): usar el script de backup con `DATABASE_URL` apuntando al servidor, o
- En el VPS: `pg_dump` de la base de datos que use el backend (la de `DATABASE_URL` en `APP_DIR/backend/.env`).

Guardar el archivo (p. ej. `backups/dobacksoft_backup_YYYYMMDD.sql.gz`) en un sitio seguro.

### 3.2 Instalar Docker y Docker Compose en el VPS

Si no están instalados:

- Docker: ver [INSTALACION-LOCAL-DOCKER](../INFRAESTRUCTURA/INSTALACION-LOCAL-DOCKER.md) (sección Ubuntu).
- Comprobar: `docker --version`, `docker compose version`.

### 3.3 Ruta del proyecto

Usar el mismo `APP_DIR` que tengas en los secrets de GitHub (p. ej. `/root/dobacksoft`). Si el código está en otra ruta, mover o clonar el repo en `APP_DIR`:

```bash
cd /root
git clone https://github.com/hermoso92/dobackv2.git dobacksoft
cd dobacksoft
```

### 3.4 Preparar `.env` en la raíz del proyecto

En `APP_DIR` (raíz del repo):

```bash
cp .env.docker.example .env
```

Editar `.env` y rellenar al menos:

- `POSTGRES_PASSWORD`
- `JWT_SECRET`, `JWT_REFRESH_SECRET`
- `CORS_ORIGIN` (URL pública del frontend, p. ej. `https://srv844849.hstgr.cloud`)
- `FRONTEND_URL` (misma URL pública)

Para Docker no hace falta definir `DATABASE_URL` ni `REDIS_URL` en `.env` si usas el `docker-compose.yml` tal cual (el backend ya recibe `db` y `redis`). Si quieres override:

- `DATABASE_URL=postgresql://postgres:TU_PASSWORD@db:5432/dobacksoft`
- `REDIS_URL=redis://redis:6379`

**Ingesta automática:** Si usas `INGESTION_DATA_FOLDER`, la ruta debe ser **dentro del contenedor**. Opción: montar una carpeta del host en el contenedor (ver sección 3.6) y poner en `.env` la ruta interna, p. ej. `INGESTION_DATA_FOLDER=/data/ingestion`.

### 3.5 Puertos y proxy en producción

El `docker-compose.yml` actual expone:

- Frontend: 5174 → 80 (contenedor)
- Backend: 9998

**Opción simple:** Dejar `docker compose up -d` y acceder por `http://srv844849.hstgr.cloud:5174` (y API en `:9998`). Asegurarse de que el firewall permita 5174 y 9998.

**Opción típica (puerto 80/443):** Instalar Nginx en el host y hacer proxy reverso:

- `http(s)://srv844849.hstgr.cloud/` → `http://127.0.0.1:5174` (contenedor frontend)
- `http(s)://srv844849.hstgr.cloud/api` → `http://127.0.0.1:9998` (contenedor backend)

Así no hace falta abrir 5174/9998 al exterior. La configuración de Nginx queda en el host (fuera del repo).

### 3.6 Montaje para INGESTION_DATA_FOLDER (opcional)

Si la ingesta automática lee archivos de una carpeta del servidor, hay que montar esa carpeta en el contenedor del backend. En `docker-compose.yml`, en el servicio `backend`, añadir por ejemplo:

```yaml
volumes:
  - /ruta/en/el/vps/datosDoback:/data/ingestion
```

Y en `.env`: `INGESTION_DATA_FOLDER=/data/ingestion`. La ruta del host (`/ruta/en/el/vps/datosDoback`) debe existir en el VPS y tener permisos adecuados.

### 3.7 Primera vez: base de datos

1. Levantar solo db y redis:

   ```bash
   cd $APP_DIR
   docker compose up -d db redis
   ```

2. Restaurar el backup en el contenedor `db`. Ver [BACKUP-RESTAURACION-BD](../INFRAESTRUCTURA/BACKUP-RESTAURACION-BD.md). Ejemplo desde el VPS (ajustar ruta del backup):

   ```bash
   docker compose exec -T db psql -U postgres -d dobacksoft < /ruta/al/backup.sql
   ```

   O usar el script de restauración del repo si aplica (restore-backup-en-docker).

3. Levantar todo:

   ```bash
   docker compose up -d
   ```

   El backend aplica las migraciones al arrancar (`prisma migrate deploy` en el `command` del servicio).

### 3.8 Script de actualización

En el VPS:

```bash
chmod +x scripts/deploy/actualizar-vps-docker.sh
```

Para actualizar en el futuro (git pull + build + up):

```bash
cd $APP_DIR
./scripts/deploy/actualizar-vps-docker.sh
```

### 3.9 Comprobar

- Health: `curl -s http://localhost:9998/api/health`
- En el navegador: login y una subida o ingesta de prueba
- Logs: `docker compose logs -f backend`

---

## 4. Alinear environment de GitHub con deploy.yml

Los secrets están en el environment **srv844849.hstgr.cloud**. Para que el job de deploy los use:

- En `deploy.yml` el job de deploy debe tener `environment: name: srv844849.hstgr.cloud` (no `production`), **o**
- Crear en GitHub un environment llamado `production` y copiar ahí los mismos secrets.

Si se usa el nombre `srv844849.hstgr.cloud`, las URLs de ayuda en los mensajes de error del workflow deben apuntar a ese environment (p. ej. `.../settings/environments/srv844849.hstgr.cloud`).

Con Opción B, el mismo workflow puede ejecutar por SSH el script `actualizar-vps-docker.sh` en lugar del flujo PM2/Apache; así un push a main sigue actualizando el VPS usando Docker.

---

## 5. Resumen

| Fase | Acción |
|------|--------|
| Antes | Backup BD del VPS; instalar Docker y Docker Compose en el VPS. |
| Código | Clonar o tener el repo en `APP_DIR` (ej. `/root/dobacksoft`). |
| Config | `.env` en la raíz desde `.env.docker.example`; rellenar JWT, CORS, FRONTEND_URL. |
| Primera vez | `docker compose up -d db redis` → restaurar backup → `docker compose up -d`. |
| Ingesta | Opcional: volumen en backend para datos + `INGESTION_DATA_FOLDER`. |
| Proxy | Opcional: Nginx en el host en 80/443 hacia 5174 y 9998. |
| Actualizar | `./scripts/deploy/actualizar-vps-docker.sh` (o que deploy.yml lo ejecute por SSH). |

Documentación relacionada: [ACCIONES-Y-SCRIPTS-PRODUCCION](ACCIONES-Y-SCRIPTS-PRODUCCION.md), [GUIA-DESDE-CERO-LOCAL-Y-PRODUCCION](GUIA-DESDE-CERO-LOCAL-Y-PRODUCCION.md), [INSTALACION-LOCAL-DOCKER](../INFRAESTRUCTURA/INSTALACION-LOCAL-DOCKER.md), [BACKUP-RESTAURACION-BD](../INFRAESTRUCTURA/BACKUP-RESTAURACION-BD.md).
