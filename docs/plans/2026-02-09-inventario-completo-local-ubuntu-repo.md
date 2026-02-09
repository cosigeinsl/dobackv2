# Inventario completo desde cero: local (Windows), Ubuntu (VPS) y repo

**Fecha:** 2026-02-09  
**Objetivo:** Una sola fuente de verdad de qué hay en cada sitio y qué flujos existen.  
**Skills usadas:** find-skills (búsqueda de skills deploy/docker), brainstorming (análisis por secciones), dobacksoft-stabilsafe (convenciones repo).

---

## 1. Qué tienes en local (Windows)

### 1.1 Código y entorno de desarrollo

| Elemento | Estado real |
|----------|-------------|
| **Código** | Carpeta del proyecto (DobackSoft / dobackv2 clonado). Repo: hermoso92/dobackv2. |
| **Inicio del sistema** | **Solo** con `iniciar.ps1` (libera 9998/5174, limpia cachés, inicia backend y frontend). No arranca Docker. |
| **Backend** | Node/ts-node, puerto **9998**. Lo levanta `iniciar.ps1`. |
| **Frontend** | Vite, puerto **5174**. Lo levanta `iniciar.ps1`. |
| **.env** | En la raíz (o backend). Contiene al menos `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`. Tu `DATABASE_URL` actual apunta a **localhost:5432** (Postgres al que conectas desde Windows). |

### 1.2 Base de datos y Redis en local

Tienes **dos formas** posibles de tener Postgres/Redis en local; solo una es la que usas día a día:

| Opción | Descripción | Uso actual |
|--------|-------------|------------|
| **A) Postgres en Windows (pgAdmin)** | PostgreSQL instalado en el PC, puerto 5432. | Es el que usa tu `.env` (localhost:5432). Es el flujo que usas para desarrollar. |
| **B) Postgres + Redis en Docker** | `docker-compose.dev.yml`: solo **db** (Postgres 17) y **redis** (Redis 7). Puertos 5432 y 6379. Se levanta con `docker compose -f docker-compose.dev.yml up -d`. Backend y frontend siguen en local con `iniciar.ps1`. | **Configurado hace una semana** pero **no lo utilizas**; tienes la opción disponible. |

Para usar la opción B tendrías que:

1. `docker compose -f docker-compose.dev.yml up -d`
2. En `.env`: `DATABASE_URL=postgresql://postgres:TU_PASSWORD@localhost:5432/dobacksoft` y `REDIS_URL=redis://localhost:6379`
3. Seguir arrancando con `iniciar.ps1` (backend y frontend en local, BD y Redis en Docker).

### 1.3 Backups en local

- **Carpeta:** `backups/` (en la raíz del proyecto).
- **Script:** `scripts/backup/backup-bbdd-desde-windows.ps1` (lee `DATABASE_URL` del `.env`). Con `-Comprimir` genera `.sql.gz`.
- **Backup reciente:** `dobacksoft_backup_20260209_111003.sql` (~4,6 GB), texto plano, de la **BD local** (localhost).

---

## 2. Qué hay en Ubuntu (VPS – srv844849.hstgr.cloud)

### 2.1 Situación actual (antes de Opción B)

Lo que el deploy y la documentación asumen que hay hoy en el servidor:

| Elemento | Estado asumido |
|----------|-----------------|
| **Ruta de la app** | Definida por el secret **APP_DIR** (ej. `/root/dobacksoft`). |
| **Backend** | PM2 ejecutando `ts-node` con `src/index.ts`. Puerto 9998. |
| **Frontend** | Archivos estáticos servidos por Apache2 o Nginx desde `/var/www/html`. |
| **PostgreSQL** | Instalado en el servidor (no en Docker). El backend usa `DATABASE_URL` del `.env` en el servidor. |
| **Redis** | No lo instala el workflow; si el backend usa `REDIS_URL`, hay que tenerlo instalado y en marcha a mano. |
| **Ingesta** | `INGESTION_DATA_FOLDER` en `.env`; node-cron dentro del backend (cada 6 h, etc.). |

### 2.2 Objetivo (Opción B – todo en Docker en el VPS)

Tras seguir el [paso a paso](docs/00-INICIO/PASO-A-PASO-OPCION-B-DOCKER.md):

- **Todo** lo anterior se sustituye por: **Docker** (db, redis, backend, frontend) con `docker-compose.yml`.
- Un solo comando de actualización en el VPS: `./scripts/deploy/actualizar-vps-docker.sh` (git pull + build + up).
- El deploy automático (push a main) ejecuta ese script por SSH.

### 2.3 Backup del VPS

- Backup en texto plano del VPS: ~10 GB (transferido por FileZilla). Comprimir en el VPS con `gzip` reduce tamaño para futuras transferencias.
- Script en el repo para generarlo en el VPS: `scripts/backup/backup-bbdd-en-vps.sh`.

---

## 3. Qué hay en el repositorio (scripts, workflows, Docker)

### 3.1 Workflows de GitHub Actions

| Workflow | Cuándo | Qué hace |
|----------|--------|----------|
| **deploy.yml** | Push a `main` y manual | Build en GitHub; deploy por SSH al VPS. **Environment:** `srv844849.hstgr.cloud`. **Acción en el VPS:** ejecuta `actualizar-vps-docker.sh` (git pull + docker compose build + up). Requiere secrets en ese environment. |
| **ci.yml** | Push/PR a `main` | Build backend/frontend, tests, Prisma. |
| **pr-validation.yml** | PR a `main` | Título, archivos prohibidos, console.log, URLs. |
| **scheduled-tasks.yml** | Cron 03:00 UTC + manual | Mantenimiento en el repo (logs, npm outdated, audit). No toca el VPS. |
| **docker-image.yml** | Manual | Build imagen Docker. |
| **guardrails.yml** | Push/PR a `main` y `develop` | Guardrails de arquitectura/código. |

