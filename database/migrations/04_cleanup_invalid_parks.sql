-- ==========================================================
-- 04_cleanup_invalid_parks.sql
-- Limpieza segura de parques "inválidos"
-- Requiere contexto de tenant. Modo seguro:
--    SET app.org_id = '<UUID-ORG>' (o NULL si single-tenant)
-- Usa organization_id si existe; si no, borra solo por nombre.
-- Incluye pre-check y post-check. Idempotente.
-- ==========================================================

BEGIN;

-- 0) Capturar contexto de tenant (opcional)
--    Para multi-tenant, ejecuta antes:
--    SET app.org_id = 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx';
--    Para single-tenant, puedes omitirlo o SET ... TO NULL;
--    Nota: current_setting('app.org_id', true) devuelve NULL si no está definida.

-- 1) Preparar lista de parques inválidos
CREATE TEMP TABLE tmp_invalid_parks(name TEXT) ON COMMIT DROP;
INSERT INTO tmp_invalid_parks(name) VALUES
  ('Parque Central'),
  ('Parque Chamberí'),
  ('Parque Vallecas'),
  ('Parque Carabanchel');

-- 2) Pre-check: ver cuántos candidatos hay por tenant
WITH org_ctx AS (
  SELECT current_setting('app.org_id', true) AS org_id
),
cols AS (
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Park' AND column_name='organization_id'
  ) AS has_org_col
)
SELECT
  p.id, p.name,
  (SELECT org_id FROM org_ctx) AS org_id_ctx,
  CASE WHEN (SELECT has_org_col FROM cols)
       THEN (p."organizationId"::text)
       ELSE NULL
  END AS organization_id
FROM "Park" p
JOIN tmp_invalid_parks t ON t.name = p.name
ORDER BY p.name;

-- 3) Borrado seguro
DO $$
DECLARE
  v_has_org_col BOOLEAN;
  v_org_id TEXT;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Park' AND column_name='organizationId'
  ) INTO v_has_org_col;

  v_org_id := current_setting('app.org_id', true); -- puede ser NULL

  IF v_has_org_col AND v_org_id IS NOT NULL THEN
    EXECUTE $d$
      DELETE FROM "Park"
      WHERE name IN (SELECT name FROM tmp_invalid_parks)
        AND "organizationId"::text = $1
    $d$ USING v_org_id;
  ELSE
    -- Single-tenant o sin columna organization_id: borrar por nombre únicamente
    DELETE FROM "Park"
    WHERE name IN (SELECT name FROM tmp_invalid_parks);
  END IF;
END $$;

-- 4) Post-check
SELECT name, COUNT(*) AS remaining
FROM "Park" p
RIGHT JOIN tmp_invalid_parks t ON t.name = p.name
GROUP BY name
ORDER BY name;

COMMIT;

-- (Opcional) Esperado tras limpieza:
-- - Quedan solo los parques válidos (p.ej., Rozas, Alcobendas)

