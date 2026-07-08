-- Support ticket communication (Req 19.3)
-- Adds the first-response SLA timestamp and the threaded ticket_messages table.

-- 1. First-response SLA column on support_tickets.
ALTER TABLE "support_tickets"
  ADD COLUMN IF NOT EXISTS "first_response_at" TIMESTAMP(3);

-- 2. Threaded messages exchanged on a support ticket, with optional file
--    attachments (S3 URLs) and an INTERNAL flag for staff-only notes.
CREATE TABLE IF NOT EXISTS "ticket_messages" (
  "id"          TEXT NOT NULL,
  "ticket_id"   TEXT NOT NULL,
  "sender_id"   TEXT NOT NULL,
  "sender_role" TEXT NOT NULL,
  "message"     TEXT NOT NULL,
  "attachments" TEXT[],
  "internal"    BOOLEAN NOT NULL DEFAULT false,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ticket_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ticket_messages_ticket_id_idx"
  ON "ticket_messages"("ticket_id");

CREATE INDEX IF NOT EXISTS "ticket_messages_created_at_idx"
  ON "ticket_messages"("created_at");

-- Foreign key: a message belongs to a ticket; deleting the ticket cascades.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ticket_messages_ticket_id_fkey'
  ) THEN
    ALTER TABLE "ticket_messages"
      ADD CONSTRAINT "ticket_messages_ticket_id_fkey"
      FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
