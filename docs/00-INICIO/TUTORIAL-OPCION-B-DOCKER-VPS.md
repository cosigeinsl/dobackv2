# Tutorial: Opción B (Docker en el VPS) – Paso a paso explicado

Este tutorial te lleva de principio a fin para tener **todo el stack en Docker** en tu VPS (srv844849.hstgr.cloud) y que cada **push a main** actualice el servidor automáticamente.

Puedes conectarte al VPS por **SSH** o por **VNC**; en ambos casos usarás una **terminal** para ejecutar comandos. Con VNC, abres la terminal en el escritorio del servidor.

---

## Qué vamos a conseguir

- **Antes:** En el VPS había (o hay) PM2, Apache/Nginx, Postgres y Redis instalados a mano.
- **Después:** Todo corre en **Docker** (base de datos, Redis, backend y frontend). Un solo comando en el VPS (`./scripts/deploy/actualizar-vps-docker.sh`) o un **push a main** en GitHub actualiza todo.

**Tiempo estimado:** 30–60 minutos la primera vez (según si Docker ya está instalado y la velocidad de subida del backup).

---

## Lo que ya tienes hecho (no hace falta repetirlo)

- Environment en GitHub **srv844849.hstgr.cloud** con los secrets configurados.
- Backup de la base de datos del VPS guardado en tu PC: `backend\data\sicurvpsbackup`.
- Repo con el deploy en modo Opción B (script `actualizar-vps-docker.sh` y workflow que lo ejecuta por SSH).

---

## Paso 1 – Conectarte al VPS

### Objetivo
Entrar en el servidor para ejecutar el resto de pasos en una terminal.

### Opción A – Por SSH

1. Abre **PowerShell** (o tu cliente SSH en Windows).
2. Escribe (ajusta usuario si no es `root`):
   ```bash
   ssh root@srv844849.hstgr.cloud
   ```
3. Si te pide confirmar la huella del servidor, escribe `yes` y pulsa Enter.
4. Introduce la contraseña de `root` (o la clave que uses). No se verá mientras escribes; es normal.
5. Cuando veas un prompt como `root@nombre-del-servidor:~#`, ya estás dentro del VPS.

**Qué verás:** Una línea de bienvenida y el prompt. A partir de aquí todos los comandos se escriben en esta sesión.

### Opción B – Por VNC

1. Abre tu **cliente VNC** (por ejemplo RealVNC, TigerVNC o el que use tu proveedor).
2. Conéctate al VPS con la IP o dominio y el puerto VNC que tengas configurado (ej. 5901).
3. Introduce usuario y contraseña si te los pide.
4. Verás el **escritorio** del servidor (Linux).
5. Abre una **terminal** (búsqueda de “Terminal” o clic derecho en el escritorio → Terminal). A partir de aquí, los comandos del tutorial se ejecutan en esa terminal.

**Consejo:** Con VNC puedes tener varias ventanas abiertas (terminal, navegador en el VPS, etc.). Para este tutorial solo necesitas una terminal.

---

## Paso 2 – Llegar a la carpeta del proyecto y tener el código

### Objetivo
Tener el código del repo en la ruta que usa el deploy (por ejemplo `/root/dobacksoft`). Es la misma ruta que tienes en el secret **APP_DIR** en GitHub.

### Qué hacer

**Si en el VPS aún no tienes el proyecto clonado:**

```bash
cd /root
git clone https://github.com/hermoso92/dobackv2.git dobacksoft
cd dobacksoft
```

**Qué verás:** Mensajes de clonado (“Cloning into 'dobacksoft'...”) y al terminar volverás al prompt en `/root/dobacksoft`.

**Si ya tenías el proyecto (por un deploy anterior):**

```bash
cd /root/dobacksoft
git pull origin main
```

**Qué verás:** “Already up to date” o una lista de archivos actualizados. Así te aseguras de tener la última versión (con los scripts de Docker y el paso a paso).

**Comprobar:** Ejecuta `ls` y deberías ver `docker-compose.yml`, `backend`, `frontend`, `scripts`, etc.

---

## Paso 3 – Instalar Docker (si no está instalado)

### Objetivo
Tener Docker y Docker Compose en el VPS para poder levantar los contenedores.

### 3.1 Comprobar si ya está

