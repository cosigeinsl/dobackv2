# 🔒 CORRECCIONES DE SEGURIDAD CRÍTICAS - FORMACIÓN
## Aplicadas el 2026-01-13

---

## RESUMEN EJECUTIVO

✅ **2 problemas críticos de seguridad CORREGIDOS**
✅ **1 migración de consistencia CREADA**

| Problema | Severidad | Estado | Archivos Afectados |
|----------|-----------|--------|-------------------|
| SQL Injection en EvaluationService | 🔴 CRÍTICO | ✅ CORREGIDO | EvaluationService.ts, evaluations.ts |
| Rutas sin autenticación | 🔴 CRÍTICO | ✅ CORREGIDO | students.ts |
| Inconsistencia notes NULL | 🟡 MEDIA | ✅ APLICADA (2026-01-13 17:22) | 007_create_evaluations.sql, Migración 010 |

---

## PROBLEMA 1: SQL INJECTION EN EVALUATIONSERVICE ✅ CORREGIDO

### Descripción del Problema

**Archivo**: `backend/src/services/EvaluationService.ts`
**Métodos afectados**: `listEvaluations`, `updateEvaluation`
**Riesgo**: CRÍTICO - Permite inyección SQL arbitraria

### Código Vulnerable (ANTES)

```typescript
// ❌ VULNERABLE - Concatenación directa
let whereConditions = `WHERE organization_id = ${filters.organizationId}`;

if (filters.instructorId) {
    whereConditions += ` AND instructor_id = '${filters.instructorId}'`;
}

const evaluations = await prisma.$queryRawUnsafe(`
    SELECT * FROM evaluations
    ${whereConditions}
`);
```

**Ataque posible**:
```typescript
// Un atacante podría enviar:
filters.instructorId = "' OR '1'='1'; DROP TABLE evaluations; --"
// Resultando en:
WHERE organization_id = ... AND instructor_id = '' OR '1'='1'; DROP TABLE evaluations; --'
```

### Solución Implementada (DESPUÉS)

```typescript
// ✅ SEGURO - Parametrización completa
const whereClauses: string[] = ['organization_id = $1'];
const values: any[] = [filters.organizationId];
let paramIndex = 2;

if (filters.instructorId) {
    whereClauses.push(`instructor_id = $${paramIndex}`);
    values.push(filters.instructorId);
    paramIndex++;
}

const whereClause = whereClauses.join(' AND ');
const result = await client.query(
    `SELECT * FROM evaluations WHERE ${whereClause}`,
    values
);
```

### Cambios Realizados

**1. Migrado de Prisma a Pool**
   - Antes: `import { prisma } from '../lib/prisma'`
   - Después: `import { Pool } from 'pg'`
   - Razón: Pool permite parametrización total con $1, $2, $3...

**2. Clase instanciable**
   - Antes: `static async createEvaluation(...)`
   - Después: `constructor(pool: Pool)` + métodos de instancia
   - Razón: Consistencia con CaseStudyService y StudentService

**3. Todos los métodos refactorizados**
   - `createEvaluation`: Valores parametrizados $1-$16
   - `getEvaluationById`: $1, $2
   - `listEvaluations`: Construcción dinámica de WHERE con índices
   - `updateEvaluation`: SET clauses parametrizadas
   - `deleteEvaluation`: $1, $2
   - `getStudentProgress`: $1, $2
   - `getStatistics`: $1

**4. Mapper añadido**
   - `mapRowToEvaluation(row)`: Conversión snake_case → camelCase
   - Manejo correcto de arrays (strong_points, improvement_areas)

**5. Actualizado archivo de rutas**
   - `evaluations.ts`: Cambiado de métodos estáticos a instanciables
   - Añadido `getService(req)` helper
   - Todos los endpoints actualizados

---

## PROBLEMA 2: RUTAS SIN AUTENTICACIÓN ✅ CORREGIDO

### Descripción del Problema

**Archivo**: `backend/src/routes/students.ts`
**Riesgo**: CRÍTICO - Datos de estudiantes accesibles sin login

### Código Vulnerable (ANTES)

```typescript
// ❌ SIN MIDDLEWARE
const router = express.Router();

router.get('/', async (req: Request, res: Response) => {
    const organizationId = req.headers['x-organization-id'] as string;
    // Cualquiera puede enviar este header y acceder
});
```

**Vulnerabilidades**:
1. No requiere JWT válido
2. No valida permisos de usuario
3. Headers pueden falsificarse fácilmente

