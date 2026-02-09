# Paso a paso: Opción B (Docker en producción) – Sin saltarse nada

Lista numerada para seguir en orden. Marca cada paso cuando lo termines.

**Contexto:** Repo hermoso92/dobackv2, VPS srv844849.hstgr.cloud, environment en GitHub **srv844849.hstgr.cloud**. Al final, cada push a `main` ejecutará en el VPS `actualizar-vps-docker.sh` (git pull + docker compose build + up).

**Resumen de responsabilidades:** [Lo que ya está hecho en el repo y lo que te toca a ti](LO-QUE-YA-ESTA-HECHO-Y-LO-QUE-TE-TOCA-A-TI.md).

---

## Fase 0: Comprobar lo que ya está hecho en el repo (no tienes que hacer nada)

- [x] **0.1** En el repo: `deploy.yml` usa `environment: name: srv844849.hstgr.cloud` y ejecuta por SSH el script `actualizar-vps-docker.sh` (no PM2 ni Apache).
- [x] **0.2** En el repo: existe `scripts/deploy/actualizar-vps-docker.sh` y la documentación en `docs/00-INICIO/OPCION-B-PRODUCCION-DOCKER.md`.

Si acabas de hacer merge/pull de estos cambios, pasa a la Fase 1.

---

## Fase 1: GitHub – Environment y secrets

Hazlo desde el navegador en GitHub.

- [ ] **1.1** Ir a: **https://github.com/hermoso92/dobackv2/settings/environments**
- [ ] **1.2** Comprobar que existe el environment **srv844849.hstgr.cloud** (si no, crearlo con ese nombre).
- [ ] **1.3** Entrar en **srv844849.hstgr.cloud** y verificar que tienen valor (no hace falta que los muestres):
  - **SSH_PRIVATE_KEY** (clave privada completa, con BEGIN/END)
  - **SSH_HOST** (ej. `srv844849.hstgr.cloud` o la IP)
  - **SSH_USER** (ej. `root`)
  - **APP_DIR** (ej. `/root/dobacksoft`)
  - **PRODUCTION_API_URL** (URL pública del API, ej. `https://srv844849.hstgr.cloud/api` o `http://srv844849.hstgr.cloud:9998`)
  - Opcionales pero útiles: **SSH_PORT** (22 si no lo pones), **BACKEND_URL**, **FRONTEND_URL** (para los health checks del workflow).

Si falta alguno, añadirlo en **Environment secrets** (no en Repository secrets).

---

## Fase 2: Backup de la base de datos actual del VPS

Tienes que sacar un backup **antes** de cambiar nada en el servidor. Elige **una** de las dos opciones.

### Opción A – Desde Windows (si tienes acceso al VPS por red/VPN)

- [ ] **2.A.1** En tu PC, en la raíz del proyecto, crear o editar un `.env` **temporal** que tenga una única línea con la `DATABASE_URL` del **servidor** (la misma que usa hoy el backend en el VPS), por ejemplo:
  - `DATABASE_URL=postgresql://usuario:contraseña@srv844849.hstgr.cloud:5432/dobacksoft`
  - (Ajusta usuario, contraseña, host, puerto y nombre de BD según tu `.env` actual en el VPS.)
- [ ] **2.A.2** En PowerShell, desde la **raíz del proyecto**:
  ```powershell
  .\scripts\backup\backup-bbdd-desde-windows.ps1 -Comprimir
  ```