En la terminal del VPS:

```bash
docker --version
docker compose version
```

**Qué verás si ya está:** Algo como “Docker version 24.x” y “Docker Compose version v2.x”. En ese caso **salta al Paso 4**.

**Qué verás si no está:** “command not found” o similar. Sigue con 3.2.

### 3.2 Instalar Docker (Ubuntu/Debian)

Copia y pega cada bloque en la terminal (puedes pegar varios a la vez). Espera a que termine cada uno antes de pasar al siguiente.

**Actualizar paquetes e instalar dependencias:**

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl
```

**Añadir el repositorio oficial de Docker:**

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${VERSION_CODENAME:-$VERSION_ID}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
```

**Instalar Docker y Docker Compose:**

```bash
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

**Arrancar Docker y dejarlo activo al iniciar el servidor:**

```bash
sudo systemctl start docker
sudo systemctl enable docker
```

**Comprobar de nuevo:**

```bash
docker --version
docker compose version
```

**Qué verás:** Versiones de Docker y Docker Compose. Si algo falla (por ejemplo “Package docker-ce not found”), tu distribución puede ser Debian u otra; en la [documentación oficial de Docker](https://docs.docker.com/engine/install/) puedes elegir tu sistema y copiar los comandos equivalentes.

---

## Paso 4 – Crear y editar el archivo .env

### Objetivo
Configurar contraseñas y URLs que usarán los contenedores (base de datos, JWT, frontend público).

### 4.1 Crear .env desde la plantilla

En la terminal del VPS, dentro del proyecto:

```bash
cd /root/dobacksoft
cp .env.docker.example .env
```

### 4.2 Abrir el .env con el editor

```bash
nano .env
```

**Qué verás:** Se abre el archivo en la terminal. Verás líneas como `POSTGRES_PASSWORD=...`, `JWT_SECRET=...`, etc.

### 4.3 Rellenar las variables mínimas

Edita (con el teclado) estas líneas. **No dejes los valores de ejemplo en producción.**

| Variable | Qué poner (ejemplo) |
|----------|----------------------|
| **POSTGRES_PASSWORD** | Una contraseña segura solo para Postgres (ej. una frase larga o generada). |
| **JWT_SECRET** | Una cadena larga y aleatoria (puedes generar una con un generador online o una frase muy larga). |
| **JWT_REFRESH_SECRET** | Otra cadena similar, o la misma que JWT_SECRET si quieres simplificar. |
| **CORS_ORIGIN** | La URL pública por la que entras al frontend, ej. `https://srv844849.hstgr.cloud` o `http://srv844849.hstgr.cloud:5174`. |
| **FRONTEND_URL** | La misma URL que CORS_ORIGIN. |

No hace falta tocar `DATABASE_URL` ni `REDIS_URL` para Docker: el `docker-compose.yml` ya les pasa los valores correctos a los contenedores.

### 4.4 Guardar y salir de nano

- **Guardar:** `Ctrl+O`, luego Enter.
- **Salir:** `Ctrl+X`.

**Qué verás:** Vuelves al prompt. Puedes comprobar que el archivo existe con `ls -la .env`.

---

## Paso 5 – Subir el backup de la base de datos al VPS

### Objetivo
Tener el archivo de backup del VPS (que está en tu PC en `backend\data\sicurvpsbackup`) dentro del VPS para poder restaurarlo en el contenedor de Postgres.

### 5.1 Crear la carpeta de backups en el VPS

En la **terminal del VPS**:

```bash
mkdir -p /root/dobacksoft/backups
```

### 5.2 Subir el archivo desde tu PC

Abre **PowerShell en tu Windows** (no en el VPS). El archivo está en tu proyecto; la ruta de destino en el VPS es `/root/dobacksoft/backups/`. Puedes subirlo con el nombre `sicurvpsbackup.sql` para que el script de restauración lo reconozca bien.

Ejecuta en tu PC (ajusta la ruta de tu proyecto si es distinta):

```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
scp backend\data\sicurvpsbackup root@srv844849.hstgr.cloud:/root/dobacksoft/backups/sicurvpsbackup.sql
```

**Qué verás:** Pedirá la contraseña de `root` (o usará tu clave SSH si la tienes configurada). Verás una barra de progreso; el archivo es grande (~10 GB), puede tardar varios minutos.

