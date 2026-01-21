-- Migración 010: Añadir parámetros físicos del firmware a VehicleConfiguration
-- Fecha: 2026-01-15
-- Descripción: Añade campos para almacenar parámetros físicos del firmware (coeff, alpha, alphav, k1-k4)

-- Añadir columnas de parámetros físicos básicos
ALTER TABLE "VehicleConfiguration" 
ADD COLUMN IF NOT EXISTS "cgHeight" DOUBLE PRECISION DEFAULT 1.3,
ADD COLUMN IF NOT EXISTS "trackWidth" DOUBLE PRECISION DEFAULT 2.1,
ADD COLUMN IF NOT EXISTS "wheelbase" DOUBLE PRECISION DEFAULT 4.5,
ADD COLUMN IF NOT EXISTS "wheelbaseFrontal" DOUBLE PRECISION DEFAULT 1.1,
ADD COLUMN IF NOT EXISTS "mass" DOUBLE PRECISION DEFAULT 12000;

-- Añadir columnas de parámetros de estabilidad
ALTER TABLE "VehicleConfiguration"
ADD COLUMN IF NOT EXISTS "coeff" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "alpha" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "alphav" DOUBLE PRECISION;

-- Añadir columnas de constantes de estabilidad (k1-k4)
ALTER TABLE "VehicleConfiguration"
ADD COLUMN IF NOT EXISTS "k1" DOUBLE PRECISION DEFAULT 1.15,
ADD COLUMN IF NOT EXISTS "k2" DOUBLE PRECISION DEFAULT 1.0,
ADD COLUMN IF NOT EXISTS "k3" DOUBLE PRECISION DEFAULT 0.7,
ADD COLUMN IF NOT EXISTS "k4" DOUBLE PRECISION DEFAULT 1.1;

-- Añadir columnas de metadata
ALTER TABLE "VehicleConfiguration"
ADD COLUMN IF NOT EXISTS "firmwareVersion" TEXT,
ADD COLUMN IF NOT EXISTS "calibrationDate" TIMESTAMP(3);

-- Comentarios para documentación
COMMENT ON COLUMN "VehicleConfiguration"."cgHeight" IS 'h: Altura centro de gravedad (m) - default 1300mm';
COMMENT ON COLUMN "VehicleConfiguration"."trackWidth" IS 's: Semivia (m) - default 2100mm';
COMMENT ON COLUMN "VehicleConfiguration"."wheelbase" IS 'd1: Distancia entre ejes (m)';
COMMENT ON COLUMN "VehicleConfiguration"."wheelbaseFrontal" IS 'k4: Distancia entre ejes frontal (m) - default 1100mm';
COMMENT ON COLUMN "VehicleConfiguration"."coeff" IS 'Coeficiente de estabilidad (usado en cálculo de wcrit)';
COMMENT ON COLUMN "VehicleConfiguration"."alpha" IS 'Ángulo crítico lateral (rad)';
COMMENT ON COLUMN "VehicleConfiguration"."alphav" IS 'Ángulo crítico vertical (rad)';
COMMENT ON COLUMN "VehicleConfiguration"."k1" IS 'Factor de peso para inclinación lateral (default firmware: 1.15)';
COMMENT ON COLUMN "VehicleConfiguration"."k2" IS 'Factor de peso para velocidad angular (default firmware: 1.0)';
COMMENT ON COLUMN "VehicleConfiguration"."k3" IS 'Umbral LEDs (default firmware: 0.7)';
COMMENT ON COLUMN "VehicleConfiguration"."k4" IS 'Distancia entre ejes frontal (m) - default 1100mm';
