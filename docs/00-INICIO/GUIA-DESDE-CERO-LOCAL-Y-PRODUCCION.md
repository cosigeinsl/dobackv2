# Guía desde cero: local, producción, Redis, migraciones y datos

Explicación muy básica para tener claro qué tienes ahora, qué hace cada cosa y qué hacer hoy.

**Si vas a montar producción con Docker (Opción B) desde cero:** usa la lista numerada [PASO-A-PASO-OPCION-B-DOCKER](PASO-A-PASO-OPCION-B-DOCKER.md) y el resumen [Lo que ya está hecho en el repo y lo que te toca a ti](LO-QUE-YA-ESTA-HECHO-Y-LO-QUE-TE-TOCA-A-TI.md).

---

## Tu objetivo: un solo comando (o una acción) para actualizar todo en el VPS

Quieres que, cuando cambies código, BD, backend o frontend, **con un comando o una acción** se actualice todo en el VPS (incluido Redis y que quede todo bien).

**La forma que te lo da es: tener todo en Docker en el VPS** (Postgres, Redis, backend y frontend con `docker-compose.yml`). Entonces:

- **Cada vez que quieras actualizar:** te conectas por SSH al VPS y ejecutas el script **`./scripts/deploy/actualizar-vps-docker.sh`** (o, desde Windows, un comando que haga SSH y ejecute ese script).
- Ese script hace: `git pull` → `docker compose build --no-cache backend frontend` → `docker compose up -d`.
- Las **migraciones** se aplican solas al arrancar el contenedor del backend (está en el `command` del `docker-compose.yml`).
- **Redis** ya está en el mismo Docker Compose; no tienes que instalarlo a mano.

Así, mañana o cualquier día: un solo comando en el VPS (o desde tu PC vía SSH) y todo queda actualizado.

---

## Plan para hoy: traspaso local → producción + Redis + “un comando” para siempre

1. **Backup de la BD de producción**  
   Antes de tocar nada en el servidor, haz un backup (script de backup con `DATABASE_URL` al VPS por VPN, o `pg_dump` en el propio VPS). Guárdalo en un sitio seguro.

2. **En el VPS: tener Docker y el proyecto**  
   - Si aún no tienes Docker en el VPS: instalar Docker y Docker Compose (ver [INSTALACION-LOCAL-DOCKER](INFRAESTRUCTURA/INSTALACION-LOCAL-DOCKER.md) o la sección Docker de [DESPLIEGUE_WINDOWS_A_UBUNTU_VPS](INFRAESTRUCTURA/DESPLIEGUE_WINDOWS_A_UBUNTU_VPS.md)).
   - Clonar el repo en el VPS (o hacer `git pull` si ya está clonado) en la carpeta que uses (p. ej. `/home/deploy/dobacksoft`).

3. **Configurar `.env` en el VPS**  
   En la raíz del proyecto en el VPS, copiar `.env.docker.example` a `.env` y rellenar al menos: `POSTGRES_PASSWORD`, `JWT_SECRET`, `CORS_ORIGIN` (o `FRONTEND_URL`) con la URL de tu dominio o IP. Redis no requiere variables extra; el backend usa `REDIS_URL=redis://redis:6379` dentro de Docker.

4. **Primera vez: BD y datos**  
   - **Si quieres conservar la BD actual de producción:** levantar solo los contenedores de BD y Redis (`docker compose up -d db redis`), restaurar el backup en el contenedor `db` (script `restore-backup-en-docker.sh` o equivalente desde el VPS), y luego levantar el resto (`docker compose up -d`).
   - **Si empiezas de cero:** `docker compose up -d`; las migraciones se aplican al arrancar el backend y la BD queda vacía.

5. **Dejar listo el “un comando”**  
   - En el VPS, dar permisos de ejecución al script:  
     `chmod +x scripts/deploy/actualizar-vps-docker.sh`  
   - A partir de ahora, para actualizar todo (código, migraciones, backend, frontend, Redis ya incluido):  
     `cd /ruta/al/proyecto && ./scripts/deploy/actualizar-vps-docker.sh`  
   - Opcional: desde tu PC (Windows) puedes crear un script o comando que haga `ssh usuario@tu-vps "cd /ruta/al/proyecto && ./scripts/deploy/actualizar-vps-docker.sh"` y así “un solo clic” o “un solo comando” desde tu máquina.

