# Guía de Testing: Redis + BullMQ

**Fecha:** 2026-01-13  
**Objetivo:** Guía para probar la implementación de Redis y BullMQ

---

## Testing de Caché

### 1. Test de Velocidad

**Objetivo:** Verificar que el caché mejora la velocidad de respuesta

**Pasos:**

1. **Primera llamada (sin caché):**
   ```bash
   # Medir tiempo de respuesta
   curl -w "\nTime: %{time_total}s\n" \
     -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/kpis/summary?organizationId=org-123
   ```
   - Debe ser lenta: ~800-1200 ms
   - Header `X-Cache: MISS`

2. **Segunda llamada (con caché):**
   ```bash
   # Misma llamada inmediatamente después
   curl -w "\nTime: %{time_total}s\n" \
     -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/kpis/summary?organizationId=org-123
   ```
   - Debe ser rápida: ~2-5 ms
   - Header `X-Cache: HIT`

**Resultado esperado:** Mejora de 200-500x en velocidad

---

### 2. Test de Persistencia

**Objetivo:** Verificar que el caché persiste entre reinicios

**Pasos:**

1. **Guardar en caché:**
   ```bash
   curl -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/kpis/summary?organizationId=org-123
   ```

2. **Reiniciar servidor:**
   ```bash
   # Detener backend
   # Iniciar backend de nuevo
   ```

3. **Verificar caché persiste:**
   ```bash
   curl -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/kpis/summary?organizationId=org-123
   ```
   - Debe ser rápida: ~2-5 ms
   - Header `X-Cache: HIT`

**Resultado esperado:** Caché persiste después del reinicio

---

### 3. Test de Invalidación

**Objetivo:** Verificar que el caché se invalida correctamente

**Pasos:**

1. **Guardar en caché:**
   ```bash
   curl -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/kpis/summary?organizationId=org-123
   ```

2. **Invalidar caché:**
   ```bash
   # Subir un archivo o modificar datos
   curl -X POST -H "Authorization: Bearer TOKEN" -H "Content-Type: application/json" \
     -d "{}" http://localhost:9998/api/admin/process-all-cmadrid
   ```

3. **Verificar caché invalidado:**
   ```bash
   curl -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/kpis/summary?organizationId=org-123
   ```
   - Debe ser lenta: ~800-1200 ms (recalcula)
   - Header `X-Cache: MISS`

**Resultado esperado:** Caché se invalida y se recalcula

---

## Testing de BullMQ

### 1. Test de Programación

**Objetivo:** Verificar que los reportes se programan correctamente

**Pasos:**

1. **Programar reporte:**
   ```bash
   curl -X POST -H "Authorization: Bearer TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "module": "stability",
       "template": "daily-summary",
       "schedule": {
         "frequency": "daily",
         "time": "08:00",
         "timezone": "Europe/Madrid"
       }
     }' \
     http://localhost:9998/api/reports/schedule
   ```

2. **Verificar trabajo en cola:**
   ```bash
   curl -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/observability/cache-queue-metrics
   ```
   - Debe mostrar `delayed: 1` o trabajo en cola

**Resultado esperado:** Trabajo se programa correctamente

---

### 2. Test de Ejecución

**Objetivo:** Verificar que los reportes se ejecutan automáticamente

**Pasos:**

1. **Programar reporte para ejecutarse pronto:**
   ```bash
   # Programar para ejecutarse en 1 minuto
   curl -X POST -H "Authorization: Bearer TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "module": "stability",
       "template": "daily-summary",
       "schedule": {
         "frequency": "0 * * * *",
         "pattern": "0 * * * *"
       }
     }' \
     http://localhost:9998/api/reports/schedule
   ```

2. **Esperar 1 minuto**

3. **Verificar reporte generado:**
   ```bash
   curl -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/reports
   ```
   - Debe aparecer un reporte nuevo con `status: "READY"`

**Resultado esperado:** Reporte se genera automáticamente

---

### 3. Test de Cancelación

**Objetivo:** Verificar que los reportes se pueden cancelar

**Pasos:**

1. **Programar reporte:**
   ```bash
   # Obtener jobId de la respuesta anterior
   JOB_ID="report-job-id"
   ```

2. **Cancelar reporte:**
   ```bash
   curl -X DELETE -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/reports/$JOB_ID
   ```

3. **Verificar cancelación:**
   ```bash
   curl -H "Authorization: Bearer TOKEN" \
     http://localhost:9998/api/observability/cache-queue-metrics
   ```
   - El trabajo no debe aparecer en la cola

**Resultado esperado:** Trabajo se cancela correctamente

---

## Testing de Rendimiento

### Métricas a Medir

| Endpoint | Sin Caché | Con Caché | Mejora Esperada |
|----------|-----------|-----------|-----------------|
| `/api/kpis/summary` | 800-1200 ms | 2-5 ms | 200-500x |
| `/api/hotspots/critical` | 2000-5000 ms | 5-10 ms | 400-1000x |
| `/api/sessions` | 500-800 ms | 3-8 ms | 100-200x |

### Script de Testing

```bash
#!/bin/bash
# test-performance.sh

TOKEN="your-token-here"
BASE_URL="http://localhost:9998"

echo "=== Testing Performance ==="

# Test 1: KPIs sin caché
echo "1. KPIs sin caché:"
time curl -s -H "Authorization: Bearer $TOKEN" \
  "$BASE_URL/api/kpis/summary?organizationId=org-123" > /dev/null

# Test 2: KPIs con caché
echo "2. KPIs con caché:"
time curl -s -H "Authorization: Bearer $TOKEN" \
  "$BASE_URL/api/kpis/summary?organizationId=org-123" > /dev/null

# Test 3: Hotspots sin caché
echo "3. Hotspots sin caché:"
time curl -s -H "Authorization: Bearer $TOKEN" \
  "$BASE_URL/api/hotspots/critical-points?organizationId=org-123" > /dev/null

# Test 4: Hotspots con caché
echo "4. Hotspots con caché:"
time curl -s -H "Authorization: Bearer $TOKEN" \
  "$BASE_URL/api/hotspots/critical-points?organizationId=org-123" > /dev/null
```

---

## Verificación de Estado

### Redis

```bash
# Verificar conexión
redis-cli ping
# Debe responder: PONG

# Ver estadísticas
redis-cli info stats
```

### BullMQ

```bash
# Ver métricas desde API
curl -H "Authorization: Bearer TOKEN" \
  http://localhost:9998/api/observability/cache-queue-metrics
```

---

## Checklist de Testing

### Caché

- [ ] Primera llamada es lenta (sin caché)
- [ ] Segunda llamada es rápida (con caché)
- [ ] Caché persiste después de reiniciar servidor
- [ ] Caché se invalida al modificar datos
- [ ] Headers `X-Cache: HIT/MISS` funcionan correctamente

### BullMQ

- [ ] Reportes se programan correctamente
- [ ] Reportes se ejecutan automáticamente
- [ ] Reportes se pueden cancelar
- [ ] Trabajos fallidos se reintentan
- [ ] Estadísticas de cola son correctas

### Rendimiento

- [ ] KPIs: mejora de 200-500x
- [ ] Hotspots: mejora de 400-1000x
- [ ] Sesiones: mejora de 100-200x
- [ ] Carga BD reducida >75% (múltiples instancias)

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
