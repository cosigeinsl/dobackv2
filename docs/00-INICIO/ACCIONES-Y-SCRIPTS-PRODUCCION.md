# Acciones de GitHub, scripts de inicio y producción

Referencia de qué tenías, qué tienes y qué necesitas para que **pull a main → producción** sea lo más automático posible y no falle nada.

---

## 1. Acciones de GitHub (workflows)

| Workflow | Cuándo se ejecuta | Qué hace | ¿Toca el VPS? | ¿Eliminable? |
|----------|-------------------|----------|----------------|--------------|
| **ci.yml** | Push y PR a `main` | Build backend/frontend, tests, Prisma validate, tests PLASMA | No | Sí, pero **no recomendado**: sin esto no se comprueba que el código compile antes del deploy. |
| **pr-validation.yml** | PR a `main` | Título, archivos prohibidos, console.log, URLs hardcodeadas | No | Sí, pero **no recomendado**: ayuda a no subir cosas prohibidas. |
| **deploy.yml** | Push a `main` y manual | Build en GitHub, copia backend+frontend al VPS por SSH, Prisma generate + migrate, ejecuta **iniciar-dobacksoft.sh** (PM2 + Apache2/Nginx) | **Sí** | No (es el que despliega). |
| **scheduled-tasks.yml** | **Cron 3:00 UTC** diario + manual | En el **repo** (en GitHub): identifica logs antiguos en `logs/`, ejecuta `npm outdated` backend/frontend, `npm audit`, estadísticas del proyecto. **No toca el VPS.** | No | Opcional: si no te interesa este mantenimiento automático, puedes eliminarlo. |
| **docker-image.yml** | **Solo manual** (workflow_dispatch) | Build de la imagen Docker (raíz del repo) con tag `my-image-name:timestamp`. No publica a ningún registro. Push/PR están comentados. | No | Sí: si no usas esa imagen, puedes eliminarlo. |
| **guardrails.yml** | Push y PR a `main` y `develop` | Ejecuta **Guardrails** (`scripts/guardrails/run-guardrails.ts scan`): comprueba reglas de arquitectura/código, sube informes y comenta en PRs con violaciones y si hay auto-fix. | No | Opcional: si no usas Guardrails, puedes eliminarlo. |

**Resumen:**  
- **CI y PR:** solo comprueban en GitHub; no desplegan.  
- **Deploy real a producción:** lo hace **deploy.yml**, que se lanza en cada **push a main** (y manualmente si quieres). Necesita secrets en el environment que use el job (p. ej. `srv844849.hstgr.cloud` o `production`): `SSH_PRIVATE_KEY`, `SSH_HOST`, `SSH_USER`, `APP_DIR`. **No instala ni arranca Redis en el VPS**; si el backend usa `REDIS_URL`, Redis tiene que estar instalado y en ejecución en el servidor (o usar el flujo Docker con actualizar-vps-docker.sh).

---

### URLs en deploy.yml (nombre del repo en GitHub)

Los mensajes de error del **deploy.yml** incluyen enlaces a la configuración del environment `production`, por ejemplo:  
`https://github.com/hermoso92/dobackv2/settings/environments/production`

El **nombre del repo** en esa URL tiene que ser **el mismo que en GitHub** (usuario + nombre del repositorio). Si en GitHub tu repo se llama **dobackv2**, la URL debe llevar `dobackv2`; si se llama **DobackSoft**, cámbiala en el workflow a `DobackSoft`. La carpeta local puede llamarse distinto; lo que importa es el nombre del repo en github.com.

---

## 2. Lo que hace deploy.yml (flujo actual)

1. **Build** en GitHub: checkout, npm ci backend y frontend, build frontend (con `VITE_API_URL` desde secret `PRODUCTION_API_URL`), artefacto con `frontend/dist` y `backend/`.
2. **Deploy** en el VPS:
   - Valida secrets (SSH_PRIVATE_KEY, SSH_HOST, SSH_USER, APP_DIR).
   - Prepara backend (tar sin node_modules), copia al servidor y descomprime en `APP_DIR/backend`.
   - Copia `frontend/dist` al servidor.
   - Copia **scripts/utils/iniciar-dobacksoft.sh** al servidor como `APP_DIR/iniciar-dobacksoft.sh`.
   - En el servidor: `npm ci` en backend, `npx prisma generate`, luego crea/actualiza **deploy.sh** en el servidor.
   - **deploy.sh** en el VPS hace: `npm ci`, `npx prisma generate`, `npx prisma migrate deploy`, luego ejecuta **iniciar-dobacksoft.sh** (o en fallback: `pm2 restart` / `pm2 start`), copia frontend a `/var/www/html` y reinicia Apache2 o Nginx.

**Importante:**  
- **Redis** no está en el workflow. Si el backend usa `REDIS_URL` en el `.env` del VPS, Redis debe estar **ya instalado y en ejecución** en el servidor (o usar el flujo con Docker más abajo).  
- Las URLs de ayuda en deploy.yml apuntan al repo **hermoso92/dobackv2**; el nombre del environment en la URL debe coincidir con el que tenga los secrets en GitHub (p. ej. `production` o `srv844849.hstgr.cloud`).

---

## 3. Scripts de inicio (Windows vs Ubuntu / local vs producción)