- [ ] **2.A.3** Comprobar que se ha creado un archivo en `.\backups\` (ej. `dobacksoft_backup_YYYYMMDD_HHMMSS.sql.gz`) y que tiene tamaño > 0.
- [ ] **2.A.4** Guardar una copia de ese archivo en un sitio seguro (otra carpeta, otro disco o subirlo a un sitio privado). Este archivo lo usarás en el VPS en el paso **5.4**.

### Opción B – Desde el propio VPS (por SSH)

- [ ] **2.B.1** Conectarte al VPS por SSH (ej. `ssh root@srv844849.hstgr.cloud`).
- [ ] **2.B.2** Ir al directorio donde está hoy el backend (ej. `APP_DIR` = `/root/dobacksoft`) y localizar el `.env` del backend (p. ej. `backend/.env` o `.env` en la raíz). Anotar el valor de **DATABASE_URL** (host, puerto, usuario, contraseña, nombre de BD).
- [ ] **2.B.3** Hacer el dump con `pg_dump`. Ejemplo (ajusta usuario, BD y ruta):
  ```bash
  pg_dump -U postgres -d dobacksoft -F p > /root/dobacksoft_backup_$(date +%Y%m%d_%H%M%S).sql
  ```
  O comprimido:
  ```bash
  pg_dump -U postgres -d dobacksoft -F p | gzip > /root/dobacksoft_backup_$(date +%Y%m%d_%H%M%S).sql.gz
  ```
- [ ] **2.B.4** Comprobar que el archivo existe y tiene tamaño > 0 (ej. `ls -la /root/dobacksoft_backup_*.sql.gz`). Anotar la ruta completa; la usarás en el paso **5.4**.

---

## Fase 3: Conectarte al VPS y decidir ruta del proyecto

- [ ] **3.1** Abrir una terminal y conectarte por SSH al VPS, por ejemplo:
  ```bash
  ssh root@srv844849.hstgr.cloud
  ```
  (O con `-p PUERTO` si usas otro puerto.)
- [ ] **3.2** Decidir la ruta del proyecto. Debe ser **exactamente** la que tienes en el secret **APP_DIR** (ej. `/root/dobacksoft`). Si ya tienes el código en otra ruta, anótala; si no tienes código aún, usarás `/root/dobacksoft` en los siguientes pasos.
- [ ] **3.3** Si **aún no** tienes el repo clonado en el VPS en esa ruta:
  ```bash
  cd /root
  git clone https://github.com/hermoso92/dobackv2.git dobacksoft
  cd dobacksoft
  ```
  Si **ya** tienes el código (por ejemplo de un deploy anterior con PM2), ir a esa carpeta:
  ```bash
  cd $APP_DIR
  ```
  (Sustituye por la ruta real si no tienes la variable APP_DIR definida, ej. `cd /root/dobacksoft`.)

---

## Fase 4: Instalar Docker y Docker Compose en el VPS

Todo en el VPS, en la misma sesión SSH.

- [ ] **4.1** Comprobar si Docker ya está instalado:
  ```bash
  docker --version
  docker compose version
  ```
  Si ambos muestran versión, pasar al **paso 4.5**. Si no, seguir con 4.2.

- [ ] **4.2** Instalar Docker (Ubuntu/Debian) – ejecutar cada bloque en orden:
  ```bash
  sudo apt-get update
  sudo apt-get install -y ca-certificates curl
  sudo install -m 0755 -d /etc/apt/keyrings
  sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  sudo chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${VERSION_CODENAME:-$VERSION_ID}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
  sudo apt-get update
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  ```
  (Si tu VPS es Debian en lugar de Ubuntu, en la documentación oficial de Docker puedes elegir “Debian” y copiar los comandos equivalentes.)
- [ ] **4.3** Arrancar Docker y activarlo al inicio:
  ```bash
  sudo systemctl start docker
  sudo systemctl enable docker
  ```
- [ ] **4.4** (Opcional) Permitir usar Docker sin `sudo` para el usuario actual:
  ```bash
  sudo usermod -aG docker $USER
  ```
  Luego **cerrar sesión SSH y volver a entrar** para que el grupo tenga efecto. Si trabajas siempre como `root`, no es necesario.
- [ ] **4.5** Verificar de nuevo:
  ```bash
  docker --version
  docker compose version
  ```

---

## Fase 5: Configurar el proyecto y la base de datos en el VPS

Seguir en el VPS, dentro de la carpeta del proyecto (APP_DIR).

- [ ] **5.1** Ir a la raíz del proyecto:
  ```bash
  cd /root/dobacksoft
  ```
  (O la ruta que corresponda a tu APP_DIR.)
- [ ] **5.2** Crear `.env` desde el ejemplo:
  ```bash
  cp .env.docker.example .env
  nano .env
  ```
  Rellenar al menos (y guardar con Ctrl+O, Enter, Ctrl+X):
  - **POSTGRES_PASSWORD** – contraseña segura para Postgres (la misma que usarás en DATABASE_URL si la defines).
  - **JWT_SECRET** – una cadena larga y aleatoria.
  - **JWT_REFRESH_SECRET** – otra cadena larga (o la misma que JWT_SECRET si quieres).
  - **CORS_ORIGIN** – URL pública del frontend, ej. `https://srv844849.hstgr.cloud` o `http://srv844849.hstgr.cloud:5174`.
  - **FRONTEND_URL** – la misma URL pública del frontend.

  Para **producción con Docker** (stack completo), el backend ya recibe DATABASE_URL y REDIS_URL internos. Si quieres escribirlos en `.env`:
  - `DATABASE_URL=postgresql://postgres:TU_POSTGRES_PASSWORD@db:5432/dobacksoft`
  - `REDIS_URL=redis://redis:6379`
