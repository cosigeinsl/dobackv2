# PRD: Operacion Fortaleza

**Proyecto:** DobackSoft V3 + fire-truck-app (sistema completo)
**Autor:** Antonio Hermoso + Claude Opus 4.6
**Fecha:** 2026-04-09
**Estado:** BORRADOR v1
**Clasificacion:** INTERNO — CRITICO

---

## 1. Contexto y Motivacion

### 1.1 Por que existe este documento

El 9 de abril de 2026, una auditoria forense del sistema completo revelo:

- **Credenciales FTP de produccion** (`cosigein2025?`) en texto plano en el repositorio publico de fire-truck-app desde octubre 2025 (6 meses expuestas)
- **Transmision FTP sin cifrar** (puerto 21) de datos GPS de vehiculos entre dispositivos y servidor
- **Multiples vulnerabilidades criticas** en el firmware de campo
- **Incidentes de produccion recientes** (login caido, FTP inaccesible, contenedor huerfano — 6 abril 2026)

**Existe una probabilidad real de que el servidor haya sido comprometido.** Las credenciales FTP expuestas permiten acceso de lectura/escritura al directorio de datos de todos los vehiculos en produccion.

### 1.2 Que resuelve este PRD

Este PRD define la operacion completa para:

1. **Evaluar** si hubo compromiso del servidor actual
2. **Migrar** a un servidor nuevo con configuracion segura desde cero
3. **Securizar** todas las comunicaciones (TLS everywhere)
4. **Cerrar** DobackSoft V3 y el modulo de Training como productos auditables
5. **Documentar** todo de forma verificable para clientes, equipo y futuras auditorias
6. **Publicar** la documentacion en GitHub Pages como fuente de verdad publica

### 1.3 Que NO resuelve

- No es un rediseno de funcionalidad — DobackSoft y Training ya estan implementados
- No cubre features nuevas (FleetMind queda fuera del scope)
- No incluye cambios de pricing o modelo de negocio

---

## 2. Estado Actual del Sistema

### 2.1 Inventario de Componentes

| Componente | Estado funcional | Estado de seguridad |
|-----------|-----------------|-------------------|
| **DobackSoft Backend** | Produccion v3.0.0 | Mejorado: auth fuerte, multi-tenant, CSRF, rate limiting |
| **DobackSoft Frontend** | Produccion | Bueno: API centralizada, auth context, CSRF |
| **Training Module** | Completo y funcional | Bueno: JWT separado, RFID hasheado, audit trail, rate limiting |
| **Formacion Module** | Parcialmente completo | Aceptable: usa auth principal, UI incompleta |
| **fire-truck-app** | En campo con bugs criticos | CRITICO: credenciales expuestas, FTP sin TLS, setup.py roto |
| **Infraestructura VPS** | Operativa con riesgo | RIESGO: posible compromiso, sin HSTS, disco 73.5% |
| **GitHub Pages** | Activo pero minimal | OK: portfolio estatico, necesita docs |
| **Base de datos** | Produccion PostgreSQL 17 | Riesgo: migraciones Prisma duplicadas |

### 2.2 Exposicion de Seguridad (Timeline)

```
Oct 2025    Credenciales FTP commiteadas en fire-truck-app (commit 72c689c)
Oct-Abr     6 meses de exposicion en repositorio
Mar 2026    Auditoria adversarial detecta problemas en DobackSoft (rate limiting muerto, etc.)
Mar 2026    BFG ejecutado en mirror local — NO verificado si force-push al remoto se completo
Abr 06      Incidente: login caido + FTP caido + web inaccesible 5h + valhalla huerfano
Abr 09      Auditoria forense completa — credenciales confirmadas en historial git
Abr 09      Sprint 1 ejecutado: template limpiado, FTP migrado a TLS, setup.py arreglado
```

---

## 3. Objetivos y Criterios de Exito

### 3.1 Objetivos