6. **Comprobar**  
   Tras el primer despliegue: abrir la URL del frontend, hacer login y probar una subida/ingesta. Revisar `docker compose logs backend` si algo falla.

**Un comando desde tu PC (Windows):**  
Si quieres actualizar el VPS sin abrir una sesión SSH a mano, desde PowerShell puedes ejecutar (ajustando usuario, IP y ruta):  
`ssh usuario@IP_VPS "cd /home/deploy/dobacksoft && ./scripts/deploy/actualizar-vps-docker.sh"`  
Así, “un comando” desde tu máquina actualiza todo en el VPS.

Si hoy en el VPS **no** tienes Docker y tienes PM2 + Nginx + Postgres instalados a mano, tienes dos caminos: **(A)** Migrar a Docker en el VPS (un día de trabajo, pero luego “un comando”) o **(B)** Seguir con PM2 y usar el script `scripts/utils/deploy-server.sh.example` (o similar) para actualizar; en ese caso tendrías que instalar Redis en el servidor y añadirlo al arranque. La opción **(A)** es la que cumple tu objetivo de “un comando actualiza todo”.

---

## Resumen rápido: recomendación y opciones

### Lo que te recomiendo hacer (en orden)

1. **Local (tu PC)**  
   - Levantar solo **Postgres + Redis** en Docker:  
     `docker compose -f docker-compose.dev.yml up -d`  
   - En la raíz del proyecto, en `.env`, tener al menos:  
     `DATABASE_URL=postgresql://postgres:TU_PASSWORD@localhost:5432/dobacksoft` y `REDIS_URL=redis://localhost:6379`.  
   - Arrancar app: `.\iniciar.ps1`.  
   Así trabajas con el mismo esquema que en producción (Postgres + Redis) y evitas sorpresas.

2. **Antes de tocar producción**  
   - Hacer **un backup de la base de datos de producción** (script de backup con `DATABASE_URL` apuntando al servidor por VPN, o `pg_dump` en el servidor).  
   - Guardarlo en un sitio seguro (por ejemplo `backups\` en tu PC).

3. **Actualizar producción (Ubuntu)**  
   - Si en el servidor usas **Docker** (db + redis + backend + frontend):  
     `git pull` → `docker compose build --no-cache backend` → `docker compose up -d`.  
     Las migraciones se aplican solas al arrancar el backend.  
   - Si en el servidor **no** usas Docker (PM2, Nginx, etc.):  
     `git pull` → en la carpeta del backend: `npm ci`, `npx prisma generate --schema=../prisma/schema.prisma`, `npx prisma migrate deploy --schema=../prisma/schema.prisma` → reiniciar el proceso (p. ej. `pm2 restart ...`).  
   - Después: comprobar que la web responde, que puedes hacer login y que una subida/ingesta funciona.

4. **Datos viejos y categorización**  
   - Primero intentar **regenerar solo eventos** (si en el proyecto hay script o pantalla para eso), sin borrar sesiones.  
   - Borrar todo y volver a subir solo si no hay más remedio y ya tienes backup.

### Opciones que tienes (para elegir)

| Tema | Opción A (recomendada) | Opción B | Opción C |
|------|------------------------|----------|----------|
| **Local: BD y Redis** | Docker solo para Postgres + Redis (`docker-compose.dev.yml`), app con `iniciar.ps1` | Postgres y Redis instalados a mano en tu PC | Todo en Docker (incluido backend y frontend) como en producción |
| **Producción: despliegue** | Docker para todo (db, redis, backend, frontend) en el servidor | Sin Docker: PM2 + Nginx + Postgres y Redis instalados en el servidor | Híbrido: Docker solo para db y redis, backend/frontend con PM2 y Nginx |
| **Redis en producción** | Redis en Docker (mismo `docker-compose` que el backend) | Redis instalado en el servidor (systemd) | No usar Redis (app en modo degradado: sin caché ni cola de reportes) |
| **Migraciones en producción** | Que las aplique el contenedor al arrancar (`prisma migrate deploy` en el `command` del backend) | Ejecutar tú a mano tras cada despliegue: `npx prisma migrate deploy --schema=../prisma/schema.prisma` | Incluir el comando en un script de deploy que ejecutes después de `git pull` |
| **Datos antiguos y nueva categorización** | Regenerar solo eventos (si existe el flujo en el proyecto) | Borrar datos afectados y volver a subir archivos (con backup antes) | Dejar datos viejos como están y aplicar la nueva categorización solo a datos nuevos |

Con esto tienes una **recomendación clara** (arriba) y **todas las opciones** (tabla) para decidir según tu situación.

---

## Si ahora mismo no tienes nada en Docker en local

Tu situación: Postgres en tu PC (pgAdmin), backend y frontend con `iniciar.ps1`, Redis no lo usas o no está.

### Opciones que tienes (sin obligar a usar Docker)

| Opción | Qué hacer | Ventaja | Inconveniente |
|--------|-----------|---------|---------------|
| **A) Dejar todo como está** | Seguir con Postgres instalado en tu PC, sin Redis. No instalar Docker. | No cambias nada; ya te funciona. | Sin Redis: sin caché y sin cola de reportes (la app va en modo degradado pero funciona). |
| **B) Añadir solo Redis con Docker** | Instalar Docker Desktop. Ejecutar solo el contenedor Redis: `docker run -d -p 6379:6379 --name redis redis:7-alpine`. En `.env` poner `REDIS_URL=redis://localhost:6379`. Sigue usando Postgres como ahora (instalado en tu PC). | Redis disponible sin instalar Redis a mano en Windows. Postgres lo dejas como está. | Necesitas tener Docker instalado y el contenedor Redis levantado cuando trabajes. |
| **C) Pasar Postgres y Redis a Docker** | Instalar Docker. Usar `docker compose -f docker-compose.dev.yml up -d` (levanta Postgres + Redis). En `.env`: `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/dobacksoft` y `REDIS_URL=redis://localhost:6379`. Backend y frontend siguen con `iniciar.ps1`. | Mismo esquema que en producción (db + redis en Docker); menos diferencias entre local y servidor. | Tienes que migrar tus datos a ese Postgres de Docker (o empezar con BD vacía / un backup restaurado en el contenedor). |

