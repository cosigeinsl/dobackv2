# 🚀 SPRINT 1 - OPTIMIZACIÓN DE RENDIMIENTO

**Objetivo:** Reducir tiempos de carga y mejorar experiencia de usuario  
**Duración:** 3-5 días  
**Prioridad:** 🔥🔥 ALTA  
**Prerequisito:** Sprint 0 completado ✅

---

## 📋 **CHECKLIST PRE-INICIO**

Antes de empezar, verificar:

- [ ] Backend funcionando (`http://localhost:9998`)
- [ ] Frontend funcionando (`http://localhost:5174`)
- [ ] PostgreSQL activo
- [ ] Git working tree limpio
- [ ] Sprint 0 completado (vulnerabilidades arregladas)

**Comando verificación:**
```powershell
cd c:\Users\Cosigein SL\Desktop\DobackSoft
git status
.\iniciar.ps1
```

---

## 🎯 **OBJETIVOS SPRINT 1**

| **Área** | **Situación Actual** | **Objetivo** | **Ganancia** |
|----------|---------------------|--------------|--------------|
| **Queries BD** | 800ms (p95) | <100ms | -87% |
| **SessionsAndRoutesView** | 2523 líneas | <300 líneas | -88% |
| **Bundle Frontend** | 3.4 MB | <1 MB | -70% |
| **Re-renders** | Todo el componente | Selectivo | -70% |
| **Memoria Caché** | Múltiples Maps | Unificado | -40% |

---

## 📅 **PLAN DETALLADO**

### **DÍA 1: ÍNDICES DE BASE DE DATOS (2-3 horas)**

#### **Problema Detectado:**

Queries lentas por falta de índices compuestos:

```sql
-- Query típico lento (800ms con 10K+ registros)
SELECT * FROM "Session" 
WHERE "organizationId" = ? 
  AND "vehicleId" = ? 
ORDER BY "startTime" DESC 
LIMIT 100;

-- Sin índice compuesto (organizationId + vehicleId + startTime)
-- PostgreSQL hace scan secuencial
```

#### **Solución:**

**1. Abrir schema.prisma:**

```bash
code backend/prisma/schema.prisma
```

**2. Añadir índices (líneas exactas):**

```prisma
// Buscar: model Session {
// Añadir después de los índices existentes:

model Session {
  // ... campos existentes ...
  
  @@index([organizationId, vehicleId, startTime(sort: Desc)], map: "idx_session_org_vehicle_time")
  // Línea 877 aprox
}

// Buscar: model AdvancedVehicleKPI {
model AdvancedVehicleKPI {
  // ... campos existentes ...
  
  @@index([organizationId, vehicleId, date(sort: Desc)], map: "idx_kpi_org_vehicle_date")
  // Línea 80 aprox
}

// Buscar: model speed_violations {
model speed_violations {
  // ... campos existentes ...
  
  @@index([organizationId, violationType, timestamp(sort: Desc)], map: "idx_speed_org_type_time")
  // Línea 1279 aprox
}

// Buscar: model stability_events {
model stability_events {
  // ... campos existentes ...
  
  @@index([session_id, severity, timestamp(sort: Desc)], map: "idx_stability_session_sev_time")
  // Línea 1310 aprox
}
```

**3. Generar y aplicar migración:**

```bash
cd backend
npx prisma migrate dev --name add-performance-indexes

# Verificar migración creada
ls prisma/migrations

# Aplicar en desarrollo
npx prisma migrate deploy
```

**4. Verificar impacto:**

```sql
-- Ejecutar en PostgreSQL
EXPLAIN ANALYZE 
SELECT * FROM "Session" 
WHERE "organizationId" = 'tu-org-id' 
  AND "vehicleId" = 'tu-vehicle-id' 
ORDER BY "startTime" DESC 
LIMIT 100;

-- Buscar: "Index Scan using idx_session_org_vehicle_time"
-- Tiempo esperado: <100ms (vs 800ms anterior)
```

**Tiempo estimado:** 30 minutos  
**Ganancia esperada:** **-60% tiempo queries**

---

### **DÍA 2-3: REFACTORIZAR SESSIONSANDROUTESVIEW (2 días)**

#### **Problema Detectado:**