| # | Objetivo | Metrica de exito |
|---|---------|-----------------|
| O1 | Determinar si el servidor fue comprometido | Reporte forense con conclusion SI/NO y evidencia |
| O2 | Migrar a servidor nuevo con zero-trust | Nuevo VPS operativo, viejo decomisionado |
| O3 | TLS en todas las comunicaciones | 0 conexiones sin cifrar en produccion |
| O4 | Rotar 100% de credenciales | 0 credenciales del servidor viejo activas |
| O5 | DobackSoft verificablemente seguro | Auditoria v9.0 cerrada: 0 CRITICAL, <=3 HIGH con plan |
| O6 | Training verificablemente funcional | E2E tests pasan, documentacion completa |
| O7 | Documentacion publica en GH Pages | Site navegable con arquitectura, APIs, estado de seguridad |
| O8 | Fire-truck-app apto para campo | Auditoria firmware: 0 CRITICAL abiertos |

### 3.2 Criterios de Aceptacion (Definition of Done)

La operacion se considera COMPLETA cuando:

- [ ] Reporte forense del servidor viejo firmado y archivado
- [ ] Nuevo VPS operativo con HTTPS y todos los servicios corriendo
- [ ] `curl -I https://nuevo-dominio.com` devuelve `Strict-Transport-Security` header
- [ ] Fire-truck-app en campo usando SFTP/FTPS contra nuevo servidor
- [ ] 0 credenciales del servidor viejo funcionan
- [ ] `npx prisma migrate status` limpio en BD nueva
- [ ] Tests E2E de Training pasan en nuevo servidor
- [ ] GitHub Pages publicado con documentacion completa
- [ ] Auditoria de cierre v9.0 completada y archivada en `docs/CALIDAD/`

---

## 4. Fases de Ejecucion

### FASE 0: Evaluacion de Compromiso (1-2 dias)

**Objetivo:** Determinar si el servidor actual fue comprometido.

#### Acciones

| # | Accion | Como verificar | Quien |
|---|--------|---------------|-------|
| 0.1 | SSH al VPS y revisar logs de auth | `journalctl -u ssh --since "2025-10-01"`, `last -50` | Antonio |
| 0.2 | Revisar logs de FTP | `grep -r "CONNECT\|LOGIN" /var/log/vsftpd*` o equivalente | Antonio |
| 0.3 | Buscar archivos sospechosos | `find / -newer /root/dobacksoft/docker-compose.yml -name "*.sh" -o -name "*.php"` | Antonio |
| 0.4 | Verificar integridad de Docker images | `docker images --digests` comparar con ghcr.io | Antonio |
| 0.5 | Revisar crontabs de todos los usuarios | `for u in $(cut -f1 -d: /etc/passwd); do crontab -l -u $u 2>/dev/null; done` | Antonio |
| 0.6 | Verificar que BFG se completo | `git log --all -p -- config/ \| grep "cosigein2025"` en remoto | Antonio |
| 0.7 | Revisar conexiones de red activas | `ss -tlnp` y `ss -tnp` | Antonio |
| 0.8 | Dump de la base de datos para preservar evidencia | `pg_dump -Fc dobacksoft > evidence-$(date +%Y%m%d).dump` | Antonio |

#### Deliverable

```markdown
# Reporte Forense — Servidor VPS 31.97.54.148
Fecha: YYYY-MM-DD
Conclusion: COMPROMETIDO / NO COMPROMETIDO / INCONCLUSO
Evidencia: [lista de hallazgos]
Recomendacion: [migrar inmediatamente / migrar planificado / remediar in-situ]
```

Guardar en: `docs/CALIDAD/FORENSE-VPS-2026-04.md` + engram

---

### FASE 1: Preparacion del Nuevo Servidor (2-3 dias)

**Objetivo:** VPS nuevo, seguro desde cero, sin herencia del viejo.

#### Requisitos del Nuevo VPS

| Aspecto | Especificacion |
|---------|---------------|
| **OS** | Ubuntu 24.04 LTS (minimal) |
| **CPU/RAM** | >= 4 vCPU, >= 8GB RAM |
| **Disco** | >= 100GB SSD |
| **Red** | IP publica fija, puertos: 22 (SSH), 80 (HTTP→redirect), 443 (HTTPS) |
| **Dominio** | DNS apuntando a nueva IP |
| **Proveedor** | Hostinger/Hetzner/DigitalOcean (decision de Antonio) |

#### Stack de Seguridad Base

