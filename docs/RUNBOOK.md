# DobackSoft — Runbook Operativo

Procedimientos para operar el sistema en producción sin depender de una persona.

**VPS:** `srv844849.hstgr.cloud` | **SSH alias:** `dobacksoft-vps` | **RAM:** 2GB

---

## 1. Arrancar el stack completo

### Desarrollo (macOS/Linux)
```bash
./iniciar.sh           # Levanta Docker + backend + frontend
./iniciar.sh --stop    # Para todo
```

### Producción (VPS)
```bash
ssh dobacksoft-vps
cd /opt/dobacksoft
docker compose up -d   # Levanta todo (PostgreSQL+PostGIS, Redis, Valhalla, backend, frontend)
docker compose ps      # Verificar que todos estén "Up"
```

**Health check:** `curl http://localhost:9998/api/health` debe retornar `200 OK`.

---

## 2. Deploy a producción

El deploy es automático via GitHub Actions (`.github/workflows/deploy.yml`):

1. Push a `main` → CI corre tests + build
2. Si CI verde → deploy automático a VPS
3. Verificar: `ssh dobacksoft-vps "docker compose ps"` — containers restartados

### Deploy manual (emergencia)
```bash
ssh dobacksoft-vps
cd /opt/dobacksoft
git pull origin main
docker compose build backend frontend
docker compose up -d
docker compose logs -f --tail=50   # Verificar arranque
```

### Rollback
```bash
ssh dobacksoft-vps
cd /opt/dobacksoft
git log --oneline -5               # Encontrar commit anterior bueno
git checkout <commit-hash>
docker compose build backend frontend
docker compose up -d
```

---

## 3. Base de datos

### Backup (automático)
El sidecar `pg_dump` en `docker-compose.yml` hace backup diario. Los dumps se guardan en el volume de backups.

```bash
# Ver backups existentes
ssh dobacksoft-vps
docker exec postgres ls /backups/

# Backup manual
docker exec postgres pg_dump -U dobacksoft dobacksoft_db > backup_$(date +%Y%m%d).sql
```

### Restore
```bash
# Desde un dump
docker exec -i postgres psql -U dobacksoft dobacksoft_db < backup_YYYYMMDD.sql

# Si la BD está corrupta, recrear
docker compose down -v  # CUIDADO: borra datos
docker compose up -d
# Restaurar desde último backup
```

### Prisma
```bash
# Ver estado de migraciones
cd backend && npx prisma migrate status --schema=../prisma/schema.prisma

# Generar cliente después de cambios al schema
cd backend && npm run prisma:generate

# NUNCA usar migrate dev en producción — usar db push
cd backend && npx prisma db push --schema=../prisma/schema.prisma
```

---

## 4. Pipeline de ingesta bloqueado

### Diagnóstico
```bash
# Ver estado de jobs BullMQ
ssh dobacksoft-vps
docker exec redis redis-cli KEYS "bull:*"

# Ver si hay lock de scan activo
docker exec redis redis-cli GET "ingestion:scan:lock"
```

### Fix: scan bloqueado por lock
```bash
# Liberar lock manualmente
docker exec redis redis-cli DEL "ingestion:scan:lock"

# Verificar que el scan se reanuda
curl -X POST http://localhost:9998/api/ingestion/scan \
  -H "Authorization: Bearer <admin-token>"
```

### Fix: jobs en estado failed
```bash
# Ver jobs fallidos
docker exec redis redis-cli LRANGE "bull:ingestion:failed" 0 10

# Limpiar queue y reiniciar
docker exec redis redis-cli DEL "bull:ingestion:failed"
docker compose restart backend
```

---

## 5. Logs

### Backend logs
```bash
ssh dobacksoft-vps
docker compose logs backend --tail=100 -f       # Tiempo real
docker compose logs backend --since="1h" > logs.txt  # Última hora
```

### Filtrar por nivel
```bash
docker compose logs backend 2>&1 | grep "error"   # Solo errores
docker compose logs backend 2>&1 | grep "warn"    # Warnings
```

### Frontend (no hay logs server-side — ver en browser DevTools)

---

## 6. Regenerar KPIs para un vehículo

```bash
cd backend

# Regenerar eventos de estabilidad
npx tsx src/scripts/regenerate-events.ts --vehicleId=<uuid>

# Regenerar KPIs
npx tsx src/scripts/regenerate-kpis.ts --vehicleId=<uuid>

# Verificar resultado
npx tsx src/scripts/verify-kpis.ts --vehicleId=<uuid>
```

**NOTA:** Los scripts en `src/scripts/` se ejecutan con `tsx`, NO con `ts-node` ni `node`.

---

## 7. Valhalla (map matching) caído

### Diagnóstico
```bash
ssh dobacksoft-vps
docker compose ps valhalla   # ¿Está "Up"?
curl http://localhost:8002/status  # ¿Responde?
```

### Fix
```bash
docker compose restart valhalla
# Valhalla tarda hasta 600 segundos en arrancar (carga OSM data)
# Esperar y verificar: curl http://localhost:8002/status
```

### Si Valhalla no arranca
El sistema funciona SIN Valhalla — cae a límites estáticos de velocidad. Los speed analysis serán menos precisos pero no se caen.

---

## 8. OOM (Out of Memory)

El VPS tiene **2GB RAM**. Si algo consume demasiado:

```bash
# Ver uso de memoria por container
docker stats --no-stream

# Container con más memoria
docker stats --no-stream --format "{{.Name}}: {{.MemUsage}}" | sort -t: -k2 -hr
```

### Fix inmediato
```bash
# Reiniciar el container problemático
docker compose restart <container-name>

# Si es el backend por un query pesado, matar el proceso Node
docker compose restart backend
```

### Prevención
- Límite de 2GB por container en docker-compose
- Queries pesadas deben ser paginadas
- No correr reingest completo sin monitorear memoria

---

## Puertos fijos

| Servicio | Puerto |
|----------|:------:|
| Backend API | 9998 |
| Frontend | 5174 |
| PostgreSQL | 5432 |
| Redis | 6379 |
| Valhalla | 8002 |

**NUNCA cambiar estos puertos** sin actualizar docker-compose, frontend/src/config/api.ts, y backend config.

---

## Contacto

**Owner:** Antonio Hermoso (ia@cosigein.es)
**Repo:** dobackv2
**Auditoría vigente:** docs/CALIDAD/AUDIT-v13-INTEGRAL/
