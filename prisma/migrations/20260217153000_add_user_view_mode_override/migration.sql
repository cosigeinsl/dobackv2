-- Permite definir un modo de vista por usuario (override de organización)
-- Compatible con despliegues donde la tabla pueda existir como "User", "users" o "user".
DO $$
BEGIN
  IF to_regclass('public."User"') IS NOT NULL THEN
    ALTER TABLE public."User"
      ADD COLUMN IF NOT EXISTS "viewModeOverride" TEXT;
  ELSIF to_regclass('public.users') IS NOT NULL THEN
    ALTER TABLE public.users
      ADD COLUMN IF NOT EXISTS "viewModeOverride" TEXT;
  ELSIF to_regclass('public."user"') IS NOT NULL THEN
    ALTER TABLE public."user"
      ADD COLUMN IF NOT EXISTS "viewModeOverride" TEXT;
  ELSE
    RAISE EXCEPTION 'No se encontró tabla objetivo para viewModeOverride (User/users/user)';
  END IF;
END $$;
