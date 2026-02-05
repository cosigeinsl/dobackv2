-- CreateTable: Alert
CREATE TABLE IF NOT EXISTS "Alert" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "vehicleId" TEXT,
    "vehicleName" TEXT,
    "location" JSONB,
    "organizationId" TEXT NOT NULL,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "acknowledgedBy" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "escalationLevel" INTEGER NOT NULL DEFAULT 0,
    "autoResolved" BOOLEAN NOT NULL DEFAULT false,
    "resolvedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable: AlertRule
CREATE TABLE IF NOT EXISTS "AlertRule" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" TEXT NOT NULL,
    "conditions" JSONB NOT NULL,
    "severity" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "organizationId" TEXT NOT NULL,
    "escalationConfig" JSONB,
    "notificationConfig" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: Alert
CREATE INDEX IF NOT EXISTS "Alert_organizationId_idx" ON "Alert"("organizationId");
CREATE INDEX IF NOT EXISTS "Alert_organizationId_type_idx" ON "Alert"("organizationId", "type");
CREATE INDEX IF NOT EXISTS "Alert_organizationId_severity_idx" ON "Alert"("organizationId", "severity");
CREATE INDEX IF NOT EXISTS "Alert_organizationId_acknowledged_resolvedAt_idx" ON "Alert"("organizationId", "acknowledged", "resolvedAt");

-- CreateIndex: AlertRule
CREATE INDEX IF NOT EXISTS "AlertRule_organizationId_idx" ON "AlertRule"("organizationId");
CREATE INDEX IF NOT EXISTS "AlertRule_organizationId_enabled_idx" ON "AlertRule"("organizationId", "enabled");

-- AddForeignKey: Alert
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: AlertRule
ALTER TABLE "AlertRule" ADD CONSTRAINT "AlertRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