```bash
# 1. Solo SSH con key (no password)
PasswordAuthentication no
PermitRootLogin prohibit-password

# 2. Firewall
ufw default deny incoming
ufw allow 22/tcp    # SSH
ufw allow 80/tcp    # HTTP (redirect to HTTPS)
ufw allow 443/tcp   # HTTPS
ufw enable

# 3. Fail2ban
apt install fail2ban
systemctl enable fail2ban

# 4. Automatic security updates
apt install unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades

# 5. Docker + Docker Compose
# (instalacion estandar)

# 6. Certbot + Nginx (host level)
apt install nginx certbot python3-certbot-nginx
certbot --nginx -d dobacksoft.com -d www.dobacksoft.com
```

#### Checklist de Hardening

- [ ] SSH solo por key (no password auth)
- [ ] Firewall: solo 22, 80, 443
- [ ] Fail2ban activo
- [ ] Unattended upgrades activo
- [ ] Root login deshabilitado (usar usuario no-root con sudo)
- [ ] Docker instalado, daemon solo escucha en socket Unix (no TCP)
- [ ] Certbot instalado y dominio verificado
- [ ] HSTS habilitado: `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- [ ] Nginx con security headers completos

#### Deliverable

Servidor nuevo accesible via SSH con stack base. Documentar IP, acceso, y config en engram.

---

### FASE 2: Migracion de Datos y Servicios (2-3 dias)

**Objetivo:** DobackSoft corriendo en nuevo servidor con datos migrados.

#### 2.1 Base de Datos

```bash
# En servidor viejo
pg_dump -Fc -h localhost -U postgres dobacksoft > dobacksoft-migration.dump

# Transferir
scp dobacksoft-migration.dump user@nuevo-vps:/tmp/

# En servidor nuevo
docker compose up -d db  # Solo PostgreSQL
docker compose exec db pg_restore -U postgres -d dobacksoft /tmp/dobacksoft-migration.dump
```

**Verificacion:**
```bash
# Contar registros en tablas criticas
docker compose exec db psql -U postgres dobacksoft -c "
  SELECT 'organizations' as t, count(*) FROM \"Organization\"
  UNION ALL SELECT 'users', count(*) FROM \"User\"
  UNION ALL SELECT 'vehicles', count(*) FROM \"Vehicle\"
  UNION ALL SELECT 'sessions', count(*) FROM \"Session\"
  UNION ALL SELECT 'stability_events', count(*) FROM stability_events;
"
```

#### 2.2 Credenciales Nuevas

**TODAS las credenciales deben ser NUEVAS.** Ninguna del viejo servidor se reutiliza.

| Credencial | Donde | Como generar |
|-----------|-------|-------------|
| `POSTGRES_PASSWORD` | `.env` | `openssl rand -base64 32` |
| `REDIS_PASSWORD` | `.env` | `openssl rand -base64 32` |
| `JWT_SECRET` | `.env` | `openssl rand -base64 64` |
| `JWT_REFRESH_SECRET` | `.env` | `openssl rand -base64 64` |
| `SESSION_SECRET` | `.env` | `openssl rand -base64 32` |
| `TRAINING_JWT_SECRET` | `.env` | `openssl rand -base64 64` |
| FTP/SFTP password | vsftpd config | `openssl rand -base64 24` |
| TomTom API key | Regenerar en panel TomTom | Panel web |
| OpenAI API key | Regenerar en panel OpenAI | Panel web |
| Google API keys | Regenerar en Google Cloud Console | Panel web |

#### 2.3 TLS Everywhere

| Conexion | Protocolo viejo | Protocolo nuevo | Config |
|----------|----------------|----------------|--------|
| Cliente → Frontend | HTTPS (via Apache) | HTTPS (via Nginx + Certbot) | Nginx conf |
| Cliente → API | HTTPS (via Apache) | HTTPS (via Nginx + Certbot) | Nginx conf |
| Cliente → WebSocket | WSS (via Apache) | WSS (via Nginx + Certbot) | `proxy_pass` con `upgrade` |
| Firmware → Servidor | FTP (plaintext!) | SFTP o FTPS | vsftpd TLS o OpenSSH |
| Backend → PostgreSQL | TCP local | TCP local (Docker network) | OK — no expuesto |
| Backend → Redis | TCP local | TCP local (Docker network) | OK — requirepass activo |

#### 2.4 FTP → SFTP Migration

**Opcion A: SFTP (recomendada)**
```bash
# En nuevo servidor: solo necesita OpenSSH (ya instalado)
# Crear usuario dedicado
useradd -m -s /usr/sbin/nologin ftpupload
mkdir -p /home/ftpupload/datos_doback
chown root:root /home/ftpupload
chown ftpupload:ftpupload /home/ftpupload/datos_doback