### Recomendación para “ahora mismo”

- **Si no quieres tocar nada:** Quédate en **Opción A**. La app funciona sin Redis (degradada). Cuando vayas a actualizar producción, haz backup y sigue la guía de producción.
- **Si quieres Redis en local sin instalar Redis a mano:** Usa **Opción B** (solo Redis en Docker). Postgres y todo lo demás igual que ahora.
- **Si quieres que local se parezca a producción:** A largo plazo **Opción C** (Postgres + Redis en Docker con `docker-compose.dev.yml`). Puedes hacerlo cuando tengas un rato; no es obligatorio para hoy.

No hace falta que pongas nada en Docker en local para poder actualizar producción. Son cosas separadas.

---

## 1. Qué tienes ahora (resumen)

| Dónde | Qué tienes |
|-------|-------------|
| **Local (tu PC)** | Postgres (pgAdmin), archivos del proyecto, backend y frontend con `iniciar.ps1`. Redis probablemente no está o no lo usas. |
| **Producción (Ubuntu VPN)** | Servidor que no actualizas desde hace meses. Ahí está la app “de verdad” (ingesta, etc.). |

Las **GitHub Actions** (CI, PR Validation) se ejecutan **solo en GitHub** cuando haces push o PR a `main`. **No tocan tu PC ni el servidor Ubuntu**. No suben código ni ejecutan migraciones en tu servidor.

---

## 2. Redis: ¿para qué sirve y dónde ponerlo?

### ¿Para qué se usa Redis en DobackSoft?

- **Caché** (KPIs, sesiones, gráficas) para que la app vaya más rápida.
- **Cola de reportes** (BullMQ): reportes programados y generación en segundo plano.

Si Redis **no está** o no conecta:
- La app **sigue funcionando** (modo degradado).
- No hay caché → algunas pantallas pueden ir más lentas.
- La cola de reportes programados no funciona (los reportes se pueden generar igual bajo demanda, según cómo esté implementado).

### ¿Redis en local o en Docker?

- **En local (tu PC):** Lo más simple es usar **Docker solo para Redis** (y opcionalmente para Postgres), y seguir con `iniciar.ps1` para backend y frontend.
- **En producción (Ubuntu):** Lo más simple y consistente es **Redis en Docker** junto con el resto (igual que en `docker-compose.yml`). Así no dependes de instalar Redis a mano en el servidor y se reinicia con el resto del stack.

