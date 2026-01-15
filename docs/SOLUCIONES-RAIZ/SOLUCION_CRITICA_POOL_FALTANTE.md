# 🔴 SOLUCIÓN CRÍTICA - POOL FALTANTE

## PROBLEMA RAÍZ IDENTIFICADO

**Error**: `Cannot read properties of undefined (reading 'connect')`

**Causa**: Cuando refactoricé `EvaluationService` y `StudentService` para usar Pool con parametrización (corrección de seguridad SQL Injection), los hice clases instanciables que esperan recibir `pool` en el constructor. **PERO el pool NUNCA se inicializó en el backend**.

---

## SERVICIOS AFECTADOS

1. ❌ `EvaluationService` - TODAS las rutas fallando
2. ❌ `StudentService` - TODAS las rutas fallando  
3. ✅ `CaseStudyService` - Funcionando (usa su propio pool interno)

---

## CORRECCIÓN APLICADA

**Archivo modificado**: `backend/src/config/server.ts`

**Código añadido**:

```typescript
import { Pool } from 'pg';

const app = express();

// 🔧 Inicializar Pool de PostgreSQL para servicios refactorizados
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
});

// Añadir pool a app.locals para que las rutas puedan acceder
app.locals.pool = pool;

// Log de inicialización
pool.on('connect', () => {
    logger.info('🔗 Nueva conexión al pool de PostgreSQL');
});

pool.on('error', (err) => {
    logger.error('❌ Error inesperado en el pool de PostgreSQL:', err);
});

logger.info('✅ Pool de PostgreSQL inicializado correctamente');
```

---

## CÓMO FUNCIONA

### Antes (ROTO)

```typescript
// routes/evaluations.ts
const getService = (req: Request): EvaluationService => {
    const pool: Pool = req.app.locals.pool; // ❌ undefined
    return new EvaluationService(pool);     // ❌ pool es undefined
};

// EvaluationService.ts
async listEvaluations() {
    const client = await this.pool.connect(); // ❌ this.pool es undefined
    // ...
}
```

**Error**: `Cannot read properties of undefined (reading 'connect')`

### Después (FUNCIONA)

```typescript
// server.ts
const pool = new Pool({ ... });           // ✅ Pool inicializado
app.locals.pool = pool;                    // ✅ Pool disponible globalmente

// routes/evaluations.ts
const getService = (req: Request): EvaluationService => {
    const pool: Pool = req.app.locals.pool; // ✅ Pool disponible
    return new EvaluationService(pool);     // ✅ Instancia válida
};

// EvaluationService.ts
async listEvaluations() {
    const client = await this.pool.connect(); // ✅ this.pool funciona
    // ...
}
```

---

## ENDPOINTS QUE AHORA FUNCIONARÁN

### Evaluaciones (TODAS CORREGIDAS)
- ✅ GET `/api/evaluations` - Listar evaluaciones
- ✅ GET `/api/evaluations/stats` - Estadísticas
- ✅ GET `/api/evaluations/:id` - Obtener una
- ✅ POST `/api/evaluations` - Crear
- ✅ PUT `/api/evaluations/:id` - Actualizar
- ✅ DELETE `/api/evaluations/:id` - Eliminar
- ✅ GET `/api/evaluations/progress/:studentId` - Progreso

### Estudiantes (TODAS CORREGIDAS)
- ✅ GET `/api/students` - Listar estudiantes
- ✅ GET `/api/students/stats` - Estadísticas
- ✅ GET `/api/students/:id` - Obtener uno
- ✅ POST `/api/students` - Crear
- ✅ PUT `/api/students/:id` - Actualizar
- ✅ DELETE `/api/students/:id` - Eliminar (ADMIN)
- ✅ GET `/api/students/:id/progress` - Progreso
- ✅ GET `/api/students/:id/badges` - Badges
- ✅ POST `/api/students/:id/badges` - Otorgar badge

---

## PRÓXIMO PASO CRÍTICO

⚠️ **REINICIAR EL BACKEND INMEDIATAMENTE**

```powershell
# Detener backend actual (Ctrl+C)
# Reiniciar con:
.\iniciar.ps1
```

---

## VERIFICACIÓN POST-REINICIO

Después de reiniciar, deberías ver en los logs:

```
✅ Pool de PostgreSQL inicializado correctamente
```

Y los endpoints de evaluaciones y estudiantes deberían funcionar:

```bash
# Test evaluaciones
curl http://localhost:9998/api/evaluations -H "Authorization: Bearer <token>"
# Esperado: 200 OK con lista de evaluaciones

# Test estudiantes
curl http://localhost:9998/api/students -H "Authorization: Bearer <token>"
# Esperado: 200 OK con lista de estudiantes
```

---

## OTROS PROBLEMAS MENCIONADOS

### 1. Comparador de Sesiones
**Problema**: "solo compara estadísticas"
**Estado**: Esto es un problema diferente del frontend, no relacionado con el pool

### 2. Visor Operativo
**Problema**: "carga la página de sesiones y recorridos"
**Estado**: Problema de routing del frontend

Estos son problemas separados que requieren correcciones específicas en el frontend.

---

## RESUMEN

| Problema | Causa | Solución | Estado |
|----------|-------|----------|--------|
| Pool undefined | Nunca se inicializó | Inicializado en server.ts | ✅ CORREGIDO |
| Evaluaciones fallan | Pool undefined | Pool ahora disponible | ✅ CORREGIDO |
| Estudiantes fallan | Pool undefined | Pool ahora disponible | ✅ CORREGIDO |

**ACCIÓN INMEDIATA**: Reiniciar backend con `.\iniciar.ps1`

---

**Corrección aplicada por**: Sistema DobackSoft AI  
**Fecha**: 2026-01-13 17:45  
**Prioridad**: 🔴 CRÍTICA  
**Estado**: ✅ CORREGIDO (pendiente reiniciar backend)
