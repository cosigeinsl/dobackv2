-- AlterTable
ALTER TABLE "public"."Organization" ADD COLUMN IF NOT EXISTS "formacionHabilitada" BOOLEAN NOT NULL DEFAULT false;
