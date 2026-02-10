# HTTPS con Nginx y Let's Encrypt (Opción B – Docker en VPS)

Guía para poner **Nginx** en el host del VPS como reverse proxy en **80/443** y obtener un certificado **Let's Encrypt** para `https://srv844849.hstgr.cloud`. La app seguirá corriendo en Docker (frontend :5174, backend :9998); Nginx redirigirá el tráfico externo.

**En el repo tienes:**
- **Config de Nginx:** `scripts/deploy/nginx-dobacksoft-https.conf` (lista para copiar al VPS).
- **Script automático:** `scripts/deploy/setup-https-nginx-vps.sh` (instala Nginx/Certbot, copia config, activa sitio, ejecuta Certbot). Ejecutar en el VPS desde la raíz del proyecto.

---

## Opción rápida: ejecutar el script en el VPS

En el VPS, con el proyecto en `/root/dobacksoft` y Docker ya corriendo:

```bash
cd /root/dobacksoft
chmod +x scripts/deploy/setup-https-nginx-vps.sh
./scripts/deploy/setup-https-nginx-vps.sh
```

Si usas otro dominio (no `srv844849.hstgr.cloud`), pásalo como argumento:

```bash
./scripts/deploy/setup-https-nginx-vps.sh midominio.com
```

El script pide email para Let's Encrypt y aceptación de términos. Al terminar, actualiza el `.env` (CORS_ORIGIN y FRONTEND_URL a `https://...`) y reinicia el backend como indica el mensaje final del script. Luego sigue con el **Paso 4** y **Paso 5** de esta guía (actualizar .env y comprobar HTTPS).

---

## Requisitos previos

- Opción B ya funcionando: Docker con backend, frontend, db, redis en el VPS.
- El hostname **srv844849.hstgr.cloud** debe apuntar a la IP del VPS (DNS del proveedor). Si es un subdominio del hosting (ej. Hostinger), suele estar ya configurado.
- Puertos **80** y **443** libres en el VPS (no usados por otro servicio).

---

## Paso 1 – Instalar Nginx y Certbot en el VPS

En el VPS (SSH):

```bash
sudo apt-get update
sudo apt-get install -y nginx certbot python3-certbot-nginx
```

Comprueba:

```bash
nginx -v
certbot --version
```

---

## Paso 2 – Crear la configuración de Nginx

**Opción A – Copiar desde el repo (recomendado):** Si el proyecto está en el VPS (ej. `/root/dobacksoft`), copia el archivo que ya está en el repo:

```bash
sudo cp /root/dobacksoft/scripts/deploy/nginx-dobacksoft-https.conf /etc/nginx/sites-available/dobacksoft
```

**Opción B – Crear a mano:** Crear el sitio para tu dominio. Sustituye `srv844849.hstgr.cloud` si usas otro.

```bash
sudo nano /etc/nginx/sites-available/dobacksoft
```

Pega esta configuración (primero **sin SSL**; Certbot añadirá SSL después):

```nginx
# DobackSoft – reverse proxy a Docker (frontend 5174, backend 9998)
# Certbot añadirá después el bloque listen 443 ssl y los certificados.

server {
    listen 80;
    server_name srv844849.hstgr.cloud;

    client_max_body_size 100M;

    # Frontend (todo lo que no sea /api)
    location / {
        proxy_pass http://127.0.0.1:5174;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Backend API
    location /api {
        proxy_pass http://127.0.0.1:9998;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
```

Guarda (Ctrl+O, Enter, Ctrl+X).

Activa el sitio y comprueba la configuración:

```bash
sudo ln -sf /etc/nginx/sites-available/dobacksoft /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

Prueba en el navegador: **http://srv844849.hstgr.cloud** (sin puerto). Debe mostrarse la app. Si no, revisa que los contenedores estén Up (`docker compose ps`) y que el firewall permita el puerto 80.

---

## Paso 3 – Obtener el certificado SSL (Let's Encrypt)

En el VPS:

```bash
sudo certbot --nginx -d srv844849.hstgr.cloud
```

- Certbot pedirá un email para avisos de renovación (opcional).
- Acepta los términos si lo pide.
- Si todo va bien, Certbot modificará la config de Nginx y habilitará **HTTPS** y la redirección de HTTP → HTTPS.

Comprueba la renovación automática:

```bash
sudo certbot renew --dry-run
```

Si el dry-run termina sin error, las renovaciones futuras están bien configuradas.

---

## Paso 4 – Actualizar CORS y FRONTEND_URL en el .env

La URL pública de la app pasa a ser **https** y **sin puerto** (443). En el VPS, edita el `.env` del proyecto:

```bash
nano /root/dobacksoft/.env
```

Cambia (o añade) estas líneas para que coincidan con la URL HTTPS:

```env
CORS_ORIGIN=https://srv844849.hstgr.cloud
FRONTEND_URL=https://srv844849.hstgr.cloud
```

Guarda el archivo. Reinicia el backend para que cargue los nuevos valores:

```bash
cd /root/dobacksoft
docker compose up -d backend
```

---

## Paso 5 – Comprobar HTTPS

1. En el navegador abre **https://srv844849.hstgr.cloud** (sin `:5174`).
2. Comprueba que el candado aparezca y que no haya avisos de certificado.
3. Haz login y una prueba rápida (navegar, una petición a la API).
4. Comprueba que **http://srv844849.hstgr.cloud** redirija a **https**.

---

## Paso 6 (opcional) – Firewall: solo 22, 80 y 443

Si quieres que no se acceda directamente a los puertos 5174 y 9998 desde fuera (solo a través de Nginx):

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

No hace falta abrir 5174 ni 9998: el tráfico entra por 80/443 y Nginx hace proxy a localhost.

---

## Resumen

| Paso | Acción |
|------|--------|
| 1 | Instalar `nginx` y `certbot python3-certbot-nginx` |
| 2 | Crear `/etc/nginx/sites-available/dobacksoft` (proxy a 5174 y 9998), activar sitio, `nginx -t`, `reload nginx` |
| 3 | `certbot --nginx -d srv844849.hstgr.cloud` |
| 4 | En `.env`: `CORS_ORIGIN` y `FRONTEND_URL` = `https://srv844849.hstgr.cloud` → `docker compose up -d backend` |
| 5 | Probar https://srv844849.hstgr.cloud y login |
| 6 | (Opcional) `ufw` solo 22, 80, 443 |

---

## Si algo falla

- **Certbot dice que no puede verificar el dominio:** Comprueba que `srv844849.hstgr.cloud` resuelva a la IP del VPS (`ping srv844849.hstgr.cloud`) y que el puerto 80 esté abierto desde internet.
- **502 Bad Gateway:** Nginx no llega a los contenedores. Comprueba `docker compose ps` y que backend y frontend estén en **Up**; revisa `curl -s http://127.0.0.1:5174` y `curl -s http://127.0.0.1:9998/api/health` en el VPS.
- **CORS o sesión después de HTTPS:** Asegúrate de haber actualizado `CORS_ORIGIN` y `FRONTEND_URL` a `https://srv844849.hstgr.cloud` y de haber reiniciado el backend.

Documentación relacionada: [QUE-HACER-PASO-A-PASO.md](QUE-HACER-PASO-A-PASO.md), [REPASO-DESDE-CERO-OPCION-B.md](REPASO-DESDE-CERO-OPCION-B.md).
