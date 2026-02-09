# Qué hacer paso a paso (lista única)

Todo en orden. Lo que ya está hecho está marcado; lo que te toca a ti, sin saltarte nada.

---

## Ya hecho (no repitas)

- [x] **GitHub:** Environment `srv844849.hstgr.cloud` con todos los secrets (APP_DIR, SSH_*, PRODUCTION_API_URL, etc.).
- [x] **Backup local:** `backups\dobacksoft_backup_20260209_111003.sql` (texto plano, ~4,5 GB).
- [x] **Backup VPS:** tienes el dump del VPS en `backend\data\sicurvpsbackup` (~10 GB). Comparación con local: ver `docs/plans/2026-02-09-comparacion-bbdd-local-vs-vps.md`.
- [x] **Repo:** deploy con Opción B (actualizar-vps-docker.sh), scripts y documentación.

---

## Paso 1 – Conectarte al VPS

Puedes usar **SSH** o **VNC**; los comandos siguientes son los mismos en ambos casos.

- **SSH:** Abre PowerShell o tu cliente SSH y conéctate:
  ```bash
  ssh root@srv844849.hstgr.cloud
  ```
  (Si usas otro usuario o puerto, ajústalo.)
- **VNC:** Conéctate por VNC al escritorio del VPS y abre una **terminal** allí (los pasos 2–10 se hacen en esa terminal).

---

## Paso 2 – Ruta del proyecto en el VPS

1. La ruta debe ser la misma que el secret **APP_DIR** (ej. `/root/dobacksoft`).
2. Si **no** tienes el repo clonado ahí:
   ```bash
   cd /root
   git clone https://github.com/hermoso92/dobackv2.git dobacksoft
   cd dobacksoft
   ```
3. Si **sí** tienes el código (deploy anterior):
   ```bash
   cd /root/dobacksoft
   git pull origin main
   ```

---

## Paso 3 – Instalar Docker en el VPS (si no está)

1. Comprueba:
   ```bash
   docker --version
   docker compose version
   ```
2. Si falta alguno, instala Docker (Ubuntu):
   ```bash
   sudo apt-get update
   sudo apt-get install -y ca-certificates curl
   sudo install -m 0755 -d /etc/apt/keyrings
   sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
   sudo chmod a+r /etc/apt/keyrings/docker.asc
   echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${VERSION_CODENAME:-$VERSION_ID}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
   sudo apt-get update
   sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo systemctl start docker
   sudo systemctl enable docker
   ```
3. Vuelve a comprobar `docker --version` y `docker compose version`.

---

## Paso 4 – Crear el .env en la raíz del proyecto (en el VPS)

1. Dentro del proyecto (ej. `cd /root/dobacksoft`):
   ```bash
   cp .env.docker.example .env
   nano .env
   ```
2. Rellena al menos:
   - **POSTGRES_PASSWORD** – contraseña segura para Postgres.
   - **JWT_SECRET** – cadena larga aleatoria.
   - **JWT_REFRESH_SECRET** – otra cadena (o la misma).
   - **CORS_ORIGIN** – URL pública del frontend (ej. `https://srv844849.hstgr.cloud` o `http://srv844849.hstgr.cloud:5174`).
   - **FRONTEND_URL** – la misma URL pública.
3. Guarda (Ctrl+O, Enter, Ctrl+X).

---

## Paso 5 – Subir el backup del VPS al servidor (si no está ya)

El backup que tienes en tu PC está en: `backend\data\sicurvpsbackup`.

Desde **PowerShell en tu PC** (ajusta usuario y host si no es root/srv844849):

```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
scp backend\data\sicurvpsbackup root@srv844849.hstgr.cloud:/root/dobacksoft/backups/sicurvpsbackup.sql
```

En el VPS crea la carpeta si no existe:

```bash
mkdir -p /root/dobacksoft/backups
```