- [ ] **5.3** Levantar **solo** la base de datos y Redis:
  ```bash
  docker compose up -d db redis
  ```
  Esperar unos segundos y comprobar que los contenedores están en ejecución:
  ```bash
  docker compose ps
  ```
- [ ] **5.4** Restaurar el backup en el contenedor `db`.

  **Si el backup está en el VPS** (ej. en `/root/dobacksoft_backup_20260209_120000.sql.gz`):
  ```bash
  cd /root/dobacksoft
  chmod +x scripts/backup/restore-backup-en-docker.sh
  ./scripts/backup/restore-backup-en-docker.sh /root/dobacksoft_backup_YYYYMMDD_HHMMSS.sql.gz
  ```
  (Sustituye el nombre del archivo por el tuyo.)

  **Si el backup está en tu Windows**, primero subirlo al VPS (desde PowerShell en tu PC):
  ```powershell
  scp .\backups\dobacksoft_backup_YYYYMMDD_HHMMSS.sql.gz root@srv844849.hstgr.cloud:/root/dobacksoft/backups/
  ```
  Luego en el VPS:
  ```bash
  cd /root/dobacksoft
  mkdir -p backups
  # (si no subiste a backups/ con scp, mueve el archivo a ./backups/)
  chmod +x scripts/backup/restore-backup-en-docker.sh
  ./scripts/backup/restore-backup-en-docker.sh ./backups/dobacksoft_backup_YYYYMMDD_HHMMSS.sql.gz
  ```
- [ ] **5.5** Levantar **todo** el stack (backend aplicará migraciones al arrancar):
  ```bash
  docker compose up -d
  ```
- [ ] **5.6** Dar permisos de ejecución al script de actualización:
  ```bash
  chmod +x scripts/deploy/actualizar-vps-docker.sh
  ```

---

## Fase 6: Comprobar que todo funciona

- [ ] **6.1** En el VPS, ejecutar el script de verificación (opcional pero recomendado):
  ```bash
  chmod +x scripts/deploy/verificar-vps-docker.sh
  ./scripts/deploy/verificar-vps-docker.sh
  ```
  Debe mostrar Docker, .env, contenedores y health del backend.
- [ ] **6.2** Health del backend a mano:
  ```bash
  curl -s http://localhost:9998/api/health
  ```
  Deberías ver una respuesta JSON (ej. `{"status":"ok",...}`).
- [ ] **6.3** Desde tu navegador, abrir la URL pública del frontend (ej. `http://srv844849.hstgr.cloud:5174` o la que tengas con Nginx en el puerto 80). Hacer login y una prueba rápida (p. ej. subir un archivo o ver datos).
- [ ] **6.4** Ver logs del backend si algo falla:
  ```bash
  docker compose logs -f backend
  ```
  (Ctrl+C para salir.)

---

## Fase 7: (Opcional) Proxy Nginx en el host (puerto 80/443)

