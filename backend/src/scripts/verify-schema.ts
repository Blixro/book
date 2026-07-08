/**
 * Schema verification script (Task 2.2).
 *
 * Verifies that every table, the service-type config columns, and the indexes
 * declared in `prisma/schema.prisma` actually exist in the connected
 * PostgreSQL database. Run this AFTER applying migrations:
 *
 *   npm run db:migrate:prod      # or: npx prisma migrate deploy
 *   npm run db:verify            # this script
 *
 * It exits with a non-zero code if anything is missing, so it can also be used
 * as a CI gate.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// All tables declared in schema.prisma (via @@map). Keep in sync with the
// schema. `_prisma_migrations` is Prisma's internal bookkeeping table.
const EXPECTED_TABLES = [
  "users",
  "vendors",
  "vendor_branches",
  "vendor_staff",
  "categories",
  "sub_categories",
  "services",
  "room_types",
  "banquet_halls",
  "food_menus",
  "decoration_packages",
  "bookings",
  "booking_services",
  "payment_milestones",
  "payments",
  "escrow_wallets",
  "escrow_transactions",
  "settlements",
  "quote_requests",
  "quotes",
  "site_visits",
  "reviews",
  "commission_rules",
  "featured_listings",
  "lead_boosts",
  "referrals",
  "notifications",
  "availability_blocks",
  "packages",
  "cancellation_requests",
  "support_tickets",
  "ticket_messages",
  "audit_logs",
];

// Service-type specific config columns added in
// 20260629000000_add_service_type_configs. These are the most drift-prone
// columns, so we assert them explicitly.
const EXPECTED_SERVICE_COLUMNS = [
  "salon_services",
  "salon_artists",
  "salon_home_service",
  "photography_config",
  "catering_config",
  "dj_config",
  "tent_house_config",
];

// A representative set of indexes that must exist for the platform to perform
// correctly (search, filtering, foreign-key lookups, uniqueness).
const EXPECTED_INDEXES = [
  "users_email_key",
  "users_phone_key",
  "vendors_user_id_key",
  "vendors_status_idx",
  "categories_slug_key",
  "sub_categories_category_id_slug_key",
  "services_service_type_idx",
  "services_status_idx",
  "services_featured_idx",
  "bookings_booking_number_key",
  "bookings_event_date_idx",
  "payment_milestones_booking_id_step_key",
  "payments_order_id_key",
  "reviews_booking_id_key",
  "support_tickets_ticket_number_key",
  "ticket_messages_ticket_id_idx",
];

interface NameRow {
  name: string;
}

async function getExistingTables(): Promise<Set<string>> {
  const rows = await prisma.$queryRaw<NameRow[]>`
    SELECT table_name AS name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  `;
  return new Set(rows.map((r) => r.name));
}

async function getServiceColumns(): Promise<Set<string>> {
  const rows = await prisma.$queryRaw<NameRow[]>`
    SELECT column_name AS name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'services'
  `;
  return new Set(rows.map((r) => r.name));
}

async function getExistingIndexes(): Promise<Set<string>> {
  const rows = await prisma.$queryRaw<NameRow[]>`
    SELECT indexname AS name
    FROM pg_indexes
    WHERE schemaname = 'public'
  `;
  return new Set(rows.map((r) => r.name));
}

function report(label: string, expected: string[], existing: Set<string>): string[] {
  const missing = expected.filter((name) => !existing.has(name));
  if (missing.length === 0) {
    console.log(`✅ ${label}: all ${expected.length} present`);
  } else {
    console.error(`❌ ${label}: missing ${missing.length} -> ${missing.join(", ")}`);
  }
  return missing;
}

async function main(): Promise<void> {
  console.log("🔍 Verifying database schema...\n");

  const [tables, serviceColumns, indexes] = await Promise.all([
    getExistingTables(),
    getServiceColumns(),
    getExistingIndexes(),
  ]);

  const missing: string[] = [];
  missing.push(...report("Tables", EXPECTED_TABLES, tables));
  missing.push(...report("Service config columns", EXPECTED_SERVICE_COLUMNS, serviceColumns));
  missing.push(...report("Indexes", EXPECTED_INDEXES, indexes));

  console.log("");
  if (missing.length > 0) {
    console.error(
      `❌ Verification FAILED: ${missing.length} object(s) missing. Run \`npx prisma migrate deploy\`.`
    );
    process.exitCode = 1;
    return;
  }
  console.log("🎉 Verification PASSED: schema matches expectations.");
}

main()
  .catch((e) => {
    console.error("❌ Error during verification:", e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