```
SessionsAndRoutesView.tsx: 2523 líneas
├── Estado (150 líneas)
├── Hooks (300 líneas)
├── Handlers (400 líneas)
└── Render (1673 líneas)
```

**Consecuencias:**
- Re-render completo en cada cambio
- Difícil de mantener
- Imposible hacer code splitting

#### **Solución:**

**Arquitectura nueva:**

```
frontend/src/components/sessions/
├── SessionsAndRoutesView.tsx       (300 líneas - orquestador)
├── SessionsHeader.tsx              (✅ ya existe)
├── SessionsListVirtualized.tsx     (✅ ya existe)
├── SessionFilters.tsx              (200 líneas - NUEVO)
├── TimelineSection.tsx             (✅ ya existe)
├── NarrativesSection.tsx           (✅ ya existe)
├── DailySummaryPanel.tsx           (✅ ya existe)
└── hooks/
    ├── useSessionData.ts           (150 líneas - NUEVO)
    ├── useSessionFilters.ts        (100 líneas - NUEVO)
    └── useSessionExport.ts         (80 líneas - NUEVO)
```

#### **Paso 1: Crear hooks customizados (Día 2 mañana, 3 horas)**

**1.1 Crear `useSessionData.ts`:**

```typescript
// frontend/src/hooks/useSessionData.ts
import { useState, useEffect } from 'react';
import { unifiedDataService } from '../services/unifiedDataService';

export const useSessionData = (filters: SessionFilters) => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchSessions = async () => {
      setLoading(true);
      try {
        const data = await unifiedDataService.getSessions(filters);
        setSessions(data);
      } catch (err) {
        setError(err);
      } finally {
        setLoading(false);
      }
    };

    fetchSessions();
  }, [filters]);

  return { sessions, loading, error };
};
```

**1.2 Crear `useSessionFilters.ts`:**

```typescript
// frontend/src/hooks/useSessionFilters.ts
import { useState, useCallback } from 'react';

export const useSessionFilters = (initialFilters = {}) => {
  const [filters, setFilters] = useState(initialFilters);

  const updateFilter = useCallback((key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(initialFilters);
  }, [initialFilters]);

  return { filters, updateFilter, resetFilters };
};
```

**1.3 Crear `useSessionExport.ts`:**

```typescript
// frontend/src/hooks/useSessionExport.ts
import { useCallback } from 'react';
import { exportService } from '../services/enhancedPDFExportService';

export const useSessionExport = () => {
  const exportToPDF = useCallback(async (sessions, options) => {
    return await exportService.exportSessionsToPDF(sessions, options);
  }, []);

  const exportToExcel = useCallback(async (sessions) => {
    return await exportService.exportSessionsToExcel(sessions);
  }, []);

  return { exportToPDF, exportToExcel };
};
```

#### **Paso 2: Crear SessionFilters.tsx (Día 2 tarde, 3 horas)**

```typescript
// frontend/src/components/sessions/SessionFilters.tsx
import React from 'react';
import { DateRangePicker, Select, Checkbox } from '@mui/material';

interface SessionFiltersProps {
  filters: any;
  onFilterChange: (key: string, value: any) => void;
  onReset: () => void;
}

export const SessionFilters: React.FC<SessionFiltersProps> = ({
  filters,
  onFilterChange,
  onReset
}) => {
  return (
    <div className="session-filters">
      {/* Extraer filtros de SessionsAndRoutesView.tsx líneas 400-600 */}
      {/* Vehículos, fechas, tipos de sesión, etc. */}
    </div>
  );
};
```

#### **Paso 3: Refactorizar SessionsAndRoutesView (Día 3, 5 horas)**

**Antes (2523 líneas):**

```typescript
export const SessionsAndRoutesView = () => {
  // 150 líneas de estado
  const [selectedVehicles, setSelectedVehicles] = useState([]);
  const [sessionData, setSessionData] = useState([]);
  // ... 30+ estados más
  
  // 300 líneas de hooks
  useEffect(() => { /* fetch data */ }, []);
  useEffect(() => { /* update map */ }, []);
  // ... 8+ useEffects más
  
  // 400 líneas de handlers
  const handleSessionClick = () => { /* ... */ };
  const handleExport = () => { /* ... */ };
  // ... 20+ handlers más
  
  // 1673 líneas de render
  return (
    <div>
      {/* Filters */}
      {/* SessionsList */}
      {/* Timeline */}
      {/* Map */}
      {/* Modals */}
    </div>
  );
};
```

