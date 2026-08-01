-- Run this in Supabase SQL Editor (or psql) if Prisma reports missing columns on document_library.
-- Safe to re-run: uses IF NOT EXISTS / idempotent constraint blocks.

-- Fork link (global template → company copy)
ALTER TABLE "document_library" ADD COLUMN IF NOT EXISTS "source_global_document_id" BIGINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'document_library_source_global_document_id_fkey'
  ) THEN
    ALTER TABLE "document_library"
      ADD CONSTRAINT "document_library_source_global_document_id_fkey"
      FOREIGN KEY ("source_global_document_id") REFERENCES "document_library"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_document_library_company_source" ON "document_library"("company_id", "source_global_document_id");

-- Version counter (platform / tenant PATCH increments)
ALTER TABLE "document_library" ADD COLUMN IF NOT EXISTS "document_version" INTEGER NOT NULL DEFAULT 1;

-- Collection + jurisdiction metadata
ALTER TABLE "document_library" ADD COLUMN IF NOT EXISTS "collection_mode" VARCHAR(24) NOT NULL DEFAULT 'manual';
ALTER TABLE "document_library" ADD COLUMN IF NOT EXISTS "jurisdiction" VARCHAR(24) NOT NULL DEFAULT 'international';