# Configurar SSH para chroot SFTP
# En /etc/ssh/sshd_config:
Match User ftpupload
    ChrootDirectory /home/ftpupload
    ForceCommand internal-sftp
    AllowTcpForwarding no
    X11Forwarding no
```

**Opcion B: FTPS (ya implementada en firmware)**
```bash
# Instalar vsftpd con TLS
apt install vsftpd
# En /etc/vsftpd.conf:
ssl_enable=YES
rsa_cert_file=/etc/letsencrypt/live/dobacksoft.com/fullchain.pem
rsa_private_key_file=/etc/letsencrypt/live/dobacksoft.com/privkey.pem
force_local_data_ssl=YES
force_local_logins_ssl=YES
```

**Nota:** El firmware ya fue migrado a `FTP_TLS` (Sprint 1). Si se elige SFTP, se necesita cambiar `ftp_transmitter.py` a usar `paramiko`.

#### 2.5 Deployment

```bash
# En nuevo servidor
cd /root/dobacksoft
git clone https://github.com/hermoso92/dobackv2.git .
cp .env.example .env
# Editar .env con credenciales nuevas
docker compose up -d
# Verificar
docker compose ps  # todos healthy
curl -s https://dobacksoft.com/api/health | jq .
```

#### Deliverable

- DobackSoft operativo en nuevo servidor con HTTPS
- Base de datos migrada y verificada (conteo de registros coincide)
- WebSockets funcionando sobre WSS
- Health check devuelve 200

---

### FASE 3: Securizacion del Firmware (2-3 dias)

**Objetivo:** fire-truck-app apto para campo con 0 CRITICAL abiertos.

#### 3.1 Fixes (ya aplicados en Sprint 1 — pendiente deploy)

| Fix | Estado codigo | Estado deploy |
|-----|--------------|--------------|
| Template sin credenciales | HECHO | Pendiente push + deploy a dispositivos |
| FTP → FTPS/SFTP | HECHO (FTP_TLS) | Pendiente: (a) servidor TLS, (b) nuevo config.yaml en dispositivos |
| setup.py arreglado | HECHO | Pendiente push |

#### 3.2 Fixes pendientes (Sprint 2)

| Fix | Descripcion | Esfuerzo |
|-----|-------------|----------|
| FW-05 | Thread watchdog (detectar hilos muertos) | 4h |
| FW-06 | Geo-fence configurable (no solo Espana) | 1h |
| FW-07 | Velocidad max GPS configurable (250 km/h) | 15min |
| FW-08 | Ping interval a 30s (no cada 1s) | 30min |
| FW-09 | Import condicional de RPi.GPIO | 30min |
| FW-10 | Confirmacion en deploy.py | 15min |

#### 3.3 Unificacion de ramas

La rama de produccion (`Net-Security`) debe converger con `main`:

```bash
git checkout main
git merge origin/Net-Security  # Resolver conflictos
# Aplicar todos los fixes de Sprint 1 y 2
git tag v2.0.0  # Primer release formal
git push origin main --tags
```

Cambiar `setup.py:24` de `GIT_BRANCH = "Net-Security"` a `GIT_BRANCH = "main"`.

#### 3.4 Deploy a Dispositivos

```bash
# Desde el laptop del operador
python3 deploy.py
# IP: [IP del dispositivo]
# setup.py se copia y ejecuta → pull de main, instala deps, crea config
```

**Cada dispositivo necesita:**
1. Nuevo `config.yaml` con credenciales SFTP/FTPS del NUEVO servidor
2. Pull de `main` (via setup.py)
3. Verificar que datos llegan al nuevo servidor

#### Deliverable

- fire-truck-app en `main` con tag v2.0.0
- 0 CRITICAL abiertos en auditoria firmware
- Dispositivos en campo subiendo a nuevo servidor via SFTP/FTPS
- `Net-Security` archivada o eliminada

---

### FASE 4: Cierre de Auditoria DobackSoft (3-5 dias)

**Objetivo:** Auditoria v9.0-CLOSABLE con exit criteria cumplidos.

#### 4.1 CRITICAL abiertos por cerrar

| ID | Hallazgo | Accion |
|----|---------|--------|
| DS-03 | Prisma migrations duplicadas | Squash a baseline desde produccion |
| FW-* | Los firmware CRITICAL | Cubiertos en Fase 3 |

#### 4.2 HIGH por cerrar o aceptar

| ID | Hallazgo | Accion recomendada |
|----|---------|-------------------|
| DS-04 | 1151 `:any` en backend | ACCEPT con plan: batch de 50 archivos/sprint |
| DS-05 | TomTom API key en frontend | FIX: regenerar key con restriccion de dominio |

#### 4.3 Verificacion Training Module

El modulo de Training esta **completo** segun el reconocimiento:

**Backend (100%):**
- Auth: kiosk, RFID, refresh token, dev login
- Roles: ALUMNO, INSTRUCTOR, ADMIN_TRAINING
- CRUD completo: kioscos, rutas, usuarios, tarjetas RFID
- Sesiones: start/finish, evaluacion, invalidacion
- Upload bulk: GPS, estabilidad, rotativo
- PDF export, exam config, audit trail
- Rate limiting en auth

**Frontend (100%):**
- KioskPage, StudentPage, TrainingViewerPage
- Admin: kioscos, rutas, usuarios, RFID, upload, comparador, audit
- Instructor: lista estudiantes, detalle, sesion, PDF

**Tests existentes:**
- Integration: `training.integration.test.ts`
- E2E: TC023 (kiosk session), TC025 (error handling), TC027 (completion)

**Verificacion necesaria:**
- [ ] Ejecutar `npm test -- --testPathPattern training` en nuevo servidor
- [ ] Ejecutar tests E2E de Playwright contra nuevo servidor
- [ ] Verificar que kiosk se conecta y autentica desde dispositivo real
- [ ] Verificar PDF export con datos reales

#### 4.4 Exit Criteria de la Auditoria

| Criterio | Umbral | Estado actual |
|----------|--------|--------------|
| CRITICAL abiertos | 0 | 1 (DS-03) — en plan |
| HIGH abiertos | <= 3 con plan documentado | 2 (DS-04 ACCEPT, DS-05 FIX) |
| Todos los hallazgos con owner | 100% | Pendiente |
| Risk Register firmado | SI | Pendiente |

#### Deliverable

- `docs/CALIDAD/AUDIT-CIERRE-v9.0.md` con todos los hallazgos cerrados o en Risk Register
- Tests de Training pasando en nuevo servidor

---

### FASE 5: Documentacion y GitHub Pages (3-5 dias)

**Objetivo:** Documentacion publica, navegable, verificable.

#### 5.1 Estructura del Site GH Pages

```
docs/
  index.html                          # Landing page (redirect o portal)
  reports/
    portfolio/                        # Ya existe — portfolio visual
  site/                               # NUEVO — documentacion tecnica
    index.html                        # Home del sitio de docs
    architecture/
      system-overview.html            # Diagrama E2E (firmware → backend → frontend)
      backend-architecture.html       # Express, middleware, services
      frontend-architecture.html      # React, Zustand, API layer
      database-schema.html            # Prisma schema visual
      training-module.html            # Arquitectura Training + Formacion
    security/
      security-posture.html           # Estado de seguridad actual
      audit-history.html              # Timeline de auditorias
      tls-configuration.html          # TLS everywhere — como y donde
      multi-tenant-isolation.html     # Como funciona el aislamiento de datos
      credential-management.html      # Politica de credenciales
    operations/
      deployment-guide.html           # Como desplegar
      server-setup.html               # Setup de VPS desde cero
      firmware-deployment.html        # Deploy a Raspberry Pi
      monitoring.html                 # Logs, health checks, alertas
      backup-recovery.html            # Backup y disaster recovery
    api/
      endpoints.html                  # Catalogo de endpoints
      websocket-protocol.html         # Protocolo WS command-center y alerts
      training-api.html               # API del modulo Training
    firmware/
      architecture.html               # Hilos, sensores, pipeline
      deployment.html                 # setup.py, deploy.py, systemd
      data-format.html                # Formato de archivos .txt
