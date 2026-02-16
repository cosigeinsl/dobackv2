-- =============================================================================
-- Importar geocercas Alcobendas y Las Rozas para detección de clave 1 (en parque)
-- Ejecutar en VPS: psql -U usuario -d nombre_bd -f import_geocercas_alcobendas_lasrozas.sql
--
-- Si usas otra organización, reemplaza 9d91c088-5941-40d7-8ff0-7bcd104fd563
-- en las 4 ocurrencias (2 INSERT + 2 WHERE NOT EXISTS).
-- =============================================================================

-- Solo insertar si no existen (por externalId)
INSERT INTO "Geofence" (
    id,
    "externalId",
    name,
    description,
    tag,
    type,
    mode,
    enabled,
    live,
    geometry,
    "geometryCenter",
    "geometryRadius",
    "organizationId",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid(),
    'alcobendas',
    'Parque Alcobendas',
    'Parque Alcobendas',
    'parque',
    'POLYGON',
    'CAR',
    true,
    true,
    '{"type":"Polygon","coordinates":[[[-3.6182157851212655,40.536219940618956],[-3.6187156196533077,40.535932037075234],[-3.6190628730376395,40.53536422371056],[-3.6187156196533077,40.53474842065209],[-3.6174055269571213,40.53521227257284],[-3.6178580090653005,40.53576009413895],[-3.6182157851212655,40.536219940618956]]]}'::jsonb,
    '{"type":"Point","coordinates":[-3.618328905581324,40.53553949812811]}'::jsonb,
    71,
    '9d91c088-5941-40d7-8ff0-7bcd104fd563',
    NOW(),
    NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM "Geofence"
    WHERE "externalId" = 'alcobendas'
      AND "organizationId" = '9d91c088-5941-40d7-8ff0-7bcd104fd563'
);

INSERT INTO "Geofence" (
    id,
    "externalId",
    name,
    description,
    tag,
    type,
    mode,
    enabled,
    live,
    geometry,
    "geometryCenter",
    "geometryRadius",
    "organizationId",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid(),
    'rozas',
    'Parque Las Rozas',
    'Parque Las Rozas',
    'parque',
    'POLYGON',
    'CAR',
    true,
    true,
    '{"type":"Polygon","coordinates":[[[-3.882527830598985,40.522446644291804],[-3.885049401361806,40.52202614940602],[-3.8860568185063227,40.52123119187465],[-3.8857337990522645,40.52059276350729],[-3.8854373247357885,40.51932205133368],[-3.884809550811229,40.51823543735193],[-3.880560004250965,40.51917521255216],[-3.882527830598985,40.522446644291804]]]}'::jsonb,
    '{"type":"Point","coordinates":[-3.8843106756167662,40.520432778616794]}'::jsonb,
    222,
    '9d91c088-5941-40d7-8ff0-7bcd104fd563',
    NOW(),
    NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM "Geofence"
    WHERE "externalId" = 'rozas'
      AND "organizationId" = '9d91c088-5941-40d7-8ff0-7bcd104fd563'
);

-- Opcional: poblar geometry_postgis desde geometry (si la columna existe y hay PostGIS)
-- UPDATE "Geofence" SET geometry_postgis = ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326)
-- WHERE "organizationId" = '9d91c088-5941-40d7-8ff0-7bcd104fd563' AND geometry_postgis IS NULL;
