-- Restrict root FKs: evitar borrado en cascada de Organization cuando hay User/Vehicle/Session.
-- User.organizationId: SET NULL -> RESTRICT (no borrar org si hay usuarios)
-- Vehicle.organizationId: ya RESTRICT en DB, schema sync
-- Session: ya RESTRICT (migración anterior)

-- User.organizationId -> Organization
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_organizationId_fkey";
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