**Si no tienes `scp` en Windows:** Puedes usar **FileZilla** (o otro cliente SFTP): conéctate al VPS por SFTP con el mismo usuario y sube `backend\data\sicurvpsbackup` a `/root/dobacksoft/backups/`. Luego en el VPS puedes renombrarlo a `sicurvpsbackup.sql` con:  
`mv /root/dobacksoft/backups/sicurvpsbackup /root/dobacksoft/backups/sicurvpsbackup.sql`

### 5.3 Comprobar en el VPS que el archivo llegó

En la **terminal del VPS**:

```bash
ls -lh /root/dobacksoft/backups/
```

**Qué verás:** Un archivo de unos 10G (sicurvpsbackup o sicurvpsbackup.sql). Si lo subiste sin extensión, en el siguiente paso usa `./backups/sicurvpsbackup`; si lo renombraste a `.sql`, usa `./backups/sicurvpsbackup.sql`.

---

## Paso 6 – Levantar solo base de datos y Redis

### Objetivo
Arrancar los contenedores de Postgres y Redis para poder restaurar el backup en la base de datos vacía.

En la terminal del VPS:

```bash
cd /root/dobacksoft
docker compose up -d db redis
```

**Qué verás:** Mensajes de “Pulling” (solo la primera vez) y “Creating container” / “Started”. Al final algo como “Container dobacksoft-db  Started” y “Container dobacksoft-redis  Started”.

Comprueba:

```bash
docker compose ps
```

**Qué verás:** Una tabla con los contenedores `dobacksoft-db` y `dobacksoft-redis` en estado “Up”. Si alguno sale “Exit” o “Restarting”, revisa con `docker compose logs db` o `docker compose logs redis`.

---

## Paso 7 – Restaurar el backup en la base de datos

### Objetivo
Volcar el contenido del archivo SQL del VPS dentro del Postgres que corre en Docker.

En la terminal del VPS (ajusta el nombre del archivo si usaste otro):

```bash
cd /root/dobacksoft
chmod +x scripts/backup/restore-backup-en-docker.sh
./scripts/backup/restore-backup-en-docker.sh ./backups/sicurvpsbackup.sql
```

Si el archivo en el VPS se llama solo `sicurvpsbackup` (sin .sql):

```bash
./scripts/backup/restore-backup-en-docker.sh ./backups/sicurvpsbackup
```

**Qué verás:** El script detecta el contenedor `db` y ejecuta la restauración. Puede tardar varios minutos (el archivo es grande). Al terminar bien no debería haber errores en rojo.

**Si falla “database does not exist”:** El script puede crear la BD; si no, créala a mano y vuelve a ejecutar:

```bash
docker compose exec db psql -U postgres -c "CREATE DATABASE dobacksoft;"
./scripts/backup/restore-backup-en-docker.sh ./backups/sicurvpsbackup.sql
```

---

## Paso 8 – Levantar todo el stack (backend y frontend)

### Objetivo
Arrancar backend y frontend en Docker. El backend, al iniciar, ejecutará las migraciones de Prisma y creará las tablas que falten respecto a tu base local.

En la terminal del VPS:

```bash
cd /root/dobacksoft
docker compose up -d
```

**Qué verás:** Se construirán las imágenes del backend y frontend (la primera vez tarda más) y se levantarán los contenedores. Verás “Started dobacksoft-backend” y “Started dobacksoft-frontend”.

**Consejo:** Si el backend tarda en pasar a “healthy”, es normal. Puedes seguir con el paso 9 y 10; si el health falla al principio, espera 1–2 minutos y vuelve a probar `curl` o el script de verificación.

---

## Paso 9 – Dar permisos al script de actualización

### Objetivo
Dejar listo el script que usará el deploy automático (y tú manualmente) para actualizar el VPS.

En la terminal del VPS:

```bash
chmod +x scripts/deploy/actualizar-vps-docker.sh
```

**Qué verás:** No suele mostrar nada; el comando solo cambia permisos. Puedes comprobar con `ls -l scripts/deploy/actualizar-vps-docker.sh` y debería aparecer la “x” de ejecución.

---

## Paso 10 – Comprobar que todo funciona

### 10.1 Health del backend

