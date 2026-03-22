# Reparar migración `20260210180000_rename_students_to_conductores` (sin borrar datos)

Si falló con `idx_student_exercises_student does not exist`, el SQL ya está corregido en el repo (idempotente).

1. Marcar el intento fallido como revertido:
   ```bash
   cd backend && npx prisma migrate resolve --rolled-back 20260210180000_rename_students_to_conductores --schema=../prisma/schema.prisma
   ```
2. Volver a aplicar migraciones:
   ```bash
   npx prisma migrate deploy --schema=../prisma/schema.prisma
   ```

No hace falta vaciar la base: la migración nueva solo renombra/crea lo que falte.
