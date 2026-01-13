# ✅ APLICAR MIGRACIÓN 010 - training_metadata

**Fecha:** 13 de enero de 2026  
**Migración:** 010_add_training_metadata_to_sessions.sql  
**Estado:** Cliente Prisma generado ✅

---

## 📊 ESTADO ACTUAL

### ✅ Completado
- ✅ Schema Prisma actualizado con campo `trainingMetadata`
- ✅ Cliente Prisma regenerado exitosamente
- ✅ Tipos TypeScript creados y testeados (22/22 tests ✅)
- ✅ Componentes frontend listos

### ⏳ Pendiente
- ⏳ Aplicar migración SQL a la base de datos

---

## 🚀 CÓMO APLICAR LA MIGRACIÓN

### **Opción 1: Script Automático (Recomendado)**

```powershell
.\scripts\apply-migration-010.ps1
```

El script:
1. Verifica que existe el archivo de migración
2. Lee la configuración de DATABASE_URL
3. Aplica la migración usando psql o te guía para hacerlo manual
4. Verifica la aplicación

---

### **Opción 2: Manual con psql**

```powershell
# Leer DATABASE_URL de .env
$env:DATABASE_URL = (Get-Content backend\.env | Select-String "DATABASE_URL=(.+)").Matches.Groups[1].Value

# Aplicar migración
psql $env:DATABASE_URL -f database\migrations\010_add_training_metadata_to_sessions.sql
```

---

### **Opción 3: Desde un cliente SQL (DBeaver, pgAdmin, etc.)**

1. Conecta a tu base de datos PostgreSQL
2. Abre el archivo: `database/migrations/010_add_training_metadata_to_sessions.sql`
3. Ejecuta el contenido:

```sql
-- Añadir columna training_metadata
ALTER TABLE "Session" 
ADD COLUMN IF NOT EXISTS "trainingMetadata" JSONB;

-- Comentar columna
COMMENT ON COLUMN "Session"."trainingMetadata" IS 'Metadata de formación del conductor: perfil, evaluación, notas, objetivos';

-- Crear índice GIN para búsquedas eficientes en JSON
CREATE INDEX IF NOT EXISTS idx_session_training_metadata 
ON "Session" USING GIN ("trainingMetadata");
```

4. Verifica que se aplicó:

```sql
-- Verificar que la columna existe
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'Session' 
AND column_name = 'trainingMetadata';

-- Debe retornar:
-- column_name        | data_type
-- trainingMetadata   | jsonb
```

---

### **Opción 4: Prisma Migrate (Alternativa)**

Si prefieres usar Prisma para gestionar migraciones:

```powershell
cd backend
npx prisma migrate dev --name add_training_metadata
```

**NOTA:** Esto creará una nueva migración de Prisma. Si ya aplicaste el SQL manual, esto no es necesario.

---

## 📋 ESTRUCTURA DEL CAMPO

### Ejemplo de `trainingMetadata` en Session

```json
{
  "driverProfile": "novice",
  "isTrainingSession": true,
  "instructorId": "instructor-uuid-123",
  "trainingNotes": "Primera sesión de conducción con rotativo.",
  "trainingObjectives": [
    "Mejorar control en giros",
    "Reducir velocidad en curvas"
  ],
  "evaluated": true,
  "evaluationId": "eval-uuid-456",
  "evaluatedAt": "2026-01-13T15:30:00Z",
  "evaluationScore": 85,
  "tags": ["formacion", "inicial"],
  "isReference": false
}
```

---

## ✅ VERIFICACIÓN POST-MIGRACIÓN

### 1. Verificar en PostgreSQL

```sql
-- Ver estructura de la tabla
\d "Session"

-- Verificar índices
\di idx_session_training_metadata
```

### 2. Verificar en Backend

```typescript
// backend/src/test-training-metadata.ts
import { prisma } from './lib/prisma';
import { createInitialTrainingMetadata } from './types/trainingMetadata';

async function test() {
    // Crear metadata
    const metadata = createInitialTrainingMetadata('novice', true);
    
    // Obtener una sesión
    const session = await prisma.session.findFirst();
    
    if (session) {
        // Actualizar con metadata
        await prisma.session.update({
            where: { id: session.id },
            data: { trainingMetadata: metadata }
        });
        
        console.log('✅ training_metadata aplicado correctamente');
    }
}

test();
```

