-- Task 2.2: Reconcile the `services` table with the Prisma schema.
--
-- The initial migration (20260627213737_init) created the `services` table
-- before the service-type specific configuration columns were added to the
-- schema. This migration adds those columns so the database matches
-- schema.prisma. Each column is a single typed JSON blob populated only for
-- services of the matching serviceType; there is no dedicated relational model
-- for these service types.
--
-- All columns are nullable, so this migration is backward compatible with any
-- existing rows. `IF NOT EXISTS` guards make it safe to run against a database
-- where the columns may already have been introduced via `prisma db push`.
--
-- Apply with `npx prisma migrate deploy` (production) or
-- `npx prisma migrate dev` (development).

-- AlterTable
ALTER TABLE "services"
  ADD COLUMN IF NOT EXISTS "salon_services"     JSONB,
  ADD COLUMN IF NOT EXISTS "salon_artists"      JSONB,
  ADD COLUMN IF NOT EXISTS "salon_home_service" JSONB,
  ADD COLUMN IF NOT EXISTS "photography_config" JSONB,
  ADD COLUMN IF NOT EXISTS "catering_config"    JSONB,
  ADD COLUMN IF NOT EXISTS "dj_config"          JSONB,
  ADD COLUMN IF NOT EXISTS "tent_house_config"  JSONB;