**Después (300 líneas):**

```typescript
export const SessionsAndRoutesView = () => {
  // Hooks customizados (10 líneas)
  const { filters, updateFilter, resetFilters } = useSessionFilters();
  const { sessions, loading, error } = useSessionData(filters);
  const { exportToPDF, exportToExcel } = useSessionExport();
  
  // Componentes (20 líneas de lógica + 270 JSX limpio)
  return (
    <div className="sessions-view">
      <SessionsHeader onExport={exportToPDF} />
      <SessionFilters 
        filters={filters} 
        onFilterChange={updateFilter}
        onReset={resetFilters}
      />
      <SessionsListVirtualized 
        sessions={sessions}
        loading={loading}
      />
      <TimelineSection selectedSession={selectedSession} />
      <NarrativesSection sessionId={selectedSession?.id} />
      <DailySummaryPanel date={filters.date} />
    </div>
  );
};
```

**Ganancia:**
- **-88% líneas** (de 2523 a 300)
- **-70% re-renders** (solo afectados cambian)
- **+300% mantenibilidad** (componentes pequeños)

**Tiempo estimado:** 2 días  
**Archivos creados:** 3 hooks + 1 componente  
**Archivos modificados:** 1 (SessionsAndRoutesView.tsx)

---

### **DÍA 4: UNIFICAR CACHESERVICE (4 horas)**

#### **Problema Detectado:**

```
backend/src/services/
├── CacheService.ts          (Redis genérico)
├── GeocodeCacheService.ts   (BD + lógica duplicada)
├── AICacheService.ts        (Map<> + lógica duplicada)
└── [varios].ts              (Map<> internos sin TTL)
```

**Consecuencias:**
- Memoria desperdiciada
- Cache misses innecesarios
- Lógica duplicada

#### **Solución:**

**1. Extender CacheService:**

```typescript
// backend/src/services/CacheService.ts
interface CacheStrategy {
  type: 'memory' | 'redis' | 'database';
  ttl: number;
  namespace: string;
  persistent?: boolean;
}

class UnifiedCacheService {
  async get(key: string, strategy: CacheStrategy): Promise<any> {
    switch (strategy.type) {
      case 'memory':
        return this.memoryCache.get(key);
      case 'redis':
        return await this.redisClient.get(key);
      case 'database':
        return await prisma.cache.findUnique({ where: { key } });
    }
  }

  async set(key: string, value: any, strategy: CacheStrategy): Promise<void> {
    // Implementar según strategy
  }
}
```

**2. Migrar GeocodeCacheService:**

```typescript
// Antes
class GeocodeCacheService {
  private cache = new Map();
  async geocode(lat, lon) {
    const cached = this.cache.get(`${lat},${lon}`);
    // ...
  }
}

// Después
class GeocodeCacheService {
  constructor(private cacheService: UnifiedCacheService) {}
  
  async geocode(lat, lon) {
    const cached = await this.cacheService.get(
      `geocode:${lat},${lon}`,
      { type: 'database', ttl: 2592000, namespace: 'geocode', persistent: true }
    );
    // ...
  }
}
```

**3. Eliminar Map<> internos:**

```bash
# Buscar servicios con Map interno
rg "private.*Map" backend/src/services

# Migrar cada uno a usar UnifiedCacheService
```

**Tiempo estimado:** 4 horas  
**Ganancia esperada:** **-40% memoria, +25% hit rate**

---

### **DÍA 5: CODE SPLITTING FRONTEND (1 día)**

#### **Problema Detectado:**

```
dist/assets/index-B1ZvFBVE.js: 3.4 MB (debería ser <300 KB)
```

**Consecuencias:**
- Carga inicial lenta (>10s en 3G)
- Todo se descarga aunque no se use
- No hay lazy loading

#### **Solución:**

**1. Lazy loading de rutas:**