```

#### 5.2 Tecnologia del Site

**Opcion recomendada: MkDocs Material**

```yaml
# mkdocs.yml (raiz del repo)
site_name: DobackSoft V3 — Documentacion
site_url: https://hermoso92.github.io/dobackv2/
theme:
  name: material
  palette:
    primary: indigo
  features:
    - navigation.sections
    - navigation.expand
    - search.suggest
nav:
  - Home: index.md
  - Arquitectura:
    - Sistema completo: architecture/system-overview.md
    - Backend: architecture/backend.md
    - Frontend: architecture/frontend.md
    - Base de datos: architecture/database.md
    - Training: architecture/training.md
  - Seguridad:
    - Estado actual: security/posture.md
    - Historial de auditorias: security/audit-history.md
    - TLS: security/tls.md
    - Multi-tenant: security/multi-tenant.md
  - Operaciones:
    - Deployment: operations/deployment.md
    - Servidor: operations/server-setup.md
    - Firmware: operations/firmware.md
    - Monitoring: operations/monitoring.md
  - API:
    - Endpoints: api/endpoints.md
    - WebSocket: api/websocket.md
    - Training API: api/training.md
  - Firmware:
    - Arquitectura: firmware/architecture.md
    - Data format: firmware/data-format.md
  - Auditorias:
    - Cierre v9.0: audits/closure-v9.md
    - Historial: audits/history.md
