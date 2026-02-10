# Repaso desde cero – Opción B (Docker en VPS)

Lista de verificación para asegurarte de que todo está bien configurado. Usa este documento después de haber seguido el [paso a paso](QUE-HACER-PASO-A-PASO.md).

---

## 1. GitHub

| Comprobación | Cómo verificar |
|--------------|----------------|
| Environment **srv844849.hstgr.cloud** existe | GitHub → Repo → Settings → Environments |
| Secrets configurados | SSH_PRIVATE_KEY, SSH_HOST, SSH_USER, APP_DIR, PRODUCTION_API_URL (y los que use el workflow) |
| Deploy workflow usa ese environment | `.github/workflows/deploy.yml` → `environment: name: srv844849.hstgr.cloud` |
| Push a **main** dispara el deploy | GitHub → Actions → "Deploy to Production" (o el nombre del workflow) |

---

## 2. Repo local (tu PC)

| Comprobación | Cómo verificar |
|--------------|----------------|
| Rama de trabajo | Normalmente `main` o `sicur`; lo que subes a `main` es lo que se despliega |
| URLs y API | `frontend/src/config/api.ts` (sin URLs hardcodeadas en el código) |
| Script de inicio | `.\iniciar.ps1` para desarrollo local (puertos 9998 backend, 5174 frontend) |

---

## 3. VPS – Conexión y proyecto

| Comprobación | Cómo verificar |
|--------------|----------------|
| SSH / VNC | `ssh root@srv844849.hstgr.cloud` (o tu usuario) o conexión VNC |
| Ruta del proyecto | Debe coincidir con **APP_DIR** (ej. `/root/dobacksoft`) |
| Código actualizado | En el VPS: `cd /root/dobacksoft` → `git fetch origin main` → `git reset --hard origin/main` (no `git pull` si hay ramas divergentes) |

---

## 4. VPS – Docker

| Comprobación | Cómo verificar |
|--------------|----------------|
| Docker instalado | `docker --version` y `docker compose version` |
| Servicio Docker activo | `systemctl status docker` → active (running). Si fallaba por socket: `systemctl start docker.socket` y `systemctl start docker` |
| Contenedores en marcha | `cd /root/dobacksoft` → `docker compose ps` → **db**, **redis**, **backend**, **frontend** en "Up" y "healthy" |

---

## 5. VPS – .env

| Comprobación | Cómo verificar |
|--------------|----------------|
| Archivo .env existe | `ls -la /root/dobacksoft/.env` |
| Variables mínimas | POSTGRES_PASSWORD, JWT_SECRET, JWT_REFRESH_SECRET, CORS_ORIGIN, FRONTEND_URL (y POSTGRES_USER, POSTGRES_DB si los usas) |
| CORS_ORIGIN / FRONTEND_URL | URL pública del frontend (ej. `http://srv844849.hstgr.cloud:5174`) |
| Ver contraseña Postgres (solo si la necesitas para pgAdmin) | `grep POSTGRES_PASSWORD /root/dobacksoft/.env` |

---

## 6. VPS – Base de datos

| Comprobación | Cómo verificar |
|--------------|----------------|
| Contenedor **db** Up y puerto publicado | `docker compose ps` → db "healthy"; `docker port dobacksoft-db` → 5433 (o el puerto que uses) |
| Tablas de la app creadas | `docker compose exec db psql -U postgres -d dobacksoft -c "\dt public.*" \| head -30` (debe haber User, Organization, Session, etc.) |
| Migraciones Prisma | Si el backend fallaba por "failed migrations", se marcaron como aplicadas en `_prisma_migrations` (no hace falta repetir si ya arrancó) |

---

## 7. VPS – Stack completo

| Comprobación | Cómo verificar |
|--------------|----------------|
| Backend responde | `curl -s http://localhost:9998/api/health` → JSON con status ok |
| Script de verificación | `./scripts/deploy/verificar-vps-docker.sh` |
| Frontend accesible | En el navegador: `http://srv844849.hstgr.cloud:5174` → login y prueba rápida |
| Permisos del script de deploy | `ls -la scripts/deploy/actualizar-vps-docker.sh` → ejecutable (`chmod +x` si no) |

---

## 8. pgAdmin (desde Windows)

| Comprobación | Valor |
|--------------|--------|
| Host | `srv844849.hstgr.cloud` |
| Port | `5433` |
| Database | `dobacksoft` |
| Username | `postgres` |
| Password | La de `POSTGRES_PASSWORD` en el .env del VPS (`grep POSTGRES_PASSWORD /root/dobacksoft/.env` en el VPS) |

---

## 9. Logs del backend

| Dónde | Comando / acción |
|-------|-------------------|
| En el VPS | `cd /root/dobacksoft` → `docker compose logs backend --tail 100` o `docker compose logs -f backend` |
| Desde Windows (en vivo) | Ejecutar `scripts\deploy\ver-logs-backend-vps.bat` o `ssh root@srv844849.hstgr.cloud "cd /root/dobacksoft && docker compose logs -f backend"` |

---

## 10. Deploy automático

| Comprobación | Cómo verificar |
|--------------|----------------|
| Push a main ejecuta el workflow | En tu PC: cambio pequeño → commit → `git push origin main` |
| GitHub Actions | Repo → Actions → workflow de deploy en verde; logs muestran SSH y ejecución de `actualizar-vps-docker.sh` |
| VPS actualizado tras el deploy | En el VPS: `cd /root/dobacksoft` → `git log -1 --oneline` (debe ser el último commit de main) |

---

## 11. Opcional (problemas que vimos)

| Tema | Nota |
|------|------|
| Puerto 5433 ocupado | Si **db** no arrancaba: liberar puerto o usar otro en `docker-compose.yml` (ej. 5434:5432) y `docker compose up -d db --force-recreate` |
| Sin espacio en disco | `docker builder prune -af`, `docker system prune -af`; borrar `/root/.pm2` si no usas PM2 |
| Import case-sensitive (Linux) | Backend: imports con ruta exacta del archivo (ej. `reportService` no `ReportService`) |
| Migraciones fallidas | Marcar como aplicadas: `UPDATE _prisma_migrations SET rolled_back_at = NULL, finished_at = NOW(), applied_steps_count = 1 WHERE finished_at IS NULL;` (en el contenedor db) |
| Uso de RAM alto | Revisar con `free -h` y `docker stats --no-stream`; parar pgAdmin u otros servicios si no los usas |

---

## Resumen rápido

1. **GitHub:** environment + secrets + workflow que usa `actualizar-vps-docker.sh`.
2. **VPS:** Docker activo, proyecto en APP_DIR, `.env` con contraseñas y URLs.
3. **VPS:** `docker compose ps` → 4 servicios Up (db, redis, backend, frontend).
4. **Navegador:** `http://srv844849.hstgr.cloud:5174` funciona y puedes hacer login.
5. **pgAdmin:** conexión con host, port 5433, database dobacksoft, user postgres, password del .env.
6. **Deploy:** push a main → Actions en verde → VPS con el último código.

Si todo lo anterior se cumple, la Opción B está bien configurada. Para el paso a paso detallado: [QUE-HACER-PASO-A-PASO.md](QUE-HACER-PASO-A-PASO.md).

**Siguiente (opcional):** [HTTPS con Nginx y Let's Encrypt](HTTPS-NGINX-LETSENCRYPT-OPCION-B.md) para servir la app por `https://srv844849.hstgr.cloud`.
