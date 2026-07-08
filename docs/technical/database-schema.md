# Database Schema Documentation

> Task 89 — Database schema documentation. Source of truth:
> `backend/prisma/schema.prisma`. ORM: Prisma; DB: PostgreSQL 15. IDs are UUIDs;
> column names are snake_case (`@map`); tables use `@@map` where applicable.

## Generating an always-current schema view

```bash
cd backend
npx prisma generate          # regenerate the typed client
npx prisma studio            # browse data + relations in a UI
npx prisma migrate dev       # create/apply a dev migration from schema changes
npm run db:migrate:prod      # apply committed migrations in prod (migrate deploy)
npm run db:verify            # validate the live schema (scripts/verify-schema.ts)
```
For an ERD, use a Prisma ERD generator (e.g. `prisma-erd-generator`) or import
the schema into dbdiagram.io / DataGrip.

## Entity map (38 models)

### Identity & access
| Model | Purpose | Key relations |
|-------|---------|---------------|
| `User` | Customers, vendors, admins | role (`UserRole`), status; 1:1 `Vendor`, 1:1 `EscrowWallet` |
| `Vendor` | Vendor business profile, KYC, status | belongs to `User`; has branches, staff, services, settlements, payouts |
| `VendorBranch` | Physical branch/location of a vendor | belongs to `Vendor` |
| `VendorStaff` | Staff accounts under a vendor | belongs to `Vendor` |
| `AuditLog` | Security/admin action audit trail | optional `User` |

### Catalog
| Model | Purpose | Key relations |
|-------|---------|---------------|
| `Category` | Top-level service categories | has `SubCategory`, `Service` |
| `SubCategory` | Sub-categories | belongs to `Category` |
| `Service` | A vendor's bookable service/listing | belongs to `Vendor`/`Category`; status (`ServiceStatus`) |
| `RoomType` | Hotel room types under a service | belongs to `Service` |
| `BanquetHall` | Banquet-hall-specific attributes | belongs to `Service` |
| `FoodMenu` | Catering menus | belongs to `Service` |
| `DecorationPackage` | Decoration options | belongs to `Service` |
| `Package` | Pre-built or custom bundles (`PackageType`) | links multiple services |
| `AvailabilityBlock` | Availability/blocked windows | belongs to `Service` (conflict detection) |

### Booking & quotes
| Model | Purpose | Key relations |
|-------|---------|---------------|
| `Booking` | Core booking record | `BookingType`, `BookingStatus`, `PaymentStatus`; has milestones, services, review |
| `BookingService` | Line items for package bookings | belongs to `Booking` |
| `PaymentMilestone` | Milestone payment schedule | belongs to `Booking`; `MilestoneStatus` |
| `QuoteRequest` | Customer request for a quote | belongs to `User`; `QuoteRequestStatus` |
| `Quote` | Vendor/customer quote + negotiation | belongs to `QuoteRequest`; `QuoteStatus`, `QuoteIssuedBy` |
| `SiteVisit` | Scheduled physical visit | `SiteVisitStatus` |

### Payments, escrow & settlement
| Model | Purpose | Key relations |
|-------|---------|---------------|
| `Payment` | Gateway payment record | unique `order_id`; `PaymentGateway`, `PaymentStatus` |
| `EscrowWallet` | Per-user/vendor escrow balance | 1:1 `User`; has transactions |
| `EscrowTransaction` | Escrow ledger entries | `TransactionType` (DEPOSIT/RELEASE/...), `TransactionStatus` |
| `Settlement` | Vendor settlement record | belongs to `Vendor`; `SettlementStatus` |
| `VendorPayout` | Bank payout for a settlement | PENDING → COMPLETED |
| `CommissionRule` | Platform commission config | optional per `Category` |

### Engagement & growth
| Model | Purpose | Key relations |
|-------|---------|---------------|
| `Review` | Booking reviews + ratings | belongs to `Booking`; `ReviewStatus` |
| `FeaturedListing` | Paid featured placement | belongs to `Vendor`; `FeaturedTier` |
| `LeadBoost` | Paid lead boosting | belongs to `Vendor` |
| `Referral` | Referral program records | referrer/referee; `ReferralStatus` |
| `Notification` | User notifications | `NotificationChannel` (IN_APP/EMAIL/SMS) |

### Support & communication
| Model | Purpose | Key relations |
|-------|---------|---------------|
| `SupportTicket` | Support/dispute tickets | unique `ticket_number`; `TicketStatus`, `TicketPriority` |
| `TicketMessage` | Threaded ticket messages | belongs to `SupportTicket`; INTERNAL notes + S3 attachments |
| `ChatRoom` | Per-booking chat room | 1:1 `Booking` |
| `ChatMessage` | Chat messages | belongs to `ChatRoom`; read receipts |
| `CancellationRequest` | Cancellation + refund requests | belongs to `Booking`; `CancellationRequestStatus` |

### Platform config
| Model | Purpose |
|-------|---------|
| `PlatformSetting` | Admin-managed key/value (JSON) config store |

## Enums

`UserRole`, `UserStatus`, `VendorType`, `VendorStatus`, `ServiceStatus`,
`BookingType`, `BookingStatus`, `PaymentStatus`, `MilestoneStatus`,
`PaymentGateway`, `TransactionType`, `TransactionStatus`, `SettlementStatus`,
`QuoteRequestStatus`, `QuoteStatus`, `QuoteIssuedBy`, `SiteVisitStatus`,
`ReviewStatus`, `CancellationRequestStatus`, `TicketStatus`, `TicketPriority`,
`FeaturedTier`, `PackageType`, `NotificationChannel`, `ReferralStatus`.

## Conventions & integrity notes

- **PKs:** UUID v4 (`@default(uuid())`).
- **Naming:** model fields camelCase, DB columns snake_case via `@map`.
- **Soft state:** lifecycle is modeled via status enums rather than hard deletes
  where auditability matters (bookings, payments, escrow).
- **Money:** monetary amounts use `Decimal` (e.g. `DECIMAL(12,2)`), never float.
- **Sensitive fields:** PII such as PAN / bank account numbers are encrypted at
  rest with AES-256-GCM when `FIELD_ENCRYPTION_KEY` is set (see env-vars doc).
- **Escrow is the source of truth** for held funds; the bank payout leg
  (`VendorPayout`) is reconciled against it.
- **Migrations** live in `backend/prisma/migrations/` and are applied with
  `prisma migrate deploy` in CI/CD before the app starts.