Luego vuelve a ejecutar el `scp` desde tu PC. Si prefieres otro nombre en el VPS (ej. `dobacksoft_vps.sql`), usa ese nombre en la ruta de destino y recuérdalo para el paso 7.

---

## Paso 6 – Levantar solo base de datos y Redis

En el VPS, dentro del proyecto:

```bash
cd /root/dobacksoft
docker compose up -d db redis
```

Espera unos segundos y comprueba:

```bash
docker compose ps
```

Deben aparecer `db` y `redis` en estado “Up”.

---

## Paso 7 – Restaurar el backup en el contenedor db

En el VPS (ajusta la ruta del archivo si la cambiaste en el paso 5):

```bash
cd /root/dobacksoft
chmod +x scripts/backup/restore-backup-en-docker.sh
./scripts/backup/restore-backup-en-docker.sh ./backups/sicurvpsbackup.sql
```

Si el archivo no tiene extensión `.sql` y el script lo pide, renómbralo antes:

```bash
mv ./backups/sicurvpsbackup ./backups/sicurvpsbackup.sql
./scripts/backup/restore-backup-en-docker.sh ./backups/sicurvpsbackup.sql
```

---

## Paso 8 – Levantar todo el stack

En el VPS:

```bash
cd /root/dobacksoft
docker compose up -d
```

El backend aplica las migraciones al arrancar (Prisma). Se crearán en la BD las tablas que faltaban respecto al local (students, case_studies, etc.).

---

## Paso 9 – Permisos del script de actualización

En el VPS:

```bash
chmod +x scripts/deploy/actualizar-vps-docker.sh
```

---

## Paso 10 – Comprobar que todo funciona

1. Health del backend:
   ```bash
   curl -s http://localhost:9998/api/health
   ```
   Debe devolver JSON (ej. `{"status":"ok",...}`).

2. Script de verificación:
   ```bash
   ./scripts/deploy/verificar-vps-docker.sh
   ```

3. En el navegador: abre la URL pública del frontend (ej. `http://srv844849.hstgr.cloud:5174`), inicia sesión y haz una prueba rápida.

4. Si algo falla, logs del backend:
   ```bash
   docker compose logs -f backend
   ```
   (Ctrl+C para salir.)

---

## Paso 11 – Probar el deploy automático

1. En tu PC, en el proyecto, haz un cambio pequeño (ej. un comentario en un archivo).
2. Haz commit y push a `main`:
   ```bash
   git add .
   git commit -m "chore: probar deploy Opción B"
   git push origin main
   ```
3. En GitHub → **Actions** → workflow “Deploy to Production”: comprueba que el job termina en verde y que en los logs aparece el paso “Ejecutar actualizar-vps-docker.sh en servidor”.

---

## Resumen rápido

| Paso | Qué hacer |
|------|-----------|
| 1 | Conectarte por SSH al VPS |
| 2 | Ir a APP_DIR; clonar repo o `git pull` si ya existe |
| 3 | Instalar Docker (y Docker Compose) si no está |
| 4 | `cp .env.docker.example .env` y rellenar variables |
| 5 | Subir `backend\data\sicurvpsbackup` al VPS (scp) como `backups/sicurvpsbackup.sql` |
| 6 | `docker compose up -d db redis` |
| 7 | `./scripts/backup/restore-backup-en-docker.sh ./backups/sicurvpsbackup.sql` |
| 8 | `docker compose up -d` |
| 9 | `chmod +x scripts/deploy/actualizar-vps-docker.sh` |
| 10 | Comprobar health, script de verificación y navegador |
| 11 | Push a main y revisar GitHub Actions |

Documentación detallada: [PASO-A-PASO-OPCION-B-DOCKER](PASO-A-PASO-OPCION-B-DOCKER.md).

**Repaso desde cero (verificar que todo está bien):** [REPASO-DESDE-CERO-OPCION-B.md](REPASO-DESDE-CERO-OPCION-B.md).
