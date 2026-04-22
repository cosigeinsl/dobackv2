-- Forensic tests TP-DBHM-2026-001: pruebas persistidas con raw en disco
-- y análisis + ground truth como JSON. Aislado de pipelines de KPIs.

CREATE TABLE IF NOT EXISTS "ForensicTest" (
    "id"                  TEXT        NOT NULL DEFAULT gen_random_uuid(),
    "organizationId"      TEXT        NOT NULL,
    "createdByUserId"     TEXT,
    "vehicleId"           TEXT,
    "deviceIdentifier"    TEXT        NOT NULL,
    "testDate"            TIMESTAMP(3) NOT NULL,
    "tripId"              TEXT,
    "tcCase"              TEXT,
    "plate"               TEXT,
    "fwDoback"            TEXT,
    "fwHums"              TEXT,
    "engineer"            TEXT,
    "driver"              TEXT,
    "plannedRoute"        TEXT,
    "weather"             TEXT,
    "rawFilesDir"         TEXT        NOT NULL,
    "groundTruthJson"     JSONB,
    "analysisResultJson"  JSONB,
    "verdict"             TEXT,
    "observations"        TEXT,
    "createdAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ForensicTest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ForensicTest_organizationId_testDate_idx"
    ON "ForensicTest" ("organizationId", "testDate" DESC);

CREATE INDEX IF NOT EXISTS "ForensicTest_deviceIdentifier_testDate_idx"
    ON "ForensicTest" ("deviceIdentifier", "testDate" DESC);

CREATE INDEX IF NOT EXISTS "ForensicTest_vehicleId_idx"
    ON "ForensicTest" ("vehicleId");