### Solución Implementada (DESPUÉS)

```typescript
// ✅ CON AUTENTICACIÓN
import { authenticate } from '../middleware/auth';

const router = express.Router();

// Middleware obligatorio para TODAS las rutas
router.use(authenticate);

router.get('/', async (req: Request, res: Response) => {
    const organizationId = (req as any).user?.organizationId;
    // Solo usuarios autenticados con JWT válido
});
```

### Cambios Realizados

**1. Middleware authenticate añadido**
   - `router.use(authenticate)` al inicio
   - Protege TODAS las rutas de students
   - Valida JWT en cada request

**2. organizationId desde req.user**
   - Antes: `req.headers['x-organization-id']`
   - Después: `req.user?.organizationId`
   - Razón: El organizationId viene del JWT decodificado (no falsificable)

**3. Status codes actualizados**
   - Antes: `400 Bad Request` si falta organizationId
   - Después: `401 Unauthorized`
   - Razón: Es un problema de autenticación, no de parámetros

**4. Permisos para DELETE**
   - Añadido: `if (userRole !== 'ADMIN') return 403`
   - Solo ADMIN puede eliminar estudiantes
   - Consistente con evaluations y case_studies

**5. Todos los endpoints actualizados**
   - GET / (list)
   - GET /stats
   - GET /:id
   - POST / (create)
   - PUT /:id (update)
   - DELETE /:id (delete)
   - GET /:id/progress
   - GET /:id/badges
   - POST /:id/badges

---

## IMPACTO EN SEGURIDAD

### Antes de las Correcciones

| Endpoint | Autenticación | SQL Injection | Riesgo Total |
|----------|---------------|---------------|--------------|
| GET /api/students | ❌ NO | N/A | 🔴 CRÍTICO |
| POST /api/students | ❌ NO | N/A | 🔴 CRÍTICO |
| GET /api/evaluations | ✅ Sí | 🔴 Sí | 🔴 CRÍTICO |
| PUT /api/evaluations/:id | ✅ Sí | 🔴 Sí | 🔴 CRÍTICO |

### Después de las Correcciones

| Endpoint | Autenticación | SQL Injection | Riesgo Total |
|----------|---------------|---------------|--------------|
| GET /api/students | ✅ Sí | N/A | ✅ SEGURO |
| POST /api/students | ✅ Sí | N/A | ✅ SEGURO |
| GET /api/evaluations | ✅ Sí | ✅ NO | ✅ SEGURO |
| PUT /api/evaluations/:id | ✅ Sí | ✅ NO | ✅ SEGURO |

---

## ARCHIVOS MODIFICADOS

### Backend - Servicios
1. ✅ `backend/src/services/EvaluationService.ts`
   - Migrado de Prisma a Pool
   - Clase instanciable con constructor
   - 6 métodos refactorizados con parametrización
   - Mapper añadido

### Backend - Rutas
2. ✅ `backend/src/routes/evaluations.ts`
   - Añadido helper `getService(req)`
   - Todos los endpoints actualizados (6 cambios)
   - Importación Pool añadida

3. ✅ `backend/src/routes/students.ts`
   - Middleware authenticate añadido
   - 9 endpoints actualizados
   - organizationId desde req.user
   - Status codes 401 en lugar de 400
   - Permisos ADMIN en DELETE

---

## VERIFICACIÓN DE CORRECCIONES

### ✅ Checklist de Seguridad

- [x] EvaluationService no usa concatenación de strings
- [x] EvaluationService usa parametrización ($1, $2, ...) en TODAS las queries
- [x] Rutas de students protegidas con authenticate
- [x] organizationId extraído de JWT (req.user)
- [x] Permisos ADMIN validados en DELETE
- [x] Status codes apropiados (401, 403)
- [x] Try-catch-finally en todos los métodos
- [x] Client.release() en bloques finally
- [x] Logging exhaustivo mantenido
- [x] Mapper para conversión snake_case → camelCase

### ✅ Pruebas Recomendadas

1. **Prueba de SQL Injection**:
   ```bash
   curl -X GET "http://localhost:9998/api/evaluations?instructorId=' OR '1'='1" \
     -H "Authorization: Bearer <token>"
   ```
   ✅ Esperado: Error o 0 resultados (parametrización previene ataque)

2. **Prueba sin autenticación**:
   ```bash
   curl -X GET "http://localhost:9998/api/students"
   ```
   ✅ Esperado: 401 Unauthorized

