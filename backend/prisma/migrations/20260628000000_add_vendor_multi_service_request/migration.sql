-- Multi-service upgrade request tracking on vendors.
-- A vendor first requests multi-service capability; an admin then approves it
-- (setting multi_service_enabled = true), after which the vendor may add
-- additional service types to their business_types array.

ALTER TABLE "vendors"
  ADD COLUMN "multi_service_requested" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "multi_service_requested_at" TIMESTAMP(3),
  ADD COLUMN "multi_service_request_note" TEXT;
