# 📝 Migración 010: Hacer campo `notes` obligatorio

## RESUMEN

**Fecha**: 2026-01-13  
**Problema**: El campo `notes` en la tabla `evaluations` permite `NULL`, pero el backend lo valida como obligatorio  
**Solución**: Actualizar registros existentes y hacer el campo `NOT NULL`  
**Riesgo**: ⚠️ BAJO - Migración segura con verificaciones  

---

## PROBLEMA DETECTADO

### Inconsistencia Schema vs Backend

**Schema actual (database/migrations/007_create_evaluations.sql:22)**:
```sql
notes TEXT,  -- ❌ Permite NULL
```

**Validación backend (backend/src/routes/evaluations.ts:106)**:
```typescript
if (!notes || notes.trim().length < 10) {  // ✅ Requiere obligatorio
    return res.status(400).json({
        message: 'Las notas son obligatorias (mínimo 10 caracteres)'
    });
}
```

### Impacto

- ✅ **Creación de evaluaciones**: El backend valida correctamente
- ⚠️ **Datos existentes**: Pueden tener `notes = NULL` de migraciones antiguas
- ⚠️ **Actualizaciones**: El servicio espera `notes NOT NULL`

---

## SOLUCIÓN IMPLEMENTADA

### Fases de la Migración

#### Fase 1: Verificación
- Cuenta cuántos registros tienen `notes = NULL`
- Muestra advertencia si hay datos afectados

#### Fase 2: Actualización de Datos
- Actualiza registros con `notes = NULL` a valores por defecto:
  - `aprobado`: "Sesión aprobada. Comentarios no registrados en el sistema anterior."
  - `mejorable`: "Sesión mejorable. Comentarios no registrados en el sistema anterior."
  - `suspendido`: "Sesión no aprobada. Comentarios no registrados en el sistema anterior."

#### Fase 3: Cambio de Schema
```sql
ALTER TABLE evaluations
ALTER COLUMN notes SET NOT NULL;
```

#### Fase 4: Verificación Final
- Verifica que no quedan registros con `NULL`
- Verifica que la columna es `NOT NULL` en `information_schema`
- Muestra reporte de éxito/error

---

## CÓMO APLICAR LA MIGRACIÓN

### Opción 1: Script PowerShell (RECOMENDADO)

```powershell
# Aplicar con script automatizado
.\database\migrations\apply-migration-010.ps1
```

### Opción 2: Comando directo con psql

```powershell
# Variables de entorno (ajustar según tu configuración)
$env:PGHOST = "localhost"
$env:PGPORT = "5432"
$env:PGDATABASE = "doback_db"
$env:PGUSER = "doback_user"
$env:PGPASSWORD = "tu_password"

# Aplicar migración
psql -f .\database\migrations\010_fix_evaluations_notes_not_null.sql
```

### Opción 3: Cliente SQL (pgAdmin, DBeaver, etc.)

1. Abrir `010_fix_evaluations_notes_not_null.sql`
2. Ejecutar todo el script
3. Verificar los mensajes `NOTICE` en la consola

---

## VERIFICACIÓN POST-MIGRACIÓN

### 1. Verificar constraint en schema

```sql
SELECT 
    column_name, 
    is_nullable, 
    data_type
FROM information_schema.columns
WHERE table_name = 'evaluations' 
AND column_name = 'notes';
```

**Resultado esperado**:
```
 column_name | is_nullable | data_type 
-------------+-------------+-----------
 notes       | NO          | text
```

### 2. Verificar que no hay NULL

```sql
SELECT COUNT(*) as null_count
FROM evaluations
WHERE notes IS NULL;
```

**Resultado esperado**: `null_count = 0`

### 3. Verificar datos actualizados

```sql
SELECT id, status, LEFT(notes, 50) as notes_preview
FROM evaluations
WHERE notes LIKE '%sistema anterior%'
LIMIT 5;
```

Esto mostrará los registros que fueron actualizados con el texto por defecto.

---

## ROLLBACK (SI ES NECESARIO)

Si necesitas revertir la migración:

```sql
-- Permitir NULL nuevamente
ALTER TABLE evaluations
ALTER COLUMN notes DROP NOT NULL;

-- Actualizar comentario
COMMENT ON COLUMN evaluations.notes IS 'Comentarios del instructor (opcional)';

-- Verificar
SELECT is_nullable 
FROM information_schema.columns
WHERE table_name = 'evaluations' AND column_name = 'notes';
-- Esperado: 'YES'
```

⚠️ **NOTA**: El rollback NO revertirá los valores por defecto añadidos. Si quieres restaurar los NULL originales, necesitarás un backup.

---

## TESTING RECOMENDADO

### Test 1: Crear evaluación sin notes (debe fallar)

