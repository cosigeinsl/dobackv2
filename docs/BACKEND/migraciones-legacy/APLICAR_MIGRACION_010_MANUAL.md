# APLICAR MIGRACIÓN 010 - INSTRUCCIONES SIMPLES

## OPCIÓN 1: Desde pgAdmin (MÁS FÁCIL) ⭐

1. Abre **pgAdmin**
2. Conecta a tu base de datos `doback_db`
3. Click derecho en la base de datos → **Query Tool**
4. Abre el archivo: `database\migrations\010_fix_evaluations_notes_not_null.sql`
5. Click en **Execute** (F5)
6. Revisa los mensajes en la pestaña "Messages" - deberías ver:
   ```
   NOTICE:  ✅ MIGRACIÓN 010 COMPLETADA EXITOSAMENTE
   ```

---

## OPCIÓN 2: Desde DBeaver

1. Abre **DBeaver**
2. Conecta a `doback_db`
3. Click derecho en la conexión → **SQL Editor** → **New SQL Script**
4. Abre el archivo: `database\migrations\010_fix_evaluations_notes_not_null.sql`
5. Pega el contenido y ejecuta (Ctrl+Enter)
6. Revisa los mensajes

---

## OPCIÓN 3: Desde psql (Terminal)

```powershell
# Ejecuta este comando (reemplaza PASSWORD con tu contraseña real)
$env:PGPASSWORD="TU_PASSWORD_AQUI"
psql -h localhost -p 5432 -U doback_user -d doback_db -f database\migrations\010_fix_evaluations_notes_not_null.sql
```

---

## OPCIÓN 4: Desde el backend con Prisma

Si tienes Prisma configurado correctamente:

```powershell
cd backend
npx prisma db execute --file ../database/migrations/010_fix_evaluations_notes_not_null.sql --schema ./prisma/schema.prisma
```

---

## VERIFICACIÓN POST-MIGRACIÓN

Después de aplicar, ejecuta esta query para verificar:

```sql
-- Verificar que el campo es NOT NULL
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

Si ves `is_nullable = NO`, ¡la migración fue exitosa! ✅

---

## SI HAY PROBLEMAS

Si obtienes un error, copia el mensaje de error completo y yo te ayudaré a resolverlo.

Errores comunes:
- "password authentication failed" → Verifica tu contraseña
- "relation evaluations does not exist" → La tabla no existe aún
- "null value violates not-null constraint" → Hay inserciones concurrentes, vuelve a ejecutar

---

**Archivo de migración**: `database\migrations\010_fix_evaluations_notes_not_null.sql`