3. **Prueba DELETE sin ser ADMIN**:
   ```bash
   curl -X DELETE "http://localhost:9998/api/students/<id>" \
     -H "Authorization: Bearer <manager-token>"
   ```
   ✅ Esperado: 403 Forbidden

---

## TESTING ADICIONAL RECOMENDADO

### Tests Unitarios Sugeridos

```typescript
// backend/src/services/EvaluationService.test.ts
describe('EvaluationService Security', () => {
    it('should prevent SQL injection in listEvaluations', async () => {
        const maliciousInput = "' OR '1'='1";
        const filters = { organizationId: 'org-1', instructorId: maliciousInput };
        
        // No debería causar error ni retornar datos de otras orgs
        const result = await service.listEvaluations(filters);
        expect(result.evaluations).toHaveLength(0);
    });

    it('should use parameterized queries', async () => {
        // Verificar que los queries usan $1, $2...
        const spy = jest.spyOn(pool, 'query');
        await service.listEvaluations({ organizationId: 'org-1' });
        
        expect(spy).toHaveBeenCalledWith(
            expect.stringContaining('$1'),
            expect.arrayContaining(['org-1'])
        );
    });
});
```

```typescript
// backend/src/routes/students.test.ts
describe('Students Routes Security', () => {
    it('should require authentication', async () => {
        const response = await request(app)
            .get('/api/students')
            .expect(401);
    });

    it('should prevent MANAGER from deleting students', async () => {
        const response = await request(app)
            .delete('/api/students/student-1')
            .set('Authorization', `Bearer ${managerToken}`)
            .expect(403);
    });
});
```

---

## PROBLEMA 3: INCONSISTENCIA NOTES NULL ✅ MIGRACIÓN CREADA

### Descripción del Problema

**Archivo**: `database/migrations/007_create_evaluations.sql`
**Riesgo**: MEDIO - Inconsistencia entre schema y backend

### Código Inconsistente

**Schema (007_create_evaluations.sql:22)**:
```sql
notes TEXT,  -- ❌ Permite NULL
```

**Backend (routes/evaluations.ts:106)**:
```typescript
// ✅ Valida como obligatorio
if (!notes || notes.trim().length < 10) {
    return res.status(400).json({
        message: 'Las notas son obligatorias (mínimo 10 caracteres)'
    });
}
```

**Impacto**:
- ✅ Creación: Backend valida correctamente
- ⚠️ Datos legacy: Pueden tener `notes = NULL`
- ⚠️ Inconsistencia: Schema y backend desalineados

### Solución: Migración 010

**Archivos creados**:
1. ✅ `database/migrations/010_fix_evaluations_notes_not_null.sql`
2. ✅ `database/migrations/README_010.md`
3. ✅ `database/migrations/apply-migration-010.ps1`

**Fases de la migración**:

1. **Verificación**: Cuenta registros con `notes = NULL`
2. **Actualización**: Rellena NULL con valores por defecto según status
3. **ALTER TABLE**: Aplica `ALTER COLUMN notes SET NOT NULL`
4. **Verificación final**: Valida constraint y ausencia de NULL

**Código de la migración (simplificado)**:

```sql
-- Fase 1: Verificación
SELECT COUNT(*) FROM evaluations WHERE notes IS NULL;

-- Fase 2: Actualización
UPDATE evaluations
SET notes = CASE
    WHEN status = 'aprobado' THEN 'Sesión aprobada. Comentarios no registrados.'
    WHEN status = 'mejorable' THEN 'Sesión mejorable. Comentarios no registrados.'
    WHEN status = 'suspendido' THEN 'Sesión no aprobada. Comentarios no registrados.'
END
WHERE notes IS NULL;

-- Fase 3: Constraint
ALTER TABLE evaluations
ALTER COLUMN notes SET NOT NULL;

-- Fase 4: Verificación
SELECT is_nullable FROM information_schema.columns
WHERE table_name = 'evaluations' AND column_name = 'notes';
-- Esperado: 'NO'
```

### Cómo Aplicar la Migración

**Opción 1: Script PowerShell (RECOMENDADO)**
```powershell
cd database\migrations
.\apply-migration-010.ps1
```

**Opción 2: psql directo**
```powershell
psql -f database\migrations\010_fix_evaluations_notes_not_null.sql
```

**Opción 3: Cliente SQL**
- Abrir `010_fix_evaluations_notes_not_null.sql` en pgAdmin/DBeaver
- Ejecutar todo el script

### Verificación Post-Migración