En la terminal del VPS:

```bash
curl -s http://localhost:9998/api/health
```

**Qué verás:** Una respuesta en JSON, por ejemplo `{"status":"ok",...}`. Si no responde, espera un poco (el backend puede estar arrancando) o revisa logs: `docker compose logs -f backend` (Ctrl+C para salir).

### 10.2 Script de verificación

En la terminal del VPS:

```bash
cd /root/dobacksoft
./scripts/deploy/verificar-vps-docker.sh
```

**Qué verás:** Comprueba Docker, .env, contenedores y health. Deberías ver líneas en verde (✅). Cualquier ❌ indica qué revisar.

### 10.3 Probar en el navegador

Abre en tu PC la URL pública del frontend, por ejemplo:

- `http://srv844849.hstgr.cloud:5174`  
o la que uses si tienes dominio/Nginx.

**Qué hacer:** Inicia sesión y haz una prueba rápida (por ejemplo ver el panel, una sesión o un informe). Si carga y ves datos, el flujo está bien.

### 10.4 Si algo falla – Ver logs del backend

En la terminal del VPS:

```bash
docker compose logs -f backend
```

**Qué verás:** Logs en tiempo real. Busca líneas en rojo (ERROR). Ctrl+C para salir.

---

## Paso 11 – Probar el deploy automático (push a main)

### Objetivo
Confirmar que, al hacer push a `main`, GitHub Actions ejecuta el script en el VPS y actualiza la aplicación.

### 11.1 Hacer un cambio pequeño en tu PC

En tu carpeta del proyecto en Windows, edita cualquier archivo (por ejemplo un comentario en un .ts o .md), guarda.

### 11.2 Subir a GitHub

En PowerShell (o Git Bash) en tu PC:

```bash
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
git add .
git commit -m "chore: probar deploy Opción B"
git push origin main
```

### 11.3 Revisar GitHub Actions

1. Entra en **https://github.com/hermoso92/dobackv2**
2. Pestaña **Actions**
3. Abre el último workflow “Deploy to Production” (el que se habrá disparado por el push)
4. Revisa que el job **Build** y luego el job **Deploy** terminen en verde (✓)
5. Dentro del job Deploy, abre el paso **“Ejecutar actualizar-vps-docker.sh en servidor”** y comprueba que los logs muestran `git pull`, build y `docker compose up` sin errores.

**Qué verás:** Si todo va bien, el workflow termina en verde y en el VPS la app queda actualizada con tu último commit.

---

## Resumen del tutorial

| Paso | Dónde | Acción |
|------|--------|--------|
| 1 | PC / VPS | Conectarte por SSH o VNC y abrir una terminal en el VPS |
| 2 | VPS | Ir a `/root/dobacksoft`; clonar el repo o hacer `git pull` |
| 3 | VPS | Comprobar Docker; si no está, instalar con los comandos del tutorial |
| 4 | VPS | `cp .env.docker.example .env` y editar con `nano .env` (contraseñas y URLs) |
| 5 | PC + VPS | Crear `backups` en el VPS; desde PC subir `backend\data\sicurvpsbackup` con `scp` o FileZilla |
| 6 | VPS | `docker compose up -d db redis` |
| 7 | VPS | `./scripts/backup/restore-backup-en-docker.sh ./backups/sicurvpsbackup.sql` |
| 8 | VPS | `docker compose up -d` |
| 9 | VPS | `chmod +x scripts/deploy/actualizar-vps-docker.sh` |
| 10 | VPS + navegador | Comprobar health, script de verificación y login en el frontend |
| 11 | PC + GitHub | Push a main y revisar Actions |

---

## Documentos relacionados

- **Lista corta (solo pasos):** [QUE-HACER-PASO-A-PASO](QUE-HACER-PASO-A-PASO.md)
- **Pasos detallados con más opciones:** [PASO-A-PASO-OPCION-B-DOCKER](PASO-A-PASO-OPCION-B-DOCKER.md)
- **Qué está hecho en el repo y qué te toca a ti:** [LO-QUE-YA-ESTA-HECHO-Y-LO-QUE-TE-TOCA-A-TI](LO-QUE-YA-ESTA-HECHO-Y-LO-QUE-TE-TOCA-A-TI.md)
