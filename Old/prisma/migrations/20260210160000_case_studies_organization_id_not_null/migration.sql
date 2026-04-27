-- AlterTable
-- Hacer organization_id obligatorio en case_studies (formación multi-org).
-- Ejecutar scripts/audit-case-studies-org.ts antes para verificar que no hay NULL.
ALTER TABLE "public"."case_studies" ALTER COLUMN "organization_id" SET NOT NULL;
