# 🔍 Diagnóstico: "En el VPS sigue sin funcionar"

Guía para localizar por qué algo funciona en local pero no en el VPS.

---

## 1. ¿Qué exactamente no funciona?

| Síntoma | Sección |
|---------|---------|
| La app no carga / error 502/503 | [§2](#2-app-no-carga) |
| El deploy no se ejecuta o falla | [§3](#3-deploy-no-se-ejecuta) |
| El reporte organizacional (velocidad en resumen = 0) | [§4](#4-reporte-organizacional-resumen-a-0) |
| Login / auth falla | [§5](#5-login-auth) |
| Otro comportamiento distinto a local | [§6](#6-otros) |

---

## 2. App no carga

### 2.1 Comprobar que los contenedores están corriendo

```bash
# Conectar al VPS
ssh usuario@tu-vps

# Si usas Docker:
cd /opt/dobacksoft  # o /root/dobacksoft
docker compose ps

# Deberías ver: backend, frontend, db (y quizá redis, valhalla) en estado "Up"
```

### 2.2 Logs del backend

```bash
docker compose logs backend --tail 100
# o si usas PM2:
pm2 logs dobacksoft-backend --lines 100
```

### 2.3 Health del backend

```bash
curl -s http://localhost:9998/health
# o desde fuera:
curl -s https://tu-dominio.com/api/health
```

Si responde 200 con `{"status":"healthy"}` el backend está bien.

### 2.4 Frontend / Nginx

```bash
# Si usas Nginx:
sudo nginx -t
sudo systemctl status nginx

# Si el frontend está en /var/www/html (deploy.sh):
ls -la /var/www/html
```

---

## 3. Deploy no se ejecuta

### 3.1 GitHub Actions

1. Ve a: https://github.com/hermoso92/dobackv2/actions
2. Revisa el último workflow "Deploy to Production"
3. Si **no se ejecutó** al hacer push: comprueba que el push fue a `main`
4. Si **falló**: abre el job que falló y revisa los logs

### 3.2 Self-hosted runner

El deploy corre en un **runner self-hosted** en el VPS. Si el runner está apagado o desconectado:

- El job "Deploy to VPS" quedará en cola o fallará
- Comprueba en GitHub: Settings → Actions → Runners
- En el VPS, el servicio del runner debe estar activo

### 3.3 Cambios no detectados

El workflow solo construye backend/frontend si cambian archivos en:

- `backend/**` o `prisma/**` → build backend
- `frontend/**` → build frontend

Si solo cambiaste `backend/src/services/PDFExportService.ts`, **sí** se detecta (está en backend/**).  
Para forzar build de todo: modifica algo en `docker-compose.yml` o `.github/workflows/` (marca "critical").

### 3.4 Imágenes Docker (GHCR)

```bash
# En el VPS, ver qué imagen usa el backend
docker inspect dobacksoft-backend --format '{{.Config.Image}}'

# Debería ser algo como: ghcr.io/hermoso92/dobacksoft-backend:SHA
# Si sigue en :latest o un SHA viejo, el deploy no actualizó
```

---

## 4. Reporte organizacional: resumen a 0 (local OK, VPS no)

Si en local el resumen de velocidad va bien pero en el VPS sale 0:

### 4.1 Verificar que el backend está actualizado

```bash
# En el VPS
docker inspect dobacksoft-backend --format '{{.Config.Image}}'
# Debe ser algo como: ghcr.io/hermoso92/dobacksoft-backend:8683800 (o SHA más reciente)
# Compara con el último commit en main en GitHub
```

Si la imagen es antigua, forzar rebuild: haz un cambio en `docker-compose.yml` (ej. un comentario) y push. Eso marca "critical" y reconstruye todo.

### 4.2 Revisar logs al generar el PDF en el VPS

Genera el reporte desde el VPS y luego:

```bash
docker compose logs backend --tail 300 | grep -E "computeOrgSummary|org-vehicles-incidents|Fichas por vehículo"
```

Si ves `computeOrgSummary: resumen velocidad=0` con `sampleSpeedLeve`, `sampleSpeedModerado`, etc.:
- Si todos son 0 y `sampleSpeedByRoadTypeLen` es 0 → **no hay datos de velocidad en la BD del VPS**
- Si `sampleSpeedByRoadTypeLen` > 0 pero los agregados son 0 → posible bug en el fallback (reportar)

### 4.3 Datos distintos en la BD del VPS

En el VPS la BD puede tener:

- Menos o ningún dato en `speed_violations`
- `durationConsecutiveIntervalsSeconds` NULL en violaciones legacy
- Menos sesiones procesadas que en local

**Comprobar en el VPS:**

```bash
docker compose exec db psql -U postgres -d dobacksoft -c "
  SELECT COUNT(*) as total,
         COUNT(\"durationConsecutiveIntervalsSeconds\") as con_duracion
  FROM speed_violations
  WHERE timestamp >= NOW() - INTERVAL '90 days';
"
```

Si `con_duracion` es 0 o mucho menor que `total`, las violaciones no tienen duración persistida. Opciones:

- Regenerar violaciones con el script correspondiente
- Usar **"PDF con recálculo"** en el reporte (botón "PDF con recálculo" en el diálogo) para recalcular sesiones legacy

### 4.4 Resumen de causas probables

| Causa | Cómo comprobarlo |
|-------|------------------|
| Backend desactualizado | `docker inspect` → SHA de imagen |
| Sin datos de velocidad en VPS | Query `speed_violations` → con_duracion |
| Violaciones sin duration persistida | Usar "PDF con recálculo" |

---

## 5. Login / Auth

- Comprobar que `JWT_SECRET` y `JWT_REFRESH_SECRET` están definidos en el `.env` del backend
- Comprobar CORS: `CORS_ORIGIN` o `FRONTEND_URL` debe coincidir con la URL del frontend
- Revisar cookies: si el frontend está en HTTPS y el backend en HTTP (o distinto dominio), las cookies pueden no enviarse

---

## 6. Otros

### Checklist rápido

- [ ] Último push a `main` hecho
- [ ] GitHub Actions: workflow completado sin errores
- [ ] Runner self-hosted activo
- [ ] Contenedores `Up` en el VPS
- [ ] `curl /health` responde 200
- [ ] Variables de entorno correctas en el VPS
- [ ] BD accesible y migraciones aplicadas

### Comandos útiles en el VPS

```bash
# Estado de contenedores
docker compose ps

# Logs backend (últimas 50 líneas)
docker compose logs backend --tail 50

# Reiniciar solo backend (tras cambio de env o código)
docker compose up -d backend

# Ver imagen actual del backend
docker inspect dobacksoft-backend --format '{{.Config.Image}}'

# Ejecutar migraciones a mano
docker compose run --rm backend npx prisma migrate deploy --schema=prisma/schema.prisma
```

---

## Resumen

1. **App no carga** → Revisar contenedores, logs y health.
2. **Deploy no corre** → Revisar Actions, runner y detección de cambios.
3. **Reporte resumen a 0** → Verificar imagen actualizada y datos en `speed_violations`.
4. **Auth** → Revisar JWT, CORS y cookies.

Si tras esto sigue fallando, indica: qué ves exactamente (mensaje, pantalla, error), en qué URL y qué aparece en los logs del backend.
