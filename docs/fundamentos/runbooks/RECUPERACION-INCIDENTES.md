# Runbook de recuperación ante incidentes

> Primera iteración. Procedimientos de recuperación para los escenarios más frecuentes. Ampliar a medida que aparezcan nuevos incidentes.

**Fecha última revisión:** 2026-04-16

---

## Escenario 1 — Backend no responde

### Síntomas
- Frontend muestra errores de red
- `GET /api/health` devuelve 5xx o timeout
- Healthcheck Docker del servicio `backend` está en estado `unhealthy`

### Diagnóstico

```bash
# 1. Estado de los contenedores
docker compose ps

# 2. Logs recientes del backend
docker compose logs --tail 200 backend

# 3. Uso de memoria (el límite son 2 GB)
docker stats --no-stream backend
```

### Recuperación

1. **Si el contenedor está en `restarting` loop:**
   - Revisar logs: error de conexión a BD, secreto faltante, `prisma:generate` pendiente
   - Verificar que `.env` contiene `JWT_SECRET`, `JWT_REFRESH_SECRET`, `REDIS_PASSWORD`
   - Reiniciar explícitamente: `docker compose restart backend`

2. **Si el contenedor está `unhealthy` pero corriendo:**
   - Posible deadlock o saturación. Obtener heap dump si es reproducible
   - `docker compose restart backend` como paliativo inmediato
   - Investigar causa raíz en los logs antes del reinicio

3. **Si el problema es tras un deploy reciente:**
   - Considerar rollback a la imagen previa: `BACKEND_IMAGE=ghcr.io/hermoso92/dobacksoft-backend:<tag-anterior> docker compose up -d backend`

---

## Escenario 2 — Valhalla no responde o arranca muy lento

### Síntomas
- Procesamiento de sesiones no avanza
- Logs del backend muestran timeouts contra `http://valhalla:8002`
- Healthcheck del servicio `valhalla` en `starting` durante más de 10 minutos

### Diagnóstico

```bash
# Logs del contenedor Valhalla
docker compose logs --tail 200 valhalla

# Healthcheck manual
curl -sf http://127.0.0.1:8002/status
```

### Recuperación

1. **Si está en arranque en frío (`start_period: 600s`):** esperar. Es normal en el primer arranque con tiles grandes.

2. **Si no arranca:**
   - Verificar volumen `valhalla_data` — puede haberse corrompido
   - Reconstruir tiles: `docker compose up -d --force-recreate valhalla` (tarda hasta 10 min)

3. **Si Valhalla está indisponible de forma prolongada:** el sistema **sigue operando con el motor local de límites de velocidad** (ver ADR-0003). Confirmar en logs que `LocalSpeedLimitService` está resolviendo correctamente.

---

## Escenario 3 — Redis saturado

### Síntomas
- Errores de `OOM` en Redis
- Jobs de BullMQ no se encolan o se quedan trabados
- Caché no sirve datos (o sirve valores viejos)

### Diagnóstico

```bash
# Uso de memoria de Redis
docker compose exec redis redis-cli -a $REDIS_PASSWORD INFO memory | grep used_memory_human

# Número de claves por patrón
docker compose exec redis redis-cli -a $REDIS_PASSWORD --scan --pattern 'bull:*' | wc -l
```

### Recuperación

1. **Memoria sobre el 80% de los 256 MB:**
   - La política `allkeys-lru` debe gestionar automáticamente, pero si falla:
   - `FLUSHDB` puede resolverlo rápido pero **pierde jobs en cola** → usar solo si los jobs son idempotentes y recuperables desde BD
   - Revisar ADR-0005: si el patrón se repite, plantear separar instancias cache/colas

2. **Jobs atascados en BullMQ:**
   - Listar jobs: usar Bull Board o similar
   - Reintentar fallidos: `bullmq` tiene API para `retry()`

---

## Escenario 4 — Base de datos con problemas

### Síntomas
- Backend pierde conexión a PostgreSQL
- Queries lentas masivamente
- Errores de `lock timeout` o `deadlock`

### Diagnóstico

```bash
# Estado de conexiones activas
docker compose exec db psql -U $POSTGRES_USER -d $POSTGRES_DB -c \
  "SELECT count(*) FROM pg_stat_activity;"

# Queries lentas actualmente en ejecución
docker compose exec db psql -U $POSTGRES_USER -d $POSTGRES_DB -c \
  "SELECT pid, now() - query_start AS duration, query FROM pg_stat_activity \
   WHERE state = 'active' ORDER BY duration DESC LIMIT 10;"
```

### Recuperación

1. **Si hay deadlocks persistentes:**
   - Identificar queries involucradas con `pg_stat_activity`
   - Matar la query más antigua si bloquea al resto: `SELECT pg_cancel_backend(<pid>);`
   - Investigar patrón en logs; posible que una migración quedó a medias

2. **Si el pool de Prisma se quedó sin conexiones:**
   - Reiniciar backend: `docker compose restart backend`
   - Revisar si `DOBACK_DB_MAX_CONNECTIONS` está bien dimensionado (default `10`)

3. **Restauración desde backup:**
   - Los volcados están en `./backups/dobacksoft_<timestamp>.sql.gz` (retención 7 días)
   - Restaurar:
     ```bash
     gunzip < ./backups/dobacksoft_<timestamp>.sql.gz | \
       docker compose exec -T db psql -U $POSTGRES_USER -d $POSTGRES_DB
     ```
   - **Ensayar restauración en entorno aislado** periódicamente. Un backup sin verificación no es un backup válido.

---

## Escenario 5 — Subsistema FleetMind (IA) responde mal o cuesta mucho

### Síntomas
- Latencia alta en endpoints `/api/ai/*`
- Coste mensual del proveedor LLM subiendo desproporcionadamente
- Respuestas del asistente incoherentes o fuera de contexto

### Diagnóstico

1. Revisar `AIUsageLog` en BD: ¿quién consume más? ¿qué tipos de consulta dominan?
2. Verificar `RetrievalService`: ¿está recuperando chunks correctos?
3. Confirmar aislamiento tenant: ¿el `organizationId` del solicitante se está aplicando antes de llamar al modelo?

### Recuperación

1. **Si una organización consume en exceso:** aplicar rate-limit específico en middleware del endpoint `/api/ai/chat`
2. **Si respuestas son incoherentes:** revisar la calidad de los chunks indexados; reindexar con `ChunkingService` si procede
3. **Si el proveedor LLM está caído:** degradación elegante; el sistema principal sigue funcionando sin FleetMind

---

## Después de cualquier incidente significativo

1. Documentar el incidente siguiendo el patrón de las auditorías internas:
   - **BASELINE:** qué estado tenía el sistema antes
   - **FINDINGS:** qué se observó durante el incidente
   - **CLOSURE:** qué se hizo para resolverlo
2. Actualizar este runbook si el incidente revela un escenario no cubierto
3. Si la causa raíz es reproducible: añadir test automatizado que prevenga regresión

---

## Pendientes

- [ ] Escenario específico de fallo de CI/CD (pipeline GitHub Actions)
- [ ] Escenario específico de fallo de frontend (problema de build, caché de navegador)
- [ ] Escenario específico de fallo del servicio `db-backup`
- [ ] Integrar con algún canal de alertas (Slack / email) para notificación automática
