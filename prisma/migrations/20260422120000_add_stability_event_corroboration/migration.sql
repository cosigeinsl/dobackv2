-- Tabla de corroboración de eventos de estabilidad por GPS.
-- Un evento de stability_events queda corroborado si, en una ventana de
-- ±2 s alrededor de su timestamp, el GPS registra un cambio brusco de
-- velocidad o de dirección consistente con una maniobra física real.
--
-- Poblada por `backend/src/scripts/gps-corroboration/recompute-corroboration.ts`.
-- Usada por VehicleReportFichaService cuando la opción gpsCorroboratedOnly=true.
--
-- Idempotente: la tabla ya existe en entornos donde se creó manualmente
-- el 2026-04-22. `IF NOT EXISTS` permite aplicar la migración sin error.

CREATE TABLE IF NOT EXISTS "stability_event_corroboration" (
    "event_id" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'gps_speed_heading_window_2s',
    "speed_delta_kmh" DOUBLE PRECISION,
    "heading_delta_deg" DOUBLE PRECISION,
    "computed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stability_event_corroboration_pkey" PRIMARY KEY ("event_id")
);

CREATE INDEX IF NOT EXISTS "idx_stab_ev_corr_method" ON "stability_event_corroboration"("method");
