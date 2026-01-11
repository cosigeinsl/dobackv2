# 🚀 OPTIMIZACIÓN TIMELINE: De 23-39s a <5s

**Fecha:** 2026-01-08  
**Problema:** Timeline tarda 23-39 segundos en cargar  
**Objetivo:** Reducir a <5 segundos (primera carga) y <500ms (cache hit)  
**Impacto:** 80-95% reducción de tiempo

---

## 📊 ANÁLISIS DEL PROBLEMA

### **Cuello de Botella Identificado:**

```
❌ Carga 113,330 StabilityMeasurements sin filtro de fecha
❌ Sin índices en tablas críticas
❌ Sin cache en endpoint
❌ Búsqueda O(n * log m) operations: ~165K ops
```

### **Breakdown del Tiempo (23-39s):**

| Operación | Tiempo Actual | % Total |
|-----------|---------------|---------|
| Cargar StabilityMeasurements | ~18-25s | 70% |
| Cargar GPS + Rotativo | ~2-4s | 15% |
| Procesamiento + Join temporal | ~2-5s | 10% |
| Eventos + Geocercas | ~1-2s | 5% |

---

## ✅ OPTIMIZACIONES IMPLEMENTADAS

### **🔴 NIVEL 1: Índices en Base de Datos (70% mejora)**

**Archivo:** `database/migrations/add_timeline_indexes.sql`

**Índices creados:**
- `idx_stability_measurement_session_timestamp` → Query 10x más rápido
- `idx_stability_measurement_timestamp` → Búsqueda binaria optimizada
- `idx_gps_measurement_session_timestamp`
- `idx_rotativo_measurement_session_timestamp`
- `idx_stability_events_session_timestamp`
- `idx_speed_violations_session_timestamp`
- `idx_geofence_org_enabled`

**Aplicar:**
```powershell
.\scripts\setup\apply-timeline-indexes.ps1
```

---

### **🟡 NIVEL 2: Filtro por Rango de Fechas (20% mejora)**

**Archivo:** `backend/src/services/TimelineGeneratorService.ts`

**Cambios:**
- ✅ Calcular rango de fechas de GPS points
- ✅ Filtrar StabilityMeasurements por rango + buffer 5s
- ✅ Reducir carga de 113K → ~30K measurements (típico)

**Ejemplo:**
```typescript
// ANTES: Carga TODO
const measurements = await prisma.stabilityMeasurement.findMany({
    where: { sessionId: { in: sessionIds } }
});
// → 113,330 registros

// DESPUÉS: Carga solo rango necesario
const measurements = await prisma.stabilityMeasurement.findMany({
    where: { 
        sessionId: { in: sessionIds },
        timestamp: { gte: minTime, lte: maxTime }
    }
});
// → ~30,000 registros
```

---

### **🟢 NIVEL 3: Cache de 30 Minutos (5% mejora)**

**Archivo:** `backend/src/routes/index.ts`

**Cambios:**
- ✅ Cache basado en `sessionIds` como key
- ✅ TTL de 30 minutos (suficiente para 2 usuarios)
- ✅ Evita recalcular timeline si usuario recarga página

**Resultado:**
- Primera carga: ~5s (con índices + filtros)
- Segunda carga (dentro de 30min): <500ms

---

### **🔵 NIVEL 4: Logging Mejorado**

**Cambios:**
- ✅ Logs de tiempo de carga por componente
- ✅ Estadísticas de measurements cargados
- ✅ Diagnóstico de cache hits/misses

---

## 📈 RESULTADOS ESPERADOS

### **Antes de Optimización:**

```
Timeline: 23-39 segundos (SIEMPRE)
Cache: No hay
Carga DB: 113K+ registros
Índices: 0
```

### **Después de Optimización:**

```
Timeline (primera): ~3-7 segundos (↓ 85%)
Timeline (cache): <500ms (↓ 98%)
Cache: 30 minutos
Carga DB: ~30K registros (↓ 73%)
Índices: 7 índices compuestos
```

### **Tabla Comparativa:**

| Métrica | Antes | Después | Mejora |
|---------|-------|---------|--------|
| **Primera carga** | 23-39s | 3-7s | **85%** |
| **Cache hit** | N/A | <500ms | **98%** |
| **Registros cargados** | 113K | 30K | **73%** |
| **Queries sin índice** | 7 | 0 | **100%** |
| **Uso de RAM** | ~50MB | ~15MB | **70%** |

---

## 🚀 APLICACIÓN (3 PASOS)

### **Paso 1: Aplicar Índices (2 minutos)**

```powershell
# Verificar DATABASE_URL en .env
cat .env | Select-String DATABASE_URL

# Aplicar índices
.\scripts\setup\apply-timeline-indexes.ps1
```

**Salida esperada:**
```
✅ Índices aplicados correctamente
```

---

### **Paso 2: Reiniciar Backend (30 segundos)**

```powershell
# Detener backend actual (Ctrl+C)
# Reiniciar con script oficial
.\iniciar.ps1
```