### 3.2 Scripts de inicio y deploy

| Script | Uso | Dónde |
|--------|-----|--------|
| **iniciar.ps1** | Inicio **local Windows**: libera 9998/5174, limpia cachés, inicia backend y frontend. No arranca Docker. | Raíz del proyecto. |
| **iniciar.sh** | Inicio local Linux/Mac (equivalente). | Raíz. |
| **docker-compose.dev.yml** | En local: solo **db** y **redis** en Docker. Backend/frontend con `iniciar.ps1`. | Raíz. |
| **docker-compose.yml** | Stack completo en producción (o local): db, redis, backend, frontend. | Raíz. |
| **scripts/deploy/actualizar-vps-docker.sh** | En el **VPS**: actualizar todo (git pull + docker compose build + up). Usa `docker compose` o `docker-compose` según lo que exista. | Repo. |
| **scripts/deploy/verificar-vps-docker.sh** | En el VPS: comprobar Docker, .env, contenedores y health del backend. | Repo. |
| **scripts/utils/iniciar-dobacksoft.sh** | Producción con **PM2 + Apache/Nginx** (flujo antiguo). El deploy actual **no** lo usa; usa `actualizar-vps-docker.sh`. | Repo. |

### 3.3 Scripts de backup y restauración

| Script | Uso |
|--------|-----|
| **backup-bbdd-desde-windows.ps1** | Backup desde Windows. Lee `DATABASE_URL` del `.env`. Opción `-Comprimir` → `.sql.gz`. |
| **backup-bbdd-en-vps.sh** | Backup en el VPS en texto plano (para comparar con local). Escribe en `backups/dobacksoft_backup_vps_*.sql`. |
| **restore-backup-en-docker.ps1** | Restaurar un .sql o .sql.gz en el contenedor `db` (Windows). |
| **restore-backup-en-docker.sh** | Restaurar en el contenedor `db` (Linux/VPS). |

### 3.4 Configuración de ejemplo

| Archivo | Uso |
|---------|-----|
| **.env.docker.example** | Plantilla para `.env` con Dev (localhost) y Prod/VPS (db/redis en Docker). Comentarios para CORS_ORIGIN y FRONTEND_URL en producción. |

---

## 4. Resumen visual

```
LOCAL (Windows)
├── Código: DobackSoft (hermoso92/dobackv2)
├── Inicio: iniciar.ps1 → backend :9998, frontend :5174
├── BD/Redis:
│   ├── (A) Postgres en Windows (pgAdmin), :5432  ← lo que usas
│   └── (B) Docker: docker-compose.dev.yml (db + redis)  ← configurado, no lo usas
├── .env: DATABASE_URL → localhost:5432
└── backups/: backup local (script PowerShell); backup VPS (bajado por FileZilla)

VPS (Ubuntu – srv844849.hstgr.cloud)
├── Hoy: PM2 + Apache/Nginx + Postgres (y Redis si lo instalaste) en el host
├── Objetivo (Opción B): todo en Docker (docker-compose.yml) + actualizar-vps-docker.sh
└── Deploy: push a main → GitHub Actions → SSH → actualizar-vps-docker.sh

REPO
├── deploy.yml → environment srv844849.hstgr.cloud → SSH → actualizar-vps-docker.sh
├── docker-compose.yml (prod), docker-compose.dev.yml (local db+redis)
├── Scripts: backup (Windows + VPS), restore (Docker), verificar-vps-docker.sh
└── Docs: PASO-A-PASO-OPCION-B-DOCKER.md, OPCION-B-PRODUCCION-DOCKER.md, LO-QUE-YA-ESTA-HECHO...
```

---

## 5. Skills que pueden ayudarte (find-skills)

Búsqueda realizada: `npx skills find deploy docker inventory`.

Skills encontradas (externas, opcionales):

- **ansible-automation** (aj-geddes/useful-ai-prompts@ansible-automation) – automatización con Ansible.
- **inventory-manager** (armanzeroeight/fastagent-plugins@inventory-manager) – gestión de inventarios.
- **image-management** (chaterm/terminal-skills@image-management) – gestión de imágenes.
- **ansible** (chaterm/terminal-skills@ansible) – uso de Ansible desde terminal.

Para instalar una: `npx skills add <owner/repo@skill> -g -y`.  
Más: https://skills.sh/

En el repo ya tienes las skills **dobacksoft-stabilsafe**, **brainstorming** y **find-skills** en `.cursor/skills` y `.agents/skills`.

---

## 6. Próximos pasos sugeridos

1. **Local:** Decidir si quieres usar alguna vez la opción B local (db+redis en Docker); si sí, levantar `docker-compose.dev.yml` y apuntar `.env` a localhost para ese stack.
2. **VPS:** Seguir el [PASO-A-PASO-OPCION-B-DOCKER](docs/00-INICIO/PASO-A-PASO-OPCION-B-DOCKER.md) cuando quieras migrar a todo Docker en producción (backup ya hecho; falta instalar Docker en el VPS, .env, restaurar backup, etc.).
3. **Comparar BBDD:** Cuando tengas el .sql del VPS en tu PC (y opcionalmente descomprimido), puedes comparar esquema/datos con el backup local (diff, o herramienta de comparación de BBDD).

Si quieres, el siguiente paso puede ser actualizar solo la sección "Windows (local)" en `OPCION-B-PRODUCCION-DOCKER.md` para que diga explícitamente que tienes Docker con db+redis configurado pero no lo usas.