Si quieres que la app se sirva por el puerto 80 (o 443) en lugar de 5174 y 9998:

- [ ] **7.1** Instalar Nginx en el VPS si no está:
  ```bash
  sudo apt-get install -y nginx
  ```
- [ ] **7.2** Crear un virtual host que haga proxy a los contenedores (ej. frontend en 5174 y backend en 9998). Ejemplo de configuración (ajusta nombres y rutas):
  - `http(s)://srv844849.hstgr.cloud/` → proxy a `http://127.0.0.1:5174`
  - `http(s)://srv844849.hstgr.cloud/api` → proxy a `http://127.0.0.1:9998`
- [ ] **7.3** Activar el sitio y recargar Nginx. Ajustar **CORS_ORIGIN** y **FRONTEND_URL** en el `.env` del proyecto si cambias las URLs públicas.

(Si no haces esta fase, la app sigue siendo accesible por `:5174` y `:9998`; asegúrate de que el firewall permita esos puertos.)

---

## Fase 8: (Opcional) Ingesta automática – carpeta de datos

Si el backend usa **INGESTION_DATA_FOLDER** para leer archivos de una carpeta del servidor:

- [ ] **8.1** Crear la carpeta en el VPS, ej. `/root/dobacksoft/datos-ingesta`.
- [ ] **8.2** En `docker-compose.yml`, en el servicio `backend`, añadir un volumen, por ejemplo:
  ```yaml
  volumes:
    - /root/dobacksoft/datos-ingesta:/data/ingestion
  ```
- [ ] **8.3** En el `.env` del proyecto: `INGESTION_DATA_FOLDER=/data/ingestion`.
- [ ] **8.4** Reiniciar el backend: `docker compose up -d backend`.

---

## Fase 9: Probar el deploy automático (push a main)

- [ ] **9.1** En tu PC, hacer un cambio pequeño en el repo (ej. un comentario en un archivo) y hacer push a la rama `main`:
  ```bash
  git add .
  git commit -m "chore: probar deploy Opción B"
  git push origin main
  ```
- [ ] **9.2** En GitHub: **Actions** → workflow **Deploy to Production**. Debe ejecutarse y el job de deploy debe conectarse por SSH al VPS y ejecutar `actualizar-vps-docker.sh` (ver logs del paso “Ejecutar actualizar-vps-docker.sh en servidor”).
- [ ] **9.3** Si el workflow termina en verde, volver a abrir la app en el navegador y comprobar que todo sigue funcionando.

---

## Resumen de comprobaciones finales

| Comprobación | Dónde |
|--------------|--------|
| Environment **srv844849.hstgr.cloud** con todos los secrets | GitHub → Settings → Environments |
| Backup de la BD guardado en sitio seguro | Tu PC o VPS |
| Docker y Docker Compose instalados en el VPS | `docker --version` y `docker compose version` |
| Código en **APP_DIR** (ej. `/root/dobacksoft`) | `cd $APP_DIR && git status` |
| `.env` en la raíz con POSTGRES_PASSWORD, JWT_*, CORS_ORIGIN, FRONTEND_URL | `cat .env` (sin mostrar en público) |
| Backup restaurado en el contenedor `db` | `docker compose exec db psql -U postgres -d dobacksoft -c "\dt"` (listar tablas) |
| Stack levantado | `docker compose ps` (db, redis, backend, frontend “Up”) |
| Health del backend | `curl -s http://localhost:9998/api/health` |
| Login y uso normal en el navegador | URL pública del frontend |
| Script de actualización con permisos | `ls -la scripts/deploy/actualizar-vps-docker.sh` (debe ser ejecutable) |
| Verificación rápida en el VPS | `./scripts/deploy/verificar-vps-docker.sh` |
| Deploy automático tras push a main | GitHub Actions → último run en verde |

Si algún paso falla, no sigas al siguiente; revisa el mensaje de error y la documentación en `docs/00-INICIO/OPCION-B-PRODUCCION-DOCKER.md` y `docs/INFRAESTRUCTURA/BACKUP-RESTAURACION-BD.md`.