| Script | Uso | Dónde |
|--------|-----|-------|
| **iniciar.ps1** | Inicio completo en **Windows (local)**. Libera puertos 9998/5174, inicia backend y frontend. | Raíz del proyecto |
| **iniciar.sh** | Inicio completo en **Linux/Mac (local)**. Libera puertos, inicia backend y frontend. | Raíz del proyecto |
| **scripts/utils/iniciar-dobacksoft.sh** | **Producción VPS** con PM2 + Apache2. Hace `git pull`, comprueba **INGESTION_DATA_FOLDER**, arranca backend con PM2, reinicia Apache2, copia frontend a `/var/www/html` si hace falta. | Repo: `scripts/utils/`. Deploy.yml lo copia a `APP_DIR/iniciar-dobacksoft.sh` en el VPS. |
| **scripts/utils/iniciar-dobacksoft-produccion.sh** | Variante producción (muy similar; en tu VPS puede estar una u otra). | Repo: `scripts/utils/` |
| **scripts/deploy/actualizar-vps-docker.sh** | **Producción VPS con Docker.** Un solo comando: `git pull`, `docker compose build`, `docker compose up -d`. Migraciones y Redis van en el mismo stack. | Repo: `scripts/deploy/`. Se ejecuta **en el VPS** dentro de la carpeta del proyecto. |

**Cron / ingesta automática:**  
- No hace falta **cron del sistema** en el VPS para la ingesta.  
- La ingesta automática va con **node-cron** dentro del backend (`backend/src/cron/index.ts`): escaneo cada 6 horas, reportes programados, agregación de métricas, etc.  
- Cuando el backend arranca (PM2 o Docker), esos cron se cargan solos. Solo hay que asegurar que el backend tenga bien configurado `INGESTION_DATA_FOLDER` (y Redis si se usa) en el `.env` del servidor.

---

## 4. Qué tener para que no falle nada

- **Secrets del environment `production`** (para deploy.yml):  
  `SSH_PRIVATE_KEY`, `SSH_HOST`, `SSH_USER`, `APP_DIR`. Opcional: `SSH_PORT`, `PRODUCTION_API_URL` (para el build del frontend).
- **En el VPS (si usas PM2 + Apache2/Nginx):**  
  - Node, PM2, Apache2 o Nginx, Postgres.  
  - **Redis** instalado y en marcha si el backend usa `REDIS_URL`.  
  - `.env` en backend con `DATABASE_URL`, `JWT_SECRET`, `REDIS_URL` (si aplica), `INGESTION_DATA_FOLDER` para la ingesta.  
  - Clave pública SSH del GitHub Action en `~/.ssh/authorized_keys` del usuario que use `SSH_USER`.
- **En el repo:**  
  - deploy.yml usa el repo **hermoso92/dobackv2** en las URLs de ayuda; el environment en el workflow debe ser el que tenga los secrets (p. ej. `production` o `srv844849.hstgr.cloud`).  
  - Script de producción: **scripts/utils/iniciar-dobacksoft.sh** (flujo PM2) o **scripts/deploy/actualizar-vps-docker.sh** (flujo Docker); deploy.yml puede invocar uno u otro según cómo esté configurado el VPS.

---

## 5. Cómo dejar “pull a main → producción” lo más automático posible

**Opción A – Con el deploy actual (PM2 + Apache2/Nginx):**  
- Cada **push a main** dispara **deploy.yml**, que sube código al VPS y ejecuta el script de inicio (PM2 + web).  
- Asegurar Redis en el VPS y `REDIS_URL` en `.env`.  
- No hace falta hacer nada más en local: push a main y esperar a que termine el workflow.

**Opción B – Con Docker en el VPS:**  
- En el VPS usar **solo** Docker (db, redis, backend, frontend) y el script **scripts/deploy/actualizar-vps-docker.sh**.  
- Para “actualizar todo” cada día: conectarte por SSH y ejecutar ese script (o un cron en el VPS que haga `cd APP_DIR && ./scripts/deploy/actualizar-vps-docker.sh` tras un `git pull`, o un job en GitHub Actions que por SSH ejecute ese mismo comando).  
- Así migraciones y Redis van siempre con el mismo stack y un solo comando.

**Recomendación (A vs B):**  
- **Opción A (deploy.yml + PM2 + Redis en el VPS):** Si **ya tienes** producción con PM2 y Apache2/Nginx y no quieres cambiar el esquema: instala Redis en el VPS (p. ej. `apt install redis-server` y `systemctl enable redis`) y pon `REDIS_URL=redis://localhost:6379` en el `.env` del backend. Así cada push a main sigue desplegando solo con el workflow y no tocas Docker.  
- **Opción B (Docker en el VPS + actualizar-vps-docker.sh):** Si quieres **un solo comando** que actualice todo (código, migraciones, backend, frontend y Redis) y no depender de instalar Redis/Postgres a mano: migra el VPS a Docker y usa `actualizar-vps-docker.sh`. Implica un día de trabajo la primera vez (backup, docker-compose, restaurar BD si aplica) y luego las actualizaciones son ese único script.  
- **Resumen:** Si hoy tu producción va con PM2 y no tienes Redis, lo más rápido es **A** (instalar Redis en el servidor y seguir con deploy.yml). Si prefieres tener todo unificado y “un comando” a largo plazo, **B**.

---

## 6. Checklist rápido

- [ ] Environment `production` en GitHub con secrets: `SSH_PRIVATE_KEY`, `SSH_HOST`, `SSH_USER`, `APP_DIR`.
- [ ] En el VPS: Redis instalado y en ejecución (o stack Docker con Redis).
- [ ] En el VPS: `.env` del backend con `REDIS_URL` (si usas Redis) y `INGESTION_DATA_FOLDER` para ingesta.
- [ ] deploy.yml: `environment` del job deploy debe ser el que tenga los secrets (ej. `srv844849.hstgr.cloud` o `production`). URLs de ayuda con repo **hermoso92/dobackv2**.
- [ ] Script **scripts/utils/iniciar-dobacksoft.sh** presente; deploy.yml lo copia a `APP_DIR/iniciar-dobacksoft.sh`.
- [ ] Si usas Docker en producción: **scripts/deploy/actualizar-vps-docker.sh** con permisos de ejecución en el VPS.
