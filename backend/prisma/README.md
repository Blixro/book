# Database Migrations & Seeding

This directory contains the Prisma schema, migration history, and instructions
for applying migrations and seeding the PostgreSQL database for the ApnaDemand
Event Booking Platform.

> Task 2.2 — Generate and run the initial Prisma migration, seed the database
> with initial data, and verify all tables/indexes are created correctly.

## Prerequisites

1. PostgreSQL 15+ running and reachable.
2. `DATABASE_URL` set in `backend/.env`, e.g.:

   ```
   DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/apnademand?schema=public"
   ```

3. Dependencies installed:

   ```bash
   cd backend
   npm install
   ```

## 1. Generate the Prisma Client

```bash
npm run db:generate      # prisma generate
```

## 2. Apply Migrations

The migration history (applied in lexicographic order of folder name) is:

| Migration                                          | Purpose                                                                 |
| -------------------------------------------------- | ----------------------------------------------------------------------- |
| `20260627213737_init`                              | Creates the base 31 tables, every enum, all indexes, and foreign keys   |
| `20260628000000_add_vendor_multi_service_request`  | Adds multi-service request tracking columns to `vendors`                |
| `20260628000000_add_vendor_staff_portfolio`        | Adds the `portfolio` JSONB column to `vendor_staff`                      |
| `20260628000000_support_ticket_messages`           | Adds `first_response_at` to `support_tickets` and the `ticket_messages` table |
| `20260629000000_add_service_type_configs`          | Adds the 7 service-type config columns to `services` (salon/photography/catering/dj/tent-house) |

Together these produce **33 application tables** (the original 32 plus
`ticket_messages`) matching `schema.prisma`. The `_prisma_migrations` table is
Prisma's internal bookkeeping and is not counted.

### Local / development

```bash
npm run db:migrate       # prisma migrate dev
```

`prisma migrate dev` will:
- Apply any pending migrations to your database.
- Regenerate the Prisma Client.
- Run the seed script automatically (configured via the `prisma.seed` key in
  `package.json`).

If you need to create a brand new migration after changing `schema.prisma`:

```bash
npx prisma migrate dev --name <descriptive_migration_name>
```

### Production / staging

```bash
npm run db:migrate:prod  # prisma migrate deploy
```

`prisma migrate deploy` applies committed migrations without prompting and does
**not** run the seed automatically. Seed separately if required (see below).

## 3. Seed Initial Data

```bash
npm run db:seed          # tsx src/seeds/index.ts
```

The seed script is **idempotent** — running it multiple times will not create
duplicates. It provisions:

| Entity            | Count | Notes                                                        |
| ----------------- | ----- | ------------------------------------------------------------ |
| Admin user        | 1     | Role `ADMIN`, with an escrow wallet                          |
| Categories        | 7     | Hotel, Banquet, Salon, Tent House, Photography, Catering, DJ |
| Sub-categories    | 11    | Across Hotel, Banquet, Salon, Photography, Catering          |
| Commission rules  | 7     | One active rule per service type/category                    |

### Default admin credentials (development only)

```
Email:    admin@apnademand.com
Password: Admin@123
```

Override these in any shared/production environment using environment variables
before running the seed:

```
SEED_ADMIN_EMAIL=...
SEED_ADMIN_PHONE=...
SEED_ADMIN_PASSWORD=...
SEED_ADMIN_NAME=...
```

> Security note: change the admin password immediately after the first login in
> any non-local environment. Never deploy with the default password.

## 4. Verify Tables & Indexes

Run the automated verification script, which connects to the database and
asserts every expected table, the service-type config columns, and a
representative set of indexes are present (exits non-zero if anything is
missing, so it doubles as a CI gate):

```bash
npm run db:verify        # tsx src/scripts/verify-schema.ts
```

You can also open Prisma Studio to browse the seeded data:

```bash
npm run db:studio        # prisma studio
```

Or verify directly with `psql`:

```sql
-- List all tables (expect 33 application tables)
\dt

-- List all indexes
\di

-- Confirm seed data
SELECT email, role, status FROM users WHERE role = 'ADMIN';
SELECT name, slug, display_order FROM categories ORDER BY display_order;
SELECT category_id, service_type, commission_percentage, status FROM commission_rules;
SELECT name, slug FROM sub_categories ORDER BY display_order;
```

To confirm the migration state matches the schema and database:

```bash
npx prisma migrate status
```

A clean result reports "Database schema is up to date!".

## Resetting the Database (development only)

This **drops all data**, re-applies every migration, and re-runs the seed:

```bash
npx prisma migrate reset
```

Do not run this against a production database.