**Recomendación:**  
- **Local:** `docker compose -f docker-compose.dev.yml up -d` → levanta Postgres + Redis en Docker; luego `.\iniciar.ps1`. En tu `.env` pon `REDIS_URL=redis://localhost:6379`.  
- **Producción:** Redis dentro del mismo Docker Compose que ya tienes (o que vayas a usar). No hace falta Redis instalado “a pelo” en el servidor.

---

## 3. Migraciones de base de datos: quién las aplica

- **GitHub Actions** ejecutan tests y build; en el job de tests usan una BD temporal y ahí sí corren `prisma migrate deploy` **solo en ese entorno de CI**. Eso **no** aplica migraciones en tu Postgres local ni en el de producción.
- **Tu PC (local):** Tú aplicas las migraciones cuando cambies el schema o actualices el código:
  - Desde la **raíz del proyecto:**  
    `npx prisma migrate status --schema=prisma/schema.prisma`  
  - Para **aplicar** (sin crear nuevas migraciones):  
    `cd backend && npx prisma migrate deploy --schema=../prisma/schema.prisma`  
  - O usando el script del backend si lo tienes: `npm run prisma:migrate` en dev (equivale a `migrate dev`).
- **Producción (Ubuntu):**
  - Si usas **Docker** y el backend arranca con `prisma migrate deploy` en el `command` del contenedor (como en tu `docker-compose.yml`), **cada vez que levantes o reinicies el contenedor backend** se aplican las migraciones pendientes.
  - Si en producción **no** usas Docker (por ejemplo backend con PM2), **tienes que ejecutar tú** en el servidor, después de cada `git pull` o despliegue:  
    `cd /ruta/al/proyecto/backend && npx prisma migrate deploy --schema=../prisma/schema.prisma`

**Resumen:** Hacer **pull** (o que GitHub Actions pasen) **no** aplica migraciones en tu servidor. En producción o bien el contenedor las aplica al arrancar, o tú las ejecutas a mano tras cada despliegue.

---

## 4. Backup antes de tocar producción

Antes de actualizar producción (cambios de código y/o migraciones):

1. **Hacer backup de la BD de producción.**
   - Si puedes conectar desde tu PC a la BD de producción (VPN, pgAdmin):
     - Usar el script:  
       `.\scripts\backup\backup-bbdd-desde-windows.ps1 -Comprimir`  
     - Con `DATABASE_URL` en `.env` apuntando a la BD de producción (host/puerto de Ubuntu por VPN).
   - Si solo puedes desde el propio servidor:
     - En el servidor: `pg_dump` con la misma `DATABASE_URL` que use la app y guardar el `.sql` o `.sql.gz` en un sitio seguro (y copiarlo a tu PC si quieres).