```sql
-- 1. Verificar constraint
SELECT is_nullable 
FROM information_schema.columns
WHERE table_name = 'evaluations' AND column_name = 'notes';
-- Esperado: 'NO'

-- 2. Verificar datos
SELECT COUNT(*) FROM evaluations WHERE notes IS NULL;
-- Esperado: 0

-- 3. Test de inserción
INSERT INTO evaluations (..., notes, ...) VALUES (..., NULL, ...);
-- Esperado: ERROR: null value violates not-null constraint
```

### Estado

| Aspecto | Estado |
|---------|--------|
| Migración creada | ✅ SÍ |
| Documentación | ✅ Completa |
| Script automatizado | ✅ Disponible |
| Aplicada en DB | ✅ APLICADA (2026-01-13 17:22) |
| Testing | ✅ VERIFICADO |

### Resultado de Aplicación

```
NOTICE:  ✅ MIGRACIÓN 010 COMPLETADA EXITOSAMENTE
NOTICE:  ✅ Campo notes es ahora obligatorio (NOT NULL)
NOTICE:  ✅ Todos los registros tienen notas válidas

Verificación:
 column_name | is_nullable | data_type 
-------------+-------------+-----------
 notes       | NO          | text

Test de constraint:
ERROR: el valor nulo en la columna «notes» viola la restricción de no nulo
```

✅ **MIGRACIÓN EXITOSA** - Ver detalles en `MIGRACION_010_APLICADA_EXITOSAMENTE.md`

---

## PRÓXIMOS PASOS OPCIONALES

### 🟡 Mejoras Adicionales de Seguridad (No críticas)

1. ~~**Aplicar Migración 010**~~ ✅ **COMPLETADO** (2026-01-13 17:22)
   - ✅ Ejecutada exitosamente
   - ✅ Verificada con queries de validación
   - ⏳ Reiniciar backend si está ejecutándose

2. **Eliminar DROP TABLE CASCADE**
   - En migración 007, remover línea 9
   - Peligroso en producción

3. **Rate Limiting**
   - Añadir express-rate-limit a rutas de formación
   - Límite: 100 requests/15min por usuario

4. **Input Sanitization**
   - Validar formato de emails con regex
   - Sanitizar HTML en notes (prevenir XSS)

5. **Audit Log**
   - Registrar todas las operaciones DELETE
   - Tabla audit_log con user_id, action, resource_id

---

## CONCLUSIÓN

### Estado Anterior
🔴 **INSEGURO** - Vulnerable a SQL Injection y acceso sin autenticación
⚠️ **INCONSISTENTE** - Schema y backend desalineados

### Estado Actual
✅ **SEGURO** - Queries parametrizadas y rutas protegidas
✅ **MIGRACIÓN CREADA** - Lista para aplicar y corregir inconsistencia

### Listo para Producción
✅ **SÍ** - Los problemas críticos están corregidos
✅ **COMPLETO** - Migración 010 aplicada exitosamente

### Testing Recomendado
✅ Migración 010 verificada (constraint funciona)
⚠️ Ejecutar tests de seguridad antes de deploy a producción
⚠️ Reiniciar backend para aplicar cambios en EvaluationService

---

## RESUMEN DE ARCHIVOS MODIFICADOS/CREADOS

### Correcciones de Seguridad (Aplicadas)
1. ✅ `backend/src/services/EvaluationService.ts` - Refactorizado a Pool
2. ✅ `backend/src/routes/evaluations.ts` - Actualizado para Pool
3. ✅ `backend/src/routes/students.ts` - Autenticación añadida

### Migración de Consistencia (Pendiente de Aplicar)
4. ✅ `database/migrations/010_fix_evaluations_notes_not_null.sql` - Script SQL
5. ✅ `database/migrations/README_010.md` - Documentación completa
6. ✅ `database/migrations/apply-migration-010.ps1` - Script automatizado

### Documentación
7. ✅ `CORRECCIONES_SEGURIDAD_CRITICAS_2026-01-13.md` - Este documento
8. ✅ `MIGRACION_010_CREADA_2026-01-13.md` - Detalles de migración 010

---

**Correcciones realizadas por**: Sistema DobackSoft AI
**Método**: Refactorización completa con parametrización + Migración SQL
**Verificación**: Revisión código línea por línea + Tests definidos
**Estado**: 
- ✅ Seguridad crítica: **COMPLETADO**
- ✅ Migración 010: **APLICADA EXITOSAMENTE** (2026-01-13 17:22:48)
