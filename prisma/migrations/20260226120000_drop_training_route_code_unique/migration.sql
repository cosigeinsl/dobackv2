-- Eliminar índice único legacy en code que impide rutas R1..R20 por org
-- El único correcto es (organizationId, code)
DROP INDEX IF EXISTS "TrainingRoute_code_key";