2. **Guardar ese backup en un lugar seguro** (carpeta `backups\`, otro disco, etc.). Así, si algo sale mal, puedes restaurar.

No hace falta “transpasarlo” a ningún otro sitio solo por hacer pull; el backup es para **poder volver atrás** si una actualización o una migración rompe algo.

---

## 5. Actualizar producción (Ubuntu) sin miedo

Orden recomendado para “hoy”:

1. **Backup de la BD de producción** (como arriba).
2. **Decidir cómo está montada producción:**
   - **Opción A – Todo con Docker (recomendado):**  
     En el servidor: `git pull`, luego `docker compose build --no-cache backend` (si cambió código o Prisma) y `docker compose up -d`.  
     El backend al arrancar ejecuta `prisma migrate deploy` y aplica migraciones. Redis y BD ya están en el mismo compose.
   - **Opción B – Sin Docker (PM2 + Nginx, etc.):**  
     En el servidor: `git pull`, luego en el backend:  
     `npm ci`, `npx prisma generate --schema=../prisma/schema.prisma`, `npx prisma migrate deploy --schema=../prisma/schema.prisma`, y reiniciar el proceso (p. ej. `pm2 restart dobacksoft-backend`).  
     Redis tendría que estar instalado y corriendo en el servidor (o en un Docker solo Redis) y `REDIS_URL` en `.env` apuntando a él.
3. **Comprobar** que la app responde (por ejemplo `GET /api/health`) y que el login y una pantalla crítica (p. ej. ingesta o listado de sesiones) funcionan.

Si algo falla, tienes el backup para restaurar la BD y, si hace falta, volver al código anterior (`git checkout` al commit previo).

---

## 6. Ingesta automática y “cosas que puedan romperse”

La **ingesta automática** (subida/procesamiento de archivos) depende del backend y de la BD: mismas tablas, mismos jobs/workers. Si:

- Las migraciones se aplican bien (`migrate deploy` sin errores),
- Y no has cambiado contratos de API o rutas que use ese flujo,

lo normal es que la ingesta siga funcionando. Para estar tranquilo:

1. Haz el **backup** antes.
2. Después de actualizar, **prueba manualmente** un flujo de subida/ingesta (un archivo de prueba) en producción.
3. Revisa logs del backend en el servidor por si hay errores justo después del despliegue.

Si en producción usas **workers en segundo plano** (por ejemplo BullMQ con Redis), asegúrate de que Redis esté arriba y que `REDIS_URL` sea la correcta; si Redis no está, la cola no funcionará pero el resto de la app puede seguir en modo degradado.

---

## 7. Datos de vehículos de 6 meses y nueva categorización

Tienes datos antiguos y ha cambiado la **categorización** (p. ej. DGT o tipo de vehículo). Opciones típicas:

- **Opción A – Solo regenerar eventos (recomendado si la categoría afecta a eventos):**  
  Si el cambio de categorización afecta a **cómo se calculan o clasifican los eventos**, pero las sesiones/archivos siguen siendo válidos:
  - Mantener sesiones y archivos.
  - Ejecutar un proceso (si existe en el proyecto) que **regenera eventos** a partir de las sesiones ya guardadas con la nueva lógica/categorización.  
  Así no borras historial; solo actualizas eventos/categorías.

- **Opción B – Borrar y volver a subir:**  
  Solo si hace falta “empezar de cero” (por ejemplo el modelo de datos de sesiones ha cambiado de forma incompatible). Implica:
  - Backup de la BD (por si acaso).
  - Borrar datos afectados (o toda la BD si es un entorno de prueba).
  - Volver a subir archivos y dejar que la ingesta los procese con la nueva categorización.

Para decidir bien, conviene saber **qué ha cambiado exactamente** en la categorización (solo etiquetas en frontend, o reglas en backend al generar eventos). Si me dices en qué módulo o tabla está la “categorización” (por ejemplo DGT, tipo de vehículo), se puede indicar si suele haber script de regeneración de eventos o si toca borrar y re-subir.

---

## 8. Resumen “qué hacer hoy”

1. **Local**
   - Tener Postgres (y si quieres Redis) con `docker compose -f docker-compose.dev.yml up -d`.
   - En `.env`: `DATABASE_URL` y `REDIS_URL=redis://localhost:6379`.
   - Arrancar con `.\iniciar.ps1`. Comprobar en `/api/health` si Redis aparece como conectado.

2. **Producción**
   - Hacer **backup de la BD** de producción (script desde Windows contra la BD por VPN, o `pg_dump` en el servidor).
   - Actualizar código en el servidor (`git pull`).
   - Aplicar migraciones: con Docker, al hacer `docker compose up -d` (el backend las ejecuta); sin Docker, ejecutar a mano `npx prisma migrate deploy --schema=../prisma/schema.prisma` en el backend y reiniciar.
   - Tener Redis en producción (Docker recomendado) y `REDIS_URL` en `.env` del backend.
   - Probar login, una pantalla importante y, si aplica, una subida/ingesta.

3. **Datos viejos y categorización**
   - Preferir **regenerar eventos** si el proyecto lo permite; si no existe ese flujo, valorar borrar y re-subir solo si es necesario y con backup previo.

4. **GitHub Actions**
   - Solo comprueban build y tests en GitHub. Para que producción se actualice, tú (o un script de deploy) hacéis pull y migraciones en el servidor; las Actions no conectan a tu servidor ni a tu BD.

Si quieres, el siguiente paso puede ser: un checklist corto “pasos exactos para mi servidor” (comandos y orden) según si usas o no Docker en producción, o revisar juntos si existe en el repo un job/script para “regenerar eventos” por la nueva categorización.