```

**GH Pages workflow actualizado:**
```yaml
# .github/workflows/gh-pages.yml
name: Deploy docs to Pages
on:
  push:
    branches: [main]
    paths: ['docs/**', 'mkdocs.yml']
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - run: pip install mkdocs-material
      - run: mkdocs build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: site/
      - uses: actions/deploy-pages@v4
```

#### 5.3 Contenido por pagina

Cada pagina incluye:
- **Fecha de ultima verificacion** (no "creacion" — verificacion contra codigo real)
- **Links a archivos fuente** (GitHub links directos)
- **Diagramas** (Mermaid o ASCII — renderizados por MkDocs Material)
- **Estado** (badge: VERIFICADO / PENDIENTE / DESACTUALIZADO)

#### Deliverable

- `mkdocs.yml` en raiz del repo
- Contenido Markdown en `docs/`
- GH Pages workflow actualizado
- Site publicado y navegable

---

### FASE 6: Decomision del Servidor Viejo (1 dia)

**Objetivo:** El servidor viejo deja de existir.

**Pre-requisitos:**
- [ ] Nuevo servidor operativo >= 72h sin incidentes
- [ ] Todos los dispositivos subiendo datos al nuevo servidor
- [ ] DNS apuntando a nueva IP >= 48h
- [ ] Backup final del viejo servidor archivado

**Acciones:**
1. Cambiar DNS TTL a 60s (si no se hizo antes)
2. Esperar propagacion (48h)
3. `docker compose down` en viejo servidor
4. Revocar acceso SSH al viejo servidor
5. Solicitar decomision al proveedor (o mantener 30 dias como cold standby)

#### Deliverable

- Servidor viejo apagado
- DNS resuelve a nueva IP
- Credenciales viejas revocadas

---

## 5. Cronograma

```
Semana 1 (Abr 09-13):
  Fase 0: Evaluacion de compromiso        [2 dias]
  Fase 1: Preparacion nuevo servidor       [2-3 dias, paralelo]

Semana 2 (Abr 14-18):
  Fase 2: Migracion datos y servicios      [2-3 dias]
  Fase 3: Securizacion firmware            [2-3 dias, paralelo]

Semana 3 (Abr 21-25):
  Fase 4: Cierre de auditoria             [3-5 dias]
  Fase 5: Documentacion y GH Pages        [3-5 dias, paralelo]

Semana 4 (Abr 28-30):
  Fase 6: Decomision servidor viejo        [1 dia]
  Buffer + verificacion final
