-- CreateTable
CREATE TABLE "observability_settings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "logging" JSONB NOT NULL,
    "metrics" JSONB NOT NULL,
    "alerts" JSONB NOT NULL,
    "retention" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "observability_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "observability_settings_organizationId_key" ON "observability_settings"("organizationId");

-- AddForeignKey
ALTER TABLE "observability_settings" ADD CONSTRAINT "observability_settings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