```typescript
// frontend/src/App.tsx

// Antes
import UnifiedDashboard from './pages/UnifiedDashboard';
import UnifiedTelemetria from './pages/UnifiedTelemetria';
import UnifiedAI from './pages/UnifiedAI';
// ... +15 imports

// Después
const UnifiedDashboard = lazy(() => import('./pages/UnifiedDashboard'));
const UnifiedTelemetria = lazy(() => import('./pages/UnifiedTelemetria'));
const UnifiedAI = lazy(() => import('./pages/UnifiedAI'));
// ... lazy para todas las rutas

function App() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <Routes>
        <Route path="/dashboard" element={<UnifiedDashboard />} />
        {/* ... */}
      </Routes>
    </Suspense>
  );
}
```

**2. Manual chunks en vite.config.ts:**

```typescript
// frontend/vite.config.ts
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-mui': ['@mui/material', '@mui/icons-material'],
          'vendor-charts': ['recharts', 'chart.js', '@antv/g2plot'],
          'vendor-maps': ['leaflet', 'react-leaflet', '@tomtom-international/web-sdk-maps'],
        }
      }
    }
  }
});
```

**3. Compilar y verificar:**

```bash
cd frontend
npm run build

# Verificar chunks generados
ls -lh dist/assets/

# Objetivo:
# - index.js: <300 KB
# - vendor-react.js: ~150 KB
# - vendor-mui.js: ~200 KB
# - vendor-charts.js: ~250 KB
# - vendor-maps.js: ~600 KB (Leaflet inevitable)
# TOTAL: ~1.5 MB (vs 3.4 MB actual)
```

**Tiempo estimado:** 1 día  
**Ganancia esperada:** **-60% bundle inicial**

---

## ✅ **MÉTRICAS DE ÉXITO SPRINT 1**

| **Métrica** | **Antes** | **Objetivo** | **Verificación** |
|-------------|-----------|--------------|------------------|
| **Query time (p95)** | 800ms | <100ms | EXPLAIN ANALYZE en PostgreSQL |
| **SessionsAndRoutesView lines** | 2523 | <300 | `wc -l SessionsAndRoutesView.tsx` |
| **Bundle size** | 3.4 MB | <1.5 MB | `ls -lh dist/assets/index*.js` |
| **Re-render time** | ~500ms | <150ms | React DevTools Profiler |
| **Memory usage** | ~200 MB | <120 MB | Chrome DevTools Memory |

---

## 🚨 **RIESGOS Y MITIGACIONES**

| **Riesgo** | **Probabilidad** | **Impacto** | **Mitigación** |
|------------|------------------|-------------|----------------|
| **Migración BD falla** | Baja | Alto | Backup antes de migrar |
| **Refactor rompe funcionalidad** | Media | Alto | Tests manuales después de cada cambio |
| **Lazy loading rompe navegación** | Baja | Medio | Fallback con ErrorBoundary |
| **Caché unificado incompatible** | Baja | Medio | Migrar servicio por servicio |

---

## 📝 **NOTAS IMPORTANTES**

1. **Hacer backup de BD antes de Día 1**
2. **Commitear después de cada día** (no al final del sprint)
3. **Verificar métricas con herramientas:**
   - PostgreSQL: `EXPLAIN ANALYZE`
   - Frontend: React DevTools Profiler
   - Bundle: Vite build + ls
4. **Si algo falla:** Revertir commit y continuar con siguiente tarea

---

## 📞 **COMANDOS ÚTILES**

```bash
# Backup BD
pg_dump dobacksoft > backup-before-sprint1.sql

# Verificar queries lentas (PostgreSQL)
SELECT query, mean_exec_time, calls 
FROM pg_stat_statements 
ORDER BY mean_exec_time DESC 
LIMIT 10;

# Medir bundle size
cd frontend && npm run build && du -sh dist/

# Profile React components
# En navegador: React DevTools → Profiler → Record

# Revertir cambios si falla
git revert HEAD
```

---

## 🎯 **AL FINALIZAR SPRINT 1**

- [ ] Todas las métricas cumplidas
- [ ] Commits creados (1 por día)
- [ ] Documento de resultados generado
- [ ] Tests manuales pasados
- [ ] Sistema funcionando correctamente

**Siguiente:** Sprint 2 - Consolidación (tests + docs + migración xlsx)

---

**Preparado por:** Cursor AI  
**Fecha:** 11 Enero 2026  
**Duración estimada:** 3-5 días  
**Prerequisito:** Sprint 0 ✅
