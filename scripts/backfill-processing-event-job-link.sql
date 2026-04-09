-- Backfill: Link orphan ProcessingEvents to their IngestionJobs
--
-- Strategy: Match by fileName + vehicleId + close timestamp (within 1 hour).
-- Only updates ProcessingEvents where ingestionJobId IS NULL.
-- Safe to run multiple times (idempotent).
--
-- Run with: psql $DATABASE_URL -f scripts/backfill-processing-event-job-link.sql

BEGIN;

-- Show current state
SELECT
    COUNT(*) AS total_processing_events,
    COUNT("ingestionJobId") AS already_linked,
    COUNT(*) - COUNT("ingestionJobId") AS orphans
FROM "ProcessingEvent";

-- Backfill: match on fileName + vehicleId + timestamp within 1 hour
UPDATE "ProcessingEvent" pe
SET "ingestionJobId" = ij.id
FROM "IngestionJob" ij
WHERE pe."ingestionJobId" IS NULL
  AND pe."fileName" = ij."fileName"
  AND pe."vehicleId" = ij."vehicleId"
  AND pe."organizationId" = ij."organizationId"
  AND ABS(EXTRACT(EPOCH FROM (pe."timestamp" - ij."detectedAt"))) < 3600;

-- Show result
SELECT
    COUNT(*) AS total_processing_events,
    COUNT("ingestionJobId") AS now_linked,
    COUNT(*) - COUNT("ingestionJobId") AS still_orphans
FROM "ProcessingEvent";

COMMIT;
