-- Task 10.3: Store staff portfolios.
-- Adds a JSONB `portfolio` column to vendor_staff to persist each staff
-- member's portfolio (array of portfolio items: title, category, before/after
-- photos, description). Certifications are already stored in the existing
-- `certifications` TEXT[] column.
--
-- Migration note: run `npx prisma migrate deploy` (or `npx prisma migrate dev`)
-- to apply this migration against the database. The column is nullable so it is
-- backward compatible with existing rows.

-- AlterTable
ALTER TABLE "vendor_staff" ADD COLUMN "portfolio" JSONB;
