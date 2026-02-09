# Opción B desde cero: qué está hecho en el repo y qué te toca a ti

Antes de empezar la Fase 1 del [paso a paso](PASO-A-PASO-OPCION-B-DOCKER.md), esto es lo que **ya está hecho** en el repositorio y lo que **solo tú puedes hacer**.

---

## ✅ Hecho en el repo (no tienes que hacerlo)

| Qué | Dónde |
|-----|--------|
| Workflow de deploy usa el environment **srv844849.hstgr.cloud** (no `production`) | `.github/workflows/deploy.yml` |
| El deploy por SSH ejecuta **actualizar-vps-docker.sh** (git pull + docker compose build + up) en el VPS | `.github/workflows/deploy.yml` |
| Script de actualización con fallback **docker compose** / **docker-compose** | `scripts/deploy/actualizar-vps-docker.sh` |
| Ejemplo de `.env` para Docker (Dev y Prod) con comentarios para VPS | `.env.docker.example` |
| Stack completo: db, redis, backend, frontend; migraciones al arrancar el backend | `docker-compose.yml` |
| Script de restauración de backup en el contenedor `db` (Linux) | `scripts/backup/restore-backup-en-docker.sh` |
| Script de backup desde Windows (para sacar backup del VPS si tienes acceso) | `scripts/backup/backup-bbdd-desde-windows.ps1` |
| Guía paso a paso numerada (Fases 1–9) | `docs/00-INICIO/PASO-A-PASO-OPCION-B-DOCKER.md` |
| Guía resumida Opción B + inventario | `docs/00-INICIO/OPCION-B-PRODUCCION-DOCKER.md` |
| Script de verificación rápida en el VPS (Docker, .env, contenedores, health) | `scripts/deploy/verificar-vps-docker.sh` |

---

## ❌ Lo que solo tú puedes hacer

| Qué | Dónde / cómo |
|-----|----------------|
| **Crear o comprobar el environment** en GitHub y **añadir/verificar los secrets** (SSH_PRIVATE_KEY, SSH_HOST, SSH_USER, APP_DIR, PRODUCTION_API_URL, etc.) | GitHub → Repo → Settings → Environments → srv844849.hstgr.cloud |
| **Hacer el backup** de la base de datos actual del VPS (antes de tocar el servidor) | Desde Windows con el script PowerShell (si tienes acceso a la BD del VPS) o desde el VPS con `pg_dump` |
| **Conectarte por SSH** al VPS | `ssh root@srv844849.hstgr.cloud` (o el usuario/host que uses) |
| **Instalar Docker y Docker Compose** en el VPS (si no están) | En el VPS: comandos de la Fase 4 del paso a paso |
| **Clonar el repo** en el VPS en la ruta que coincida con **APP_DIR** (si aún no está) | En el VPS: `git clone ...` en la ruta elegida (ej. `/root/dobacksoft`) |
| **Crear el archivo `.env`** en la raíz del proyecto **en el VPS** y rellenar contraseñas y URLs reales | En el VPS: `cp .env.docker.example .env` y editar con `nano .env` |
| **Restaurar el backup** en el contenedor `db` la primera vez | En el VPS: después de `docker compose up -d db redis`, ejecutar `restore-backup-en-docker.sh` con la ruta del archivo de backup |
| **Abrir puertos** en el firewall del VPS (5174, 9998) o configurar Nginx como proxy (opcional) | En el VPS o panel del proveedor |
| **Probar el deploy automático** (push a main y revisar GitHub Actions) | En tu PC: `git push origin main` y en GitHub → Actions |

---

## Orden recomendado

1. **Lee** este documento (ya lo estás haciendo).
2. **Abre** [PASO-A-PASO-OPCION-B-DOCKER.md](PASO-A-PASO-OPCION-B-DOCKER.md) y sigue las fases en orden (Fase 1 → 2 → 3 → …).
3. **No saltes** la Fase 2 (backup) ni la creación del `.env` en el VPS (Fase 5).

Cuando termines todas las fases, un **push a main** disparará el workflow y el VPS se actualizará con `actualizar-vps-docker.sh`.