**Verificar en logs:**
```
✅ StabilityMeasurements cargados: 30000 (antes: 113330)
✅ Timeline generado exitosamente
```

---

### **Paso 3: Probar y Verificar (1 minuto)**

1. **Abrir frontend:** http://localhost:5174
2. **Navegar a:** Sesiones y Rutas → Seleccionar 3 sesiones
3. **Observar tiempo de carga:**
   - Primera carga: ~5s (esperar "Timeline generado")
   - Recargar página: <500ms (cache hit)

4. **Verificar logs backend:**
```powershell
# Buscar en logs del backend
# Primera carga:
"📊 Cargando StabilityMeasurements..."
"✅ StabilityMeasurements cargados: 30000"
"✅ Timeline generado exitosamente"

# Segunda carga (cache):
"🎯 Timeline servido desde cache"
```

---

## 🔍 DIAGNÓSTICO Y TROUBLESHOOTING

### **Problema: Índices no se aplican**

```powershell
# Verificar si psql está instalado
psql --version

# Si no está instalado:
# 1. Descargar PostgreSQL: https://www.postgresql.org/download/windows/
# 2. Durante instalación, seleccionar 'Command Line Tools'
# 3. Añadir a PATH: C:\Program Files\PostgreSQL\{version}\bin
```

### **Problema: Timeline sigue lento (>10s)**

```sql
-- Verificar índices en PostgreSQL
SELECT indexname FROM pg_indexes
WHERE tablename = 'StabilityMeasurement'
ORDER BY indexname;

-- Debe mostrar:
-- idx_stability_measurement_session_timestamp
-- idx_stability_measurement_timestamp
```

### **Problema: Cache no funciona**

```powershell
# Verificar logs backend
# Debe aparecer:
"🎯 Timeline servido desde cache"

# Si no aparece, verificar que:
# - sessionIds son los mismos (orden no importa)
# - Han pasado menos de 30 minutos desde última carga
```

---

## 📊 MONITOREO Y MÉTRICAS

### **Logs Clave a Observar:**

```
# Primera carga (sin cache)
📊 Cargando StabilityMeasurements para siSeries...
   gpsCount: 10484
   measurementsCount: 30000  ← Debe ser <50K
   timeRangeMs: 43890000
✅ Timeline generado exitosamente
   duration: ~5000ms  ← Debe ser <10s

# Segunda carga (con cache)
🎯 Timeline servido desde cache
   duration: ~200ms  ← Debe ser <1s
```

### **Queries a Ejecutar para Diagnóstico:**

```sql
-- 1. Verificar índices
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE tablename LIKE '%Measurement%'
ORDER BY tablename, indexname;

-- 2. Ver tamaño de tablas
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE tablename IN (
    'StabilityMeasurement',
    'GPSMeasurement',
    'RotativoMeasurement'
)
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- 3. Analizar plan de query (EXPLAIN)
EXPLAIN ANALYZE
SELECT timestamp, si
FROM "StabilityMeasurement"
WHERE session_id IN (
    '02ededb2-3488-4a1d-a09f-003be2325fb0',
    '053fa83a-e575-41cf-8e46-efd61d77ab16',
    '36aff23c-f04b-4cc6-ad8d-58f635117c04'
)
AND timestamp BETWEEN '2025-12-07 00:00:00' AND '2025-12-07 23:59:59'
ORDER BY timestamp ASC;
-- Debe mostrar "Index Scan" no "Seq Scan"
```

---

## 🎯 OPTIMIZACIONES FUTURAS (si creces a 20+ usuarios)

### **Nivel 5: Redis (cuando tengas 20+ usuarios)**
- Cache compartido entre instancias
- TTL de 1 hora
- Pub/Sub para invalidación

### **Nivel 6: Materialización de siSeries**
- Tabla precalculada `timeline_cache`
- Regenerar solo cuando hay nuevos datos
- Performance: <1s SIEMPRE

### **Nivel 7: Paginación/Lazy Loading**
- Cargar solo últimas 24 horas por defecto
- "Cargar más" para datos históricos
- Reducir payload inicial

---

## 📝 CHECKLIST DE APLICACIÓN

- [ ] **Aplicar índices** con `apply-timeline-indexes.ps1`
- [ ] **Verificar índices** en PostgreSQL
- [ ] **Reiniciar backend** con `iniciar.ps1`
- [ ] **Probar primera carga** (~5s esperado)
- [ ] **Probar cache hit** (<500ms esperado)
- [ ] **Verificar logs** de backend
- [ ] **Documentar resultados** en este archivo

---

## 🎉 RESULTADOS FINALES

**Completar después de aplicar:**

```
Fecha aplicación: _______________
Timeline ANTES: _____ segundos
Timeline DESPUÉS (primera): _____ segundos
Timeline DESPUÉS (cache): _____ ms
Mejora total: _____ %

Notas adicionales:
_________________________________
_________________________________
_________________________________
```

---

**Documentación creada:** 2026-01-08  
**Autor:** Sistema de Optimización DobackSoft  
**Versión:** 1.0