```

**Duracion total estimada:** 3-4 semanas

---

## 6. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigacion |
|--------|-------------|---------|-----------|
| Servidor ya comprometido con backdoor persistente | MEDIA | ALTO | Fase 0 forense antes de migrar datos |
| Datos en BD contaminados/modificados | BAJA | CRITICO | Comparar conteos y checksums pre/post migracion |
| Dispositivos en campo no se actualizan | MEDIA | ALTO | Rollback automatico del firmware si no hay red |
| Certificados TLS expiran sin renovacion | BAJA | MEDIO | Certbot auto-renewal + monitor |
| Downtime durante migracion | MEDIA | MEDIO | DNS gradual, mantener viejo server como fallback 72h |
| GH Pages leak de info sensible | BAJA | MEDIO | Review antes de publicar, no incluir credenciales |

---

## 7. Registro de Decisiones

| Decision | Alternativas | Elegida | Razon |
|----------|-------------|---------|-------|
| Servidor nuevo vs remediar in-situ | Remediar viejo | **Servidor nuevo** | No se puede confiar en un servidor potencialmente comprometido |
| SFTP vs FTPS para firmware | FTPS (ya implementado) | **Evaluar ambos** | FTPS ya codificado, SFTP mas seguro (no necesita vsftpd) |
| MkDocs vs Docusaurus para docs | HTML estatico, Docusaurus | **MkDocs Material** | Markdown puro, no requiere Node.js, theme profesional out-of-the-box |
| Squash migrations vs recrear schema | Recrear desde cero | **Squash a baseline** | Preserva historial, menos riesgo de perder constraints |
| Training: cerrar vs iterar | Seguir iterando | **Cerrar y documentar** | Ya esta completo — documentar y pasar a mantenimiento |

---

## 8. Definicion de "Terminado" (per-fase)

### Fase 0: DONE cuando
- Reporte forense escrito y archivado
- Decision tomada: migrar o remediar

### Fase 1: DONE cuando
- `ssh user@nuevo-vps` funciona
- `ufw status` muestra solo 22, 80, 443
- `certbot certificates` muestra cert valido
- `curl -I https://dominio` devuelve 200 + HSTS header

### Fase 2: DONE cuando
- `curl https://dominio/api/health` devuelve 200
- Conteo de registros en BD nueva coincide con vieja
- `wss://dominio/ws/command-center` acepta conexion con JWT valido
- Firmware sube archivo de prueba via SFTP/FTPS al nuevo servidor

### Fase 3: DONE cuando
- `git log --oneline main` contiene todos los fixes
- Tag `v2.0.0` creado y pusheado
- Al menos 1 dispositivo en campo subiendo datos al nuevo servidor
- `setup.py` de `main` no crashea (test manual o en CI)

### Fase 4: DONE cuando
- 0 CRITICAL abiertos en auditoria
- Risk Register firmado para HIGH aceptados
- Tests de Training pasan
- `docs/CALIDAD/AUDIT-CIERRE-v9.0.md` archivado

### Fase 5: DONE cuando
- `https://hermoso92.github.io/dobackv2/` carga y es navegable
- >= 10 paginas de contenido
- Todas las paginas tienen "fecha de verificacion"

### Fase 6: DONE cuando
- DNS resuelve a nueva IP
- `ssh user@viejo-vps` rechaza conexion o no resuelve
- 0 credenciales viejas activas

---

## 9. Persistencia y Trazabilidad

### Donde se documenta que

| Tipo de informacion | Donde vive | Por que ahi |
|--------------------|-----------|-------------|
| PRD (este documento) | `docs/PRD-OPERACION-FORTALEZA.md` | Fuente de verdad del plan |
| Reporte forense | `docs/CALIDAD/FORENSE-VPS-2026-04.md` | Evidencia de auditoria |
| Hallazgos de auditoria | `docs/CALIDAD/AUDIT-*` | Historial auditable |
| Estado de seguridad actual | GH Pages `/security/posture` | Visible para clientes/equipo |
| Arquitectura del sistema | GH Pages `/architecture/*` | Documentacion publica |
| Decisiones de arquitectura | Engram (`topic_key: decision/*`) | Contexto cross-session |
| Config del nuevo servidor | Engram (`topic_key: infra/nuevo-vps`) | No en repo (sensible) |
| Credenciales | `.env` en servidor (NUNCA en repo) | Seguridad |
| Progreso de fases | Este PRD (checkboxes) + engram | Tracking |

---

*Operacion Fortaleza — porque lo que tenemos vale demasiado para perderlo por un descuido.*