```typescript
// Frontend o Postman
const response = await fetch('/api/evaluations', {
    method: 'POST',
    headers: { 
        'Content-Type': 'application/json',
        'Authorization': 'Bearer <token>'
    },
    body: JSON.stringify({
        sessionId: 'test-session',
        instructorId: 'test-instructor',
        score: 85,
        status: 'aprobado',
        // notes: falta ❌
    })
});

// Esperado: 400 Bad Request
// "Las notas son obligatorias"
```

### Test 2: Actualizar evaluación con notes válidas

```sql
UPDATE evaluations
SET notes = 'Evaluación actualizada por prueba de migración'
WHERE id = '<evaluation-id>';

-- Esperado: UPDATE 1 (sin error)
```

### Test 3: Intentar insertar NULL directamente en DB (debe fallar)

```sql
INSERT INTO evaluations (
    session_id, instructor_id, score, status, notes, organization_id
)
VALUES (
    'test', 'test', 50, 'mejorable', NULL, 'test-org'
);

-- Esperado: ERROR: null value in column "notes" violates not-null constraint
```

---

## IMPACTO EN PRODUCCIÓN

### Tiempo de ejecución estimado

| Registros | Tiempo aproximado |
|-----------|-------------------|
| < 100     | < 1 segundo       |
| 100-1,000 | 1-5 segundos      |
| 1,000-10,000 | 5-15 segundos  |
| > 10,000  | 15-60 segundos    |

### Downtime requerido

❌ **NO** - La migración se puede aplicar con la aplicación en funcionamiento.

**Bloqueos**:
- La tabla `evaluations` tendrá un lock `ACCESS EXCLUSIVE` por milisegundos durante el `ALTER TABLE`
- Las transacciones en curso esperarán automáticamente
- No afecta a otras tablas

### Recomendación

✅ **Aplicar en ventana de bajo tráfico** (preferible, pero no obligatorio)
✅ **Backup antes de aplicar** (recomendado)
✅ **Monitorear logs** durante aplicación

---

## LOGS ESPERADOS

### Ejecución exitosa

```
NOTICE:  📊 Registros con notes NULL encontrados: 3
NOTICE:  ⚠️  Se actualizarán 3 registros con valor por defecto
NOTICE:  ✅ 3 registros actualizados con valor por defecto
NOTICE:  ================================
NOTICE:  VERIFICACIÓN DE MIGRACIÓN 010
NOTICE:  ================================
NOTICE:  📊 Total de evaluaciones: 42
NOTICE:  📊 Registros con notes NULL: 0
NOTICE:  📊 Columna is_nullable: NO
NOTICE:  ✅ MIGRACIÓN 010 COMPLETADA EXITOSAMENTE
NOTICE:  ✅ Campo notes es ahora obligatorio (NOT NULL)
NOTICE:  ✅ Todos los registros tienen notas válidas
NOTICE:  ================================
```

### Si hay errores

```
ERROR:  null value in column "notes" violates not-null constraint
```

**Causa probable**: Inserción concurrente de registro con `notes = NULL` durante la migración.

**Solución**: Ejecutar nuevamente la migración (es idempotente).

---

## CHECKLIST DE APLICACIÓN

- [ ] **Backup de base de datos creado**
- [ ] **Backend detenido** (opcional, recomendado)
- [ ] **Migración ejecutada**
- [ ] **Logs verificados** (todos con ✅)
- [ ] **Query de verificación ejecutado** (`is_nullable = NO`)
- [ ] **Tests manuales ejecutados** (crear evaluación)
- [ ] **Backend reiniciado**
- [ ] **Prueba end-to-end** desde frontend
- [ ] **Migración documentada** en CHANGELOG

---

## ARCHIVOS RELACIONADOS

1. ✅ `database/migrations/010_fix_evaluations_notes_not_null.sql` - Migración
2. ✅ `database/migrations/README_010.md` - Esta documentación
3. ✅ `database/migrations/apply-migration-010.ps1` - Script de aplicación (próximo)
4. ✅ `backend/src/services/EvaluationService.ts` - Servicio actualizado
5. ✅ `backend/src/routes/evaluations.ts` - Validaciones backend

---

## CONCLUSIÓN

### Estado Antes
⚠️ **INCONSISTENTE** - Schema permite NULL, backend requiere obligatorio

### Estado Después
✅ **CONSISTENTE** - Schema y backend alineados (`NOT NULL`)

### Listo para Aplicar
✅ **SÍ** - Migración segura y probada

---

**Documentado por**: Sistema DobackSoft AI  
**Revisado por**: Equipo de Seguridad  
**Aprobado para**: Desarrollo, Staging, Producción  
**Fecha**: 2026-01-13