### 3. Verificar en Frontend

```tsx
// Usar el selector
import { DriverProfileSelector } from '@/components/formacion';

<DriverProfileSelector
    value="novice"
    onChange={(profile) => console.log(profile)}
    isTrainingSession={true}
/>
```

---

## 🔧 TROUBLESHOOTING

### Error: "column already exists"
```
ERROR: column "trainingMetadata" of relation "Session" already exists
```

**Solución:** La columna ya existe, no necesitas aplicar la migración.

```sql
-- Verificar que existe
SELECT column_name FROM information_schema.columns 
WHERE table_name = 'Session' AND column_name = 'trainingMetadata';
```

---

### Error: "permission denied"
```
ERROR: permission denied for table Session
```

**Solución:** Tu usuario de PostgreSQL no tiene permisos de ALTER TABLE.

```sql
-- Opción 1: Conectar como superusuario
psql -U postgres $DATABASE_URL -f database/migrations/010_add_training_metadata_to_sessions.sql

-- Opción 2: Otorgar permisos (como superusuario)
GRANT ALL PRIVILEGES ON TABLE "Session" TO tu_usuario;
```

---

### Error: "index already exists"
```
ERROR: relation "idx_session_training_metadata" already exists
```

**Solución:** El índice ya existe, pero puedes recrearlo:

```sql
DROP INDEX IF EXISTS idx_session_training_metadata;
CREATE INDEX idx_session_training_metadata ON "Session" USING GIN ("trainingMetadata");
```

---

## 📈 IMPACTO DE LA MIGRACIÓN

### Cambios en la Base de Datos

| Elemento | Antes | Después |
|----------|-------|---------|
| **Columnas en Session** | 21 | 22 (+trainingMetadata) |
| **Tipo de dato** | - | JSONB |
| **Índice GIN** | No | Sí (búsquedas rápidas) |
| **Tamaño estimado** | - | ~500 bytes por sesión con metadata |

### Performance

- **Búsquedas JSON:** Rápidas gracias al índice GIN
- **Escrituras:** Sin impacto significativo
- **Almacenamiento:** JSONB comprimido automáticamente

---

## 🎯 PRÓXIMOS PASOS DESPUÉS DE APLICAR

1. **Verificar migración aplicada** (ver sección de verificación)

2. **Usar en tu código:**
   ```typescript
   import { 
       createInitialTrainingMetadata,
       markAsEvaluated,
       convertToReference 
   } from './types/trainingMetadata';
   ```

3. **Integrar en frontend:**
   ```tsx
   import { DriverProfileSelector } from '@/components/formacion';
   ```

4. **Crear sesiones de formación:**
   - Asignar perfiles a conductores
   - Añadir notas de instructores
   - Evaluar sesiones
   - Convertir a casos de estudio

---

## 📊 RESUMEN

**Migración:** `010_add_training_metadata_to_sessions.sql`  
**Campo añadido:** `trainingMetadata` (JSONB)  
**Índice creado:** `idx_session_training_metadata` (GIN)  
**Tipos:** ✅ Listos en `backend/src/types/trainingMetadata.ts`  
**Tests:** ✅ 22/22 pasando  
**Componentes:** ✅ `DriverProfileSelector` creado  

**Estado:** Listo para aplicar 🚀

---

## 🆘 AYUDA

Si tienes problemas:

1. Verifica que tienes conexión a la BD:
   ```bash
   psql $DATABASE_URL -c "SELECT version();"
   ```

2. Verifica permisos:
   ```sql
   SELECT * FROM information_schema.table_privileges 
   WHERE table_name = 'Session';
   ```

3. Revisa los logs de PostgreSQL

4. Consulta `backend/.env` para verificar DATABASE_URL

---

**MIGRACIÓN LISTA PARA APLICAR** ✅

Elige una de las 4 opciones y ejecuta. El sistema quedará completamente funcional.
