# 🏗️ APNA DEMAND EVENT BOOK — COMPLETE DEVELOPMENT PLAN
## Full Deep Analysis — 7 Phases | 60 Steps | Admin-Controlled Ecosystem

---

> **Core Philosophy:** Admin se hi sab control hoga — Vendor, User, Bookings, Payments, Settlement, Featured Listing, Disputes sab Admin ke through manage hoga.

---

## 📊 TOTAL SCOPE OVERVIEW

| Component | Modules | Est. Steps | Est. Time |
|-----------|---------|------------|-----------|
| **Admin Panel** | 25+ modules | 18 steps | Controls all |
| **Backend API** | 35+ modules | 20 steps | Core engine |
| **Frontend (User)** | 20+ modules | 12 steps | Customer app |
| **Vendor Panel** | 20+ modules | 10 steps | Service provider |
| **TOTAL** | **~60+ modules** | **60 steps** | **7 Phases** |

---

# PHASE 1: FOUNDATION & CORE SETUP (Steps 1-8)

---

## STEP 1: Project Scaffolding & Tech Stack Setup

### Admin Panel Setup (Admin se control start)
```
admin/
├── src/
│   ├── components/        # Reusable UI components
│   ├── pages/             # All admin pages
│   ├── layouts/           # Admin layout with sidebar
│   ├── hooks/             # Custom React hooks
│   ├── services/          # API call functions
│   ├── store/             # State management (Redux/Zustand)
│   ├── utils/             # Helper functions
│   └── styles/            # Theme & styling
├── public/                # Static assets
├── package.json
└── vite.config.ts
```

### Backend Setup
```
backend/
├── src/
│   ├── controllers/       # Route handlers
│   ├── models/            # Database models
│   ├── routes/            # API routes
│   ├── middleware/        # Auth, validation, error handling
│   ├── services/          # Business logic
│   ├── utils/             # Helpers
│   ├── config/            # DB, env, payment config
│   ├── validators/        # Input validation
│   └── types/             # TypeScript types
├── tests/
├── package.json
└── tsconfig.json
```

### Frontend (User) Setup
```
frontend/
├── src/
│   ├── components/        # Reusable UI
│   ├── pages/             # All user-facing pages
│   ├── layouts/           # User layout
│   ├── hooks/             # Custom hooks
│   ├── services/          # API calls
│   ├── store/             # State management
│   └── styles/            # Theme
├── package.json
└── vite.config.ts
```

### Vendor Panel Setup
```
vendor/
├── src/
│   ├── components/        # Vendor-specific components
│   ├── pages/             # All vendor pages
│   ├── layouts/           # Vendor layout
│   ├── hooks/             # Custom hooks
│   ├── services/          # API calls
│   ├── store/             # State management
│   └── styles/            # Theme
├── package.json
└── vite.config.ts
```

**Tech Stack:**
- Frontend: React 18+ / Next.js 14+, TypeScript, Tailwind CSS, Ant Design
- Backend: Node.js + Express / NestJS, TypeScript
- Database: PostgreSQL (main), Redis (cache), MongoDB (logs/chat)
- Mobile: React Native / Flutter
- Auth: JWT + OTP
- Payment: Razorpay/PayU
- Cloud: AWS/GCP

---

## STEP 2: Database Schema Design (Core Tables)

### Database Tables (PostgreSQL):

```
1. users                    # All users (id, name, email, phone, role, status)
2. vendors                  # Vendor profiles (business_name, gst, documents, status)
3. vendor_branches          # Multi-branch support
4. vendor_staff             # Staff allocation
5. vendor_service_areas     # Service area radius/cities
6. categories               # Service categories (Banquet, Hotel, Salon, etc.)
7. sub_categories           # Room types, hall types, etc.
8. services                 # Individual services under vendors
9. service_amenities        # Amenities per service
10. service_pricing         # Dynamic pricing rules
11. service_media           # Photos, videos, 360 tours
12. service_availability    # Calendar-based blocking
13. bookings                # All bookings
14. booking_services        # Services within a booking
15. booking_milestones      # Milestone tracking
16. booking_agreements      # PDF/eSign agreements
17. booking_reviews         # Ratings & reviews
18. payments                # All transactions
19. escrow_wallet           # Escrow balances
20. escrow_transactions     # Escrow movement log
21. settlement_records      # Auto settlement history
22. commission_rules        # Admin commission % per category
23. featured_listings       # Paid promotions
24. lead_boosts             # Lead purchase records
25. referral_program        # Referral tracking
26. notifications           # Push/SMS/Email logs
27. site_visits             # Site visit requests
28. quotes                  # Quote & negotiation history
29. packages                # Pre-built & custom packages
30. cancellation_requests   # Refund/cancellation records
31. support_tickets         # Dispute resolution
32. audit_logs              # Admin action logs
```

---

## STEP 3: Authentication & Authorization System

### Admin Controls Auth (Admin se control):
```
- Admin creates/modifies user roles
- Role-based access: Super Admin, Sub-Admin, Vendor, User
- Admin can block/unblock any vendor or user
- Admin can reset passwords
- Admin can view all login activity
```

**Auth Features:**
- JWT-based authentication
- OTP via SMS/Email (Twilio)
- Google/Facebook login (User)
- 2FA for Admin
- Session management
- Login history & device tracking

**API Endpoints:**
```
POST   /api/auth/register          # User/Vendor registration
POST   /api/auth/login             # Login (email/mobile)
POST   /api/auth/verify-otp        # OTP verification
POST   /api/auth/forgot-password   # Password reset
POST   /api/auth/reset-password    # Reset with token
POST   /api/auth/refresh-token     # Token refresh
GET    /api/auth/profile           # Get user profile
PUT    /api/auth/profile           # Update profile
```

---

## STEP 4: Admin Panel Skeleton & Dashboard

### Admin Dashboard Features (Admin se control start):

```
┌────────────────────────────────────────────────────────────┐
│  ADMIN DASHBOARD                                          │
├────────────────────────────────────────────────────────────┤
│  📊 STATS CARDS:                                          │
│  ├── Total Users: 0                                       │
│  ├── Total Vendors: 0                                     │
│  ├── Total Bookings: 0                                    │
│  ├── Revenue: ₹0                                          │
│  ├── Escrow Balance: ₹0                                   │
│  ├── Pending Approvals: 0                                 │
│  └── Active Disputes: 0                                   │
│                                                            │
│  📋 QUICK ACTIONS:                                         │
│  ├── Approve Pending Vendors                              │
│  ├── View New Bookings                                     │
│  ├── Manage Disputes                                       │
│  └── View Reports                                          │
│                                                            │
│  📈 CHARTS:                                                │
│  ├── Revenue Graph (Last 30 days)                          │
│  ├── Booking Graph (Last 30 days)                          │
│  └── Top Performing Categories                             │
└────────────────────────────────────────────────────────────┘
```

**Admin Sidebar Menu (Full):**
```
1.  Dashboard
2.  Vendor Management (List, Approve, Suspend)
3.  User Management (List, Block, View)
4.  Category Management (CRUD)
5.  Service Management (View all services)
6.  Booking Management (All bookings, filters)
7.  Multi-Step Payment Tracker
8.  Milestone Workflow Monitor
9.  Quote & Negotiation Monitor
10. Site Visit Manager
11. Availability Blocking Monitor
12. Package Builder Admin
13. Commission Management
14. Escrow Wallet Management
15. Auto Settlement Engine
16. TDS & GST Reports
17. Refund & Cancellation Engine
18. Booking Agreement Templates
19. Dynamic Pricing Rules
20. Featured Listing Management
21. Lead Boost Management
22. Referral Program Management
23. Content Management (Banners, Offers)
24. Review & Rating Moderation
25. Reports & Analytics
26. Support Tickets / Disputes
27. Notifications Management
28. Staff Management (Sub-admins)
29. Platform Settings
30. Audit Logs
```

---

## STEP 5: Category & Service Management (Admin Controls)

### Admin CRUD for Categories:
```
Admin adds/edits/deletes categories:
- Banquet Halls
- Hotels/Rooms
- Salon/Makeup
- Tent House
- Photography/Videography
- Catering
- DJ/Music/Entertainment

Admin adds/edits sub-categories:
- Banquet: AC Hall, Open Lawn, Poolside, Terrace
- Hotels: Single, Double, Deluxe, Suite, Family, Executive
- Salon: Bridal Makeup, Party Makeup, Hair Styling, Mehendi
- Tent: Shamiana, AC Tent, German Tent, Canopy
- Photography: Wedding, Pre-Wedding, Candid, Traditional
- Catering: Veg, Non-Veg, Jain, Live Counters
- DJ: Premium Sound, LED Light, DJ+Light Combo
```

**API Endpoints:**
```
GET    /api/admin/categories            # List all categories
POST   /api/admin/categories            # Create category
PUT    /api/admin/categories/:id        # Update category
DELETE /api/admin/categories/:id        # Delete category (soft)
GET    /api/admin/sub-categories        # List sub-categories
POST   /api/admin/sub-categories        # Create sub-category
PUT    /api/admin/sub-categories/:id    # Update sub-category
DELETE /api/admin/sub-categories/:id    # Delete sub-category
```

---

## STEP 6: Commission & Fee Management (Admin Controls)

### Admin sets commission per category:
```
Commission Rules:
- Hotels/Rooms: 10-15%
- Banquet Halls: 10-20%
- Salon/Makeup: 15-20%
- Tent House: 10-15%
- Photography: 15-20%
- Catering: 10-15%
- DJ/Music: 12-18%
```

**API Endpoints:**
```
GET    /api/admin/commission-rules           # List commission rules
POST   /api/admin/commission-rules           # Create rule
PUT    /api/admin/commission-rules/:id       # Update commission %
GET    /api/admin/commission-reports         # Commission earned report
GET    /api/admin/commission-reports/:vendor # Vendor-wise commission
```

---

## STEP 7: Platform Settings & Configuration (Admin Controls)

### Admin Controls All Settings:
```
Platform Settings:
- Platform name, logo, favicon
- Contact info, support email/phone
- Currency, timezone, language
- Email/SMS configuration
- Payment gateway keys
- OTP template settings
- Escrow release rules (auto-release timing)
- Cancellation default policy
- Referral reward amounts
- Featured listing pricing (Bronze/Silver/Gold)
- Lead boost pricing
- Minimum payout amount
- Settlement frequency options
- GST percentage
- TDS percentage
- Service fee percentage
- Coupon/discount management
- Banner management (homepage)
- SEO settings
- Maintenance mode
```

**API Endpoints:**
```
GET    /api/admin/settings             # Get all settings
PUT    /api/admin/settings             # Update settings
PUT    /api/admin/settings/:key        # Update specific setting
POST   /api/admin/banners              # Add homepage banner
DELETE /api/admin/banners/:id          # Remove banner
POST   /api/admin/coupons              # Create discount coupon
GET    /api/admin/coupons              # List all coupons
PUT    /api/admin/coupons/:id          # Update coupon
DELETE /api/admin/coupons/:id          # Delete coupon
```

---

## STEP 8: Staff & Sub-Admin Management (Admin Controls)

### Admin Manages Team:
```
- Create Sub-Admin (limited permissions)
- Assign roles: Support, Finance, Content, Super
- View all admin activity logs
- Restrict access based on role
```

**API Endpoints:**
```
GET    /api/admin/staff                # List all staff
POST   /api/admin/staff                # Add staff
PUT    /api/admin/staff/:id            # Update staff role
DELETE /api/admin/staff/:id            # Remove staff
GET    /api/admin/audit-logs           # View all activity
GET    /api/admin/audit-logs/:admin    # Specific admin logs
```

---

# PHASE 2: VENDOR MANAGEMENT & ONBOARDING (Steps 9-14)

---

## STEP 9: Vendor Registration & Document Verification (Admin Approves)

### Vendor Registration Flow:
```
1. Vendor fills: Business name, type, address, phone, email
2. Uploads documents: GST certificate, ID proof, business license
3. Bank details: Account number, IFSC, account holder name
4. Service area: Select cities, set radius
5. Submits for admin approval
6. Admin reviews documents (VERIFY/REJECT)
7. If approved → Vendor gets login access
8. If rejected → Reason given, can re-upload
```

**API Endpoints:**
```
POST   /api/vendor/register               # Vendor registration
POST   /api/vendor/documents              # Upload documents
GET    /api/vendor/registration-status    # Check approval status

# Admin side:
GET    /api/admin/vendors/pending         # Pending approvals
GET    /api/admin/vendors                 # All vendors
GET    /api/admin/vendors/:id             # Vendor details
PUT    /api/admin/vendors/:id/approve     # Approve vendor
PUT    /api/admin/vendors/:id/reject      # Reject with reason
PUT    /api/admin/vendors/:id/suspend     # Suspend vendor
PUT    /api/admin/vendors/:id/activate    # Reactivate vendor
DELETE /api/admin/vendors/:id             # Delete vendor
```

---

## STEP 10: Vendor Dashboard & Profile Management

### Vendor Dashboard:
```
VENDOR DASHBOARD:
├── 📊 Stats: Total Bookings, Pending, Earnings, Rating
├── 📅 Today's Schedule
├── 🔔 Recent Notifications
├── 📈 Earnings Graph
└── ⚡ Quick Actions
```

### Vendor Profile Management:
```
- Business info (name, address, description, logo)
- Contact details (phone, email, website, social links)
- Bank details (update bank account for payouts)
- Password change
- Notification preferences
- Settlement preferences (daily/weekly/monthly)
- Service area settings (add/remove cities)
- Operating hours
- Business gallery (photos)
```

**API Endpoints:**
```
GET    /api/vendor/profile             # Get profile
PUT    /api/vendor/profile             # Update profile
PUT    /api/vendor/bank-details        # Update bank info
PUT    /api/vendor/service-area        # Update service area
GET    /api/vendor/dashboard-stats     # Dashboard data
GET    /api/vendor/earnings            # Earnings history
```

---

## STEP 11: Vendor Service Creation (Admin Views All)

### Vendor Adds Services (Admin Can View/Edit/Remove):

**For Banquet Hall:**
```
Service Type: Banquet Hall
Basic Info: Name, description, capacity, size, hall type
Photos: Main, gallery (up to 20), 360 tour, video
Amenities: AC, parking, bridal room, DJ, stage, etc.
Pricing: Per plate (veg/non-veg), hall rent, packages
Food Menu: Veg menu, non-veg menu, Jain menu
Decoration: Basic, Premium, Luxury themes
Availability: Calendar with date blocking
House Rules: Alcohol, music, outside food policies
```

**For Hotel/Room:**
```
Service Type: Hotel/Room
Room Types: Single, Double, Deluxe, Suite, Family
Per Room: Photos, bed config, amenities, pricing, occupancy
Dynamic Pricing: Base, weekend, holiday, peak, off-season
Cancellation Policy: Free cancellation window, refund %
House Rules: Smoking, pets, couple-friendly, ID proof
```

**For Salon/Makeup:**
```
Service Type: Salon/Makeup
Services: Bridal, party, regular makeup, hair, mehendi
Pricing: Per service
Portfolio: Before/after photos
Artist Experience: Years, certifications
Products Used: Brand names
Home Service: Available with charges
Time Slots: Morning, afternoon, evening
```

**For Tent House:**
```
Service Type: Tent House
Tent Types: Shamiana, AC tent, German tent, canopy
Furniture: Chairs, tables, sofas, stage
Equipment: Lighting, catering setup, sound
Pricing: Per item or package
Setup/Dismantle Charges
Service Area: Cities covered
```

**For Photography:**
```
Service Type: Photography
Packages: Basic, Standard, Premium, Luxury
Per Package: Photos count, video, album, drone
Equipment: Cameras, lenses, drones
Style: Candid, traditional, cinematic
Delivery Timeline: Days for final delivery
Sample Gallery
```

**For Catering:**
```
Service Type: Catering
Menu Categories: North Indian, South Indian, Chinese, Continental
Per Plate Pricing: Veg, Non-Veg, Jain
Live Counters: Dosa, Chaat, Pasta, etc.
Minimum Order Quantity
Staff Included: Waiters, chefs
Equipment Provided: Plates, cutlery, buffet setup
Tasting Session: Available or not
```

**For DJ/Music:**
```
Service Type: DJ/Music
Equipment: Sound system, speakers, lights, LED wall
Music Genres: Bollywood, Punjabi, EDM, classical
Pricing: Per hour, per event
Setup Time Required
Event Types: Wedding, party, corporate
```

**API Endpoints:**
```
POST   /api/vendor/services                  # Create service
GET    /api/vendor/services                   # List my services
GET    /api/vendor/services/:id               # Service details
PUT    /api/vendor/services/:id               # Update service
DELETE /api/vendor/services/:id               # Delete service
POST   /api/vendor/services/:id/media         # Upload photos
DELETE /api/vendor/services/:id/media/:mediaId # Delete photo
PUT    /api/vendor/services/:id/pricing       # Update pricing
PUT    /api/vendor/services/:id/availability   # Update calendar
POST   /api/vendor/services/:id/staff          # Assign staff
```

---

## STEP 12: Vendor Branch & Staff Management

### Multi-Branch (Admin Controls):
```
- Vendor adds branches (Name, address, manager, phone)
- Each branch has its own halls/services
- Branch-wise earnings tracking
- Admin can approve/reject new branches
```

### Staff Management (Admin Can View):
```
- Add staff: Name, role, phone, photo, experience
- Roles: Manager, Photographer, Chef, Decorator, DJ, etc.
- Assign staff to specific bookings
- Staff calendar (who is free/busy on which date)
- Conflict detection (double-booking alert)
- Staff performance tracking
```

**API Endpoints:**
```
POST   /api/vendor/branches                # Add branch
GET    /api/vendor/branches                # List branches
PUT    /api/vendor/branches/:id            # Update branch
POST   /api/vendor/staff                   # Add staff
GET    /api/vendor/staff                   # List staff
PUT    /api/vendor/staff/:id               # Update staff
DELETE /api/vendor/staff/:id               # Remove staff
POST   /api/vendor/staff/assign            # Assign to booking
GET    /api/vendor/staff/calendar          # Staff calendar
```

---

## STEP 13: Vendor Availability Calendar & Blocking

### Calendar Management:
```
- Set availability per service
- Block dates manually
- Auto-block on booking confirmation
- Buffer time before/after events
- Recurring blocks (every Sunday off)
- Seasonal blocking
```

**API Endpoints:**
```
GET    /api/vendor/services/:id/calendar    # Get availability
POST   /api/vendor/services/:id/block       # Block dates
POST   /api/vendor/services/:id/unblock     # Unblock dates
GET    /api/vendor/services/:id/upcoming    # Upcoming bookings
```

---

## STEP 14: Vendor Analytics & Reports

### Vendor Can See (Admin Can View All):
```
- Earning reports (daily, weekly, monthly)
- Booking reports (total, completed, cancelled)
- Occupancy rate
- Revenue by service type
- Top performing services
- Customer reviews summary
- Payout history
- Commission deducted
- TDS deducted
```

**API Endpoints:**
```
GET    /api/vendor/reports/earnings        # Earnings report
GET    /api/vendor/reports/bookings        # Booking report
GET    /api/vendor/reports/occupancy       # Occupancy rate
GET    /api/vendor/reports/reviews         # Review summary
GET    /api/admin/reports/vendors          # Admin: all vendors report
GET    /api/admin/reports/vendors/:id      # Admin: specific vendor
```

---

# PHASE 3: USER APP & CORE BOOKING (Steps 15-22)

---

## STEP 15: User App Landing & Search Interface

### User App Homepage:
```
- Category grid (Banquet, Hotel, Salon, Tent, Photo, Catering, DJ)
- Search bar with autocomplete
- Location selector (city/area)
- Featured listings carousel (top vendors)
- Special offers & banners
- Trending categories
- Popular vendors
```

### Search Screen:
```
- Location input
- Date/Time picker
- Guest count (for halls)
- Category filter
- Budget range slider
- Sorting: Price, Rating, Distance, Popular
- Map view toggle
- Filter by amenities
```

**API Endpoints:**
```
GET    /api/public/categories              # All categories
GET    /api/public/search                  # Search vendors
GET    /api/public/search/filters          # Filter options
GET    /api/public/featured-listings       # Featured vendors
GET    /api/public/trending                # Trending services
POST   /api/public/nearby                  # Nearby vendors (GPS)
```

---

## STEP 16: Vendor Listing & Detail Page

### Vendor Listing Cards:
```
- Photo, Name, Rating, Reviews count
- Price range (per plate / per night)
- Location & distance
- Amenities icons (mini)
- Featured/Verified badge
- "Quick Book" or "Request Quote" button
- Compare checkbox
```

### Vendor Detail Page:
```
- Full photo gallery (swipeable)
- 360° virtual tour (if available)
- Video walkthrough
- Description & highlights
- Pricing breakdown (base + dynamic)
- Food menu (for banquet)
- Decoration options
- Room types (for hotels)
- Amenities checklist
- Availability calendar
- Reviews & ratings (with photos)
- Location map
- Contact vendor buttons
- Site visit request button
- Compare button
- Share button
```

**API Endpoints:**
```
GET    /api/public/vendors/:id             # Vendor details
GET    /api/public/vendors/:id/services    # Services offered
GET    /api/public/vendors/:id/reviews     # All reviews
GET    /api/public/vendors/:id/calendar    # Availability
GET    /api/public/vendors/:id/pricing     # Pricing info
```

---

## STEP 17: Compare System

```
- User selects 2-3 vendors to compare
- Side-by-side comparison table:
  - Price, Capacity, Rating, Distance
  - Amenities checklist (tick/cross)
  - Food options, Decoration, Parking
  - Features highlight (best in green)
- Best value suggestion
- Download comparison as PDF
- Share comparison
```

**API Endpoints:**
```
POST   /api/public/compare                 # Compare vendors
GET    /api/public/compare/:sessionId      # Get comparison
```

---

## STEP 18: Quote Request & Negotiation System

### Quote Flow:
```
1. User sends inquiry with requirements (date, guests, budget)
2. Vendor receives notification
3. Vendor creates quote with breakdown
4. User reviews quote
5. User can counter-offer (max 3 rounds)
6. Vendor can counter or accept
7. Both agree on final price
8. Quote locked → Proceed to booking
```

### Quote Builder (Vendor):
```
- Service selection (hall, food, decoration, etc.)
- Quantity/guest count
- Per-unit pricing
- Discount (optional)
- Total calculation
- Valid until (48 hours default)
- Terms & conditions
```

**API Endpoints:**
```
POST   /api/user/quote-requests            # User sends inquiry
GET    /api/user/quote-requests            # My quote requests
GET    /api/user/quote-requests/:id        # Quote details

GET    /api/vendor/quote-requests          # Incoming inquiries
POST   /api/vendor/quote-requests/:id      # Send quote
POST   /api/vendor/quote-requests/:id/counter # Counter offer
PUT    /api/vendor/quote-requests/:id/accept # Accept

POST   /api/user/quote-requests/:id/counter # User counter
POST   /api/user/quote-requests/:id/accept  # User accepts

# Admin can view all:
GET    /api/admin/quotes                   # All quotes
GET    /api/admin/quotes/:id               # Quote details
```

---

## STEP 19: Site Visit Management

### Site Visit Flow:
```
1. User requests site visit with 3 preferred time slots
2. Vendor confirms one slot
3. Auto-reminders sent (24h and 2h before)
4. Vendor marks visit as completed/no-show
5. User gives feedback (rating + comment)
6. If interested → Proceed to booking
7. If not interested → Suggest alternatives
```

**API Endpoints:**
```
POST   /api/user/site-visits               # Request visit
GET    /api/user/site-visits               # My visits
PUT    /api/user/site-visits/:id/feedback  # Submit feedback

GET    /api/vendor/site-visits             # Incoming requests
PUT    /api/vendor/site-visits/:id/confirm # Confirm slot
PUT    /api/vendor/site-visits/:id/complete # Mark completed
PUT    /api/vendor/site-visits/:id/no-show # Mark no-show

GET    /api/admin/site-visits              # Admin: all visits
GET    /api/admin/site-visits/stats        # Visit statistics
```

---

## STEP 20: Booking Engine (Core)

### Booking Types:
```
1. Instant Booking (Hotels, Salon) → Auto-confirm
2. Request Booking (Banquet, Tent) → Vendor accepts first
3. Quote Booking (Large events) → After negotiation
4. Package Booking (Multiple services combined)
```

### Booking Flow:
```
1. User selects service, date, guests
2. Customizations (add-ons, extra services)
3. Price calculation (base + dynamic + extras)
4. Review booking summary
5. Agreement preview
6. Proceed to payment
```

**API Endpoints:**
```
POST   /api/user/bookings                  # Create booking
GET    /api/user/bookings                   # My bookings
GET    /api/user/bookings/:id               # Booking details
PUT    /api/user/bookings/:id/cancel        # Cancel booking

GET    /api/vendor/bookings                 # Incoming bookings
PUT    /api/vendor/bookings/:id/accept      # Accept booking
PUT    /api/vendor/bookings/:id/reject      # Reject booking
PUT    /api/vendor/bookings/:id/complete    # Mark completed

GET    /api/admin/bookings                  # All bookings
GET    /api/admin/bookings/:id              # Booking details
GET    /api/admin/bookings/stats            # Booking statistics
```

---

## STEP 21: Payment Gateway Integration

### Payment Modes:
```
- UPI (GPay, PhonePe, PayTM)
- Credit/Debit Cards
- Net Banking
- Wallets
- Pay at Venue (limited)
```

### Payment Flow:
```
1. User selects payment mode
2. Payment initiated via Razorpay/PayU
3. Payment goes to platform escrow wallet
4. Success → Booking confirmed
5. Receipt generated
6. SMS/Email confirmation
```

**API Endpoints:**
```
POST   /api/payments/create-order          # Create payment order
POST   /api/payments/verify                # Verify payment (webhook)
GET    /api/payments/:id                   # Payment status
GET    /api/payments/history               # Payment history
```

---

## STEP 22: Basic Escrow Wallet

### Escrow Flow (Phase 1 - Simple):
```
1. User pays → Amount held in escrow
2. Vendor starts service
3. User confirms delivery
4. Escrow releases to vendor (auto after 48h if no dispute)
5. Platform commission deducted
6. Balance transferred to vendor
```

**API Endpoints:**
```
GET    /api/user/wallet                   # User wallet view
GET    /api/user/wallet/transactions      # Transaction history

GET    /api/vendor/wallet                 # Vendor balance
GET    /api/vendor/wallet/transactions    # Withdrawal history
POST   /api/vendor/wallet/withdraw        # Request withdrawal

GET    /api/admin/escrow                  # Admin: all escrow
GET    /api/admin/escrow/transactions     # All transactions
PUT    /api/admin/escrow/:id/release      # Manual release
PUT    /api/admin/escrow/:id/hold         # Manual hold
```

---

# PHASE 4: ADVANCED BOOKING FEATURES (Steps 23-31)

---

## STEP 23: Multi-Step Payment System (Milestones)

### Milestone Payment Flow:
```
4-Stage Payment (Example: ₹2,00,000 booking):
├── Step 1: Booking Advance (10%) = ₹20,000
│   → Booking confirmed, date locked
├── Step 2: Preparation (30%) = ₹60,000
│   → Vendor starts prep, menu/deco finalization
├── Step 3: Pre-Event (40%) = ₹80,000
│   → Ready for event, final preparations
└── Step 4: Post-Event (20%) = ₹40,000
    → Event completed, final payment
```

### Customizable Payment Schedule:
```
- Admin sets default (10-30-40-20)
- Vendor can customize within limits
- Minimum advance: 10% (system enforced)
- Late payment penalty: 0.5% per day
- Auto-reminders before each milestone
```

**API Endpoints:**
```
POST   /api/user/bookings/:id/milestones         # Pay milestone
GET    /api/user/bookings/:id/milestones          # Milestone status
GET    /api/vendor/bookings/:id/milestones        # Vendor view
GET    /api/admin/milestones                      # All milestones
PUT    /api/admin/milestones/:id/adjust           # Adjust milestone
```

---

## STEP 24: Milestone Workflow Tracker

### For Each Service Type (Different Milestones):

**Banquet Hall:**
```
1. Inquiry Received
2. Site Visit Done
3. Quote Finalized
4. Booking Advance Paid (10%)
5. Menu Finalization
6. Decoration Finalization
7. Pre-Event Payment (40%)
8. Event Day
9. Final Payment (20%)
10. Review & Rating
```

**Photography:**
```
1. Package Selected
2. Booking Advance (30%)
3. Pre-Wedding Shoot
4. Event Coverage
5. Raw Footage Delivery
6. Editing Phase (30%)
7. Album/Video Delivery
8. Final Payment (40%)
```

**Tent House:**
```
1. Site Visit
2. Quote Finalized
3. Booking Advance (30%)
4. Material Preparation
5. Setup Day (40%)
6. Event Day
7. Dismantle (30%)
```

**API Endpoints:**
```
GET    /api/user/milestone-tracker/:bookingId  # User view
GET    /api/vendor/milestone-tracker/:bookingId # Vendor view
PUT    /api/vendor/milestone-tracker/complete   # Mark step done
GET    /api/admin/milestone-tracker             # Admin monitor
```

---

## STEP 25: Package Customization Builder

### User Combines Multiple Services:
```
Package Builder:
├── Select Base: Banquet Hall (₹30,000)
├── Add Food: Veg+Non-Veg (₹1,20,000)
├── Add Decoration: Premium (₹35,000)
├── Add Photography: Standard (₹30,000)
├── Add DJ: Premium Sound (₹15,000)
├── Package Discount: -5%
└── TOTAL: ₹2,30,000 (Save ₹11,500)
```

### Discount Rules:
```
- 2 services: 3% off
- 3 services: 5% off
- 4+ services: 8% off
- All from same vendor: Extra 2%
- Pre-built packages: "Wedding Basic", "Wedding Premium"
```

**API Endpoints:**
```
POST   /api/user/package-builder               # Start package
POST   /api/user/package-builder/:id/add       # Add service
DELETE /api/user/package-builder/:id/remove     # Remove service
GET    /api/user/package-builder/:id/summary    # Get summary
POST   /api/user/package-builder/:id/save       # Save package
POST   /api/user/package-builder/:id/book       # Book package
GET    /api/user/saved-packages                 # My saved packages

POST   /api/vendor/pre-built-packages           # Create pre-built
GET    /api/vendor/pre-built-packages           # List packages
PUT    /api/vendor/pre-built-packages/:id       # Update package

GET    /api/admin/packages                      # All packages
```

---

## STEP 26: Dynamic Pricing Engine

### Pricing Rules:
```
1. Seasonal: Wedding season (1.5x), Summer (0.8x), Festival (1.3x)
2. Day of Week: Saturday (1.2x), Sunday (1.1x), Monday (0.8x)
3. Advance Booking: 6+ months (15% off), 3-6 months (10% off)
4. Last Minute: <7 days (+20%), <3 days (+30%), <1 day (+50%)
5. Demand Based: <30% booked (0.9x), >90% booked (1.5x)
```

### Example Calculation:
```
Base: ₹1,00,000
× Wedding Season: 1.5x = ₹1,50,000
× Saturday: 1.2x = ₹1,80,000
× High Demand: 1.2x = ₹2,16,000
− Advance Booking: -10% = ₹1,94,400
```

**API Endpoints:**
```
PUT    /api/vendor/dynamic-pricing              # Save pricing rules
GET    /api/vendor/dynamic-pricing              # Get rules
GET    /api/public/pricing/calculate            # Calculate price
POST   /api/vendor/dynamic-pricing/seasons      # Add season
DELETE /api/vendor/dynamic-pricing/seasons/:id  # Remove season

GET    /api/admin/dynamic-pricing               # Admin view
PUT    /api/admin/dynamic-pricing/rules         # Admin override
```

---

## STEP 27: Availability Blocking Engine

### Cross-Service Blocking:
```
When User Books Hall A + Decoration + Catering + DJ:
├── Hall A → BLOCKED for that date
├── Decoration Team → BLOCKED for that date
├── Catering → BLOCKED for that date
└── DJ → BLOCKED for that date

When another user searches:
├── Hall A → Not shown
├── Alternative: Hall B → Shown
└── Decoration Team → Not shown
```

### Blocking Rules:
```
- Full day block / Half day block
- Buffer time: 2 hours before/after
- Auto-release on cancellation
- Waitlist if fully booked
- Override by admin only
```

**API Endpoints:**
```
GET    /api/public/availability                # Check availability
POST   /api/public/availability/check          # Batch check

PUT    /api/vendor/blocking/service/:id        # Manual block
DELETE /api/vendor/blocking/service/:id        # Unblock

GET    /api/admin/blocking                     # All blocks
DELETE /api/admin/blocking/:id                 # Admin unblock
POST   /api/admin/blocking/override            # Force override
```

---

## STEP 28: Booking Agreement System (eSign)

### Agreement Flow:
```
1. Booking confirmed + first payment done
2. System auto-generates agreement PDF
3. User reviews terms → eSign (OTP or digital signature)
4. Vendor reviews → eSign
5. Agreement executed (legally binding)
6. PDF stored in system
7. Both parties get copy via email
```

### Agreement Template Contains:
```
- Vendor & User details
- Event details (date, time, venue)
- Services & pricing breakdown
- Payment schedule
- Cancellation & refund policy
- Terms & conditions
- Digital signatures
```

**API Endpoints:**
```
GET    /api/user/agreements/:bookingId         # View agreement
POST   /api/user/agreements/:bookingId/sign    # User signs
GET    /api/vendor/agreements/:bookingId       # Vendor view
POST   /api/vendor/agreements/:bookingId/sign  # Vendor signs
GET    /api/agreements/:id/download            # Download PDF

GET    /api/admin/agreements                   # All agreements
GET    /api/admin/agreement-templates           # Templates
POST   /api/admin/agreement-templates           # Create template
PUT    /api/admin/agreement-templates/:id       # Update template
```

---

## STEP 29: Refund & Cancellation Engine

### Cancellation Scenarios:
```
1. User Cancels (timeline-based refund)
   ├── 30+ days: 100% refund
   ├── 15-30 days: 75% refund
   ├── 7-15 days: 50% refund
   ├── 3-7 days: 25% refund
   └── <3 days: 0% refund

2. Vendor Cancels
   ├── 100% refund to user
   ├── ₹10,000 penalty to user
   └── Vendor rating penalty

3. Force Majeure
   ├── 100% refund OR date change
   └── No penalty to anyone

4. Partial Cancellation (remove one service)

5. No-Show (user doesn't attend)
   └── No refund, vendor keeps payment

6. Vendor No-Show
   ├── 100% refund + ₹25,000 penalty
   └── Vendor suspended
```

**API Endpoints:**
```
POST   /api/user/cancellation-requests         # Request cancel
GET    /api/user/cancellation-requests         # My requests
GET    /api/vendor/cancellation-requests       # Incoming
PUT    /api/vendor/cancellation-requests/:id/accept

GET    /api/admin/cancellation-requests        # All requests
GET    /api/admin/cancellation-requests/:id    # Details
PUT    /api/admin/cancellation-requests/:id/approve
PUT    /api/admin/cancellation-requests/:id/reject
PUT    /api/admin/cancellation-requests/:id/force-majeure
```

---

## STEP 30: Multiple Branch & Hall Management

### Vendor Can Manage:
```
- Multiple branches under one account
- Each branch with separate address, manager
- Each branch has multiple halls
- Per-hall pricing, amenities, availability
- Branch-wise earnings reports
- Cross-branch booking (user can book any branch)
```

**API Endpoints:**
```
POST   /api/vendor/branches                   # Add branch
GET    /api/vendor/branches                   # List branches
PUT    /api/vendor/branches/:id               # Update
DELETE /api/vendor/branches/:id               # Remove
POST   /api/vendor/branches/:id/halls         # Add hall
GET    /api/vendor/branches/:id/halls         # List halls
PUT    /api/vendor/branches/:id/halls/:hallId # Update hall
DELETE /api/vendor/branches/:id/halls/:hallId # Remove hall
```

---

## STEP 31: Staff Allocation System

### Staff Management:
```
- Add staff: Name, role, phone, photo, experience
- Assign staff to specific events
- Conflict detection (auto-alert if double-booked)
- Staff calendar view
- Staff performance tracking
- User can see assigned staff details
```

**API Endpoints:**
```
POST   /api/vendor/staff                      # Add staff
GET    /api/vendor/staff                      # List all
PUT    /api/vendor/staff/:id                  # Update
DELETE /api/vendor/staff/:id                  # Remove
POST   /api/vendor/staff/assign               # Assign to booking
PUT    /api/vendor/staff/assign/:id           # Reassign
GET    /api/vendor/staff/availability         # Check availability
GET    /api/vendor/staff/calendar             # Staff schedule
GET    /api/public/vendors/:id/staff          # User sees staff
```

---

# PHASE 5: MISSING CRITICAL MODULES (Steps 32-41)

---

## STEP 32: Event Requirement Form (NEW - Most Important Missing Module)

### Concept:
User directly search na kare. Pehle ek **requirement form** bhare, phir system auto-suggest kare best vendors, packages aur quotes.

### Event Requirement Flow:
```
USER LANDS ON HOMEPAGE
├── Sees a big CTA: "Apna Event Plan Karein" 
│   OR "Event Planner" button
└── Clicks → Opens Event Requirement Form

EVENT REQUIREMENT FORM:
┌────────────────────────────────────────────────────────────┐
│  APNA EVENT PLAN KAREIN                                   │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Step 1: EVENT TYPE                                        │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ○ Wedding          ○ Birthday                     │   │
│  │  ○ Engagement       ○ Anniversary                  │   │
│  │  ○ Corporate Event  ○ Reception                    │   │
│  │  ○ Party            ○ Other                        │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  Step 2: GUESTS & DATE                                     │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Expected Guests: [200   ]                         │   │
│  │  Event Date: [15 Dec 2026     ]                     │   │
│  │  Event Time: [Evening ▼]                           │   │
│  │  Duration: [4-5 hours ▼]                          │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  Step 3: BUDGET                                            │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Total Budget: ₹[5,00,000]                         │   │
│  │  Per Plate Budget: ₹[600-800]                      │   │
│  │                                                     │   │
│  │  💰 Suggested Breakup:                             │   │
│  │  Hall: 25% = ₹1,25,000                              │   │
│  │  Food: 30% = ₹1,50,000                             │   │
│  │  Decoration: 15% = ₹75,000                        │   │
│  │  Photography: 10% = ₹50,000                       │   │
│  │  Others: 20% = ₹1,00,000                          │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  Step 4: FOOD PREFERENCE                                   │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ○ Veg Only          ○ Non-Veg Only                │   │
│  │  ● Veg + Non-Veg     ○ Jain                       │   │
│  │  Live Counters: [2 - Dosa, Chaat ▼]               │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  Step 5: LOCATION                                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │  City: [Patna ▼]                                   │   │
│  │  Area: [Boring Road, Patna    ]                     │   │
│  │  Locality: [📍 Use Current Location]               │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  Step 6: SERVICES NEEDED                                   │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ☑ Banquet Hall / Venue                            │   │
│  │  ☑ Catering / Food                                │   │
│  │  ☑ Decoration                                      │   │
│  │  ☑ Photography / Videography                       │   │
│  │  ☑ Makeup Artist / Salon                          │   │
│  │  ☑ Tent House                                      │   │
│  │  ☑ DJ / Music / Entertainment                     │   │
│  │  ☑ Invitation Cards                                │   │
│  │  ☑ Transportation                                  │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  [🚀 SUGGEST BEST OPTIONS]                                 │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### System Auto-Suggests (After Form Submit):
```
┌────────────────────────────────────────────────────────────┐
│  🤖 SYSTEM RECOMMENDATION                                 │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Aapki Requirements: Wedding, 200 Guests, ₹5 Lakh,        │
│  Patna, 15 Dec 2026                                        │
│                                                            │
│  🥇 BEST MATCH PACKAGE: ₹4,80,000                         │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ✅ Banquet Hall: ABC Palace (⭐4.5) - ₹1,20,000   │   │
│  │  ✅ Catering: Veg+Non-Veg @ ₹600/plate - ₹1,20,000│   │
│  │  ✅ Decoration: Premium Theme - ₹35,000            │   │
│  │  ✅ Photography: Standard - ₹30,000                │   │
│  │  ✅ DJ Premium: - ₹15,000                         │   │
│  │  ✅ Makeup: Bridal + Groom - ₹25,000              │   │
│  │  🎉 Package Discount: -₹10,000                     │   │
│  └────────────────────────────────────────────────────┘   │
│  [🛒 Book This Package]  [📋 View All Options]            │
│                                                            │
│  🥈 BUDGET OPTION: ₹3,50,000                              │
│  🥉 PREMIUM OPTION: ₹6,50,000                             │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### Benefits:
```
- User ka kaam aasan: Ek form bhara, sab mil gaya
- Higher conversion: 60%+ users book after seeing recommendation
- Cross-selling: User sochta bhi nahi tha Photography lena, system suggest karega
- Budget optimization: AI suggest karega best allocation
- Time saving: Vendor search, filter, compare sab automatic
```

**API Endpoints:**
```
POST   /api/public/event-requirements        # Submit requirement form
GET    /api/public/event-requirements/:id    # Get stored requirement
GET    /api/public/event-requirements/:id/suggestions # System suggestions
POST   /api/public/event-requirements/:id/book # Book recommended package

GET    /api/admin/event-requirements         # Admin: all submissions
GET    /api/admin/event-requirements/stats   # Conversion stats
```

---

## STEP 33: Search Ranking Engine (NEW)

### Concept:
System ke paas search hai, filter hai, AI search bhi hai. Lekin **ranking formula** nahi hai jo decide kare ki kaun sa vendor pehle dikhe.

### Ranking Formula:
```
RANKING SCORE = (Rating × 0.25) + (Bookings × 0.20) + 
                (Response Time × 0.15) + (Subscription × 0.20) + 
                (Profile Completeness × 0.10) + (Trust Score × 0.10)

RANGE: 0-100
```

### Ranking Factors Breakdown:

```
1. RATING SCORE (25% weight)
   ├── 4.5+ stars: 100 points
   ├── 4.0-4.4 stars: 80 points
   ├── 3.5-3.9 stars: 60 points
   ├── 3.0-3.4 stars: 40 points
   └── <3.0 stars: 20 points

2. BOOKINGS COUNT (20% weight)
   ├── 1000+ bookings: 100 points
   ├── 500-999 bookings: 80 points
   ├── 100-499 bookings: 60 points
   ├── 50-99 bookings: 40 points
   └── <50 bookings: 20 points

3. RESPONSE TIME (15% weight)
   ├── <1 hour: 100 points
   ├── 1-4 hours: 80 points
   ├── 4-12 hours: 60 points
   ├── 12-24 hours: 40 points
   └── >24 hours: 20 points

4. SUBSCRIPTION PLAN (20% weight)
   ├── Gold Featured: 100 points
   ├── Silver Featured: 80 points
   ├── Bronze Featured: 60 points
   ├── Pro (paid): 40 points
   └── Free: 20 points

5. PROFILE COMPLETENESS (10% weight)
   ├── 100% complete: 100 points
   ├── 80-99%: 80 points
   ├── 60-79%: 60 points
   ├── 40-59%: 40 points
   └── <40%: 20 points

6. TRUST SCORE (10% weight)
   ├── 90-100: 100 points
   ├── 70-89: 80 points
   ├── 50-69: 60 points
   ├── 30-49: 40 points
   └── <30: 20 points
```

### Example Calculation:
```
ABC Banquet Hall:
├── Rating: 4.5 → Score: 100 × 0.25 = 25.0
├── Bookings: 750 → Score: 80 × 0.20 = 16.0
├── Response Time: 2hr → Score: 80 × 0.15 = 12.0
├── Subscription: Gold → Score: 100 × 0.20 = 20.0
├── Profile: 100% → Score: 100 × 0.10 = 10.0
├── Trust Score: 85 → Score: 80 × 0.10 = 8.0
└── FINAL RANKING SCORE: 91.0/100 🥇

XYZ Banquet Hall:
├── Rating: 4.2 → Score: 80 × 0.25 = 20.0
├── Bookings: 200 → Score: 60 × 0.20 = 12.0
├── Response Time: 6hr → Score: 60 × 0.15 = 9.0
├── Subscription: Free → Score: 20 × 0.20 = 4.0
├── Profile: 70% → Score: 60 × 0.10 = 6.0
├── Trust Score: 60 → Score: 60 × 0.10 = 6.0
└── FINAL RANKING SCORE: 57.0/100
```

### Admin Controls Ranking:
```
Admin can adjust weight percentages:
├── Rating Weight: [25% ▼]
├── Bookings Weight: [20% ▼]
├── Response Time Weight: [15% ▼]
├── Subscription Weight: [20% ▼]
├── Profile Weight: [10% ▼]
└── Trust Score Weight: [10% ▼]

Admin can manually boost/penalize vendors:
├── Boost: +10 ranking points (for good performance)
├── Penalty: -20 ranking points (for violations)
└── Featured override: Pin to top regardless of score
```

**API Endpoints:**
```
GET    /api/public/search/ranked            # Ranked search results
POST   /api/public/search/ranked            # Search with custom filters

GET    /api/admin/ranking/weights           # Get current weights
PUT    /api/admin/ranking/weights           # Update ranking weights
PUT    /api/admin/ranking/boost/:vendorId   # Boost vendor
PUT    /api/admin/ranking/penalty/:vendorId # Penalty vendor
GET    /api/admin/ranking/scores            # All vendor scores
GET    /api/admin/ranking/scores/:vendorId  # Specific vendor score
```

---

## STEP 34: Vendor Trust Score System (NEW)

### Concept:
Vendor ka **0-100 trust score** hota hai. Ye score user ko dikhta hai. High trust score vendor ko ranking mein bhi fayda milta hai.

### Trust Score Calculation:
```
TRUST SCORE = (Verification × 0.30) + (Performance × 0.25) + 
              (Reviews × 0.20) + (Reliability × 0.15) + (Longevity × 0.10)

RANGE: 0-100
```

### Detailed Breakdown:

```
1. VERIFICATION SCORE (30% weight = max 30 points)
   ├── GST Verified: +10 points
   ├── PAN Card Verified: +5 points
   ├── Bank Account Verified: +5 points
   ├── Business License: +5 points
   ├── ID Proof (Aadhar/DL): +3 points
   ├── Address Verified: +2 points
   └── MAX: 30 points

2. PERFORMANCE SCORE (25% weight = max 25 points)
   ├── Completed Bookings (>500: 10pt, >100: 7pt, >50: 5pt, >10: 3pt)
   ├── Cancellation Rate (<5%: 10pt, <10%: 7pt, <20%: 5pt, >20%: 0pt)
   ├── No-Show Rate (0%: 5pt, <5%: 3pt, >5%: 0pt)
   └── MAX: 25 points

3. REVIEW SCORE (20% weight = max 20 points)
   ├── Average Rating (4.5+: 10pt, 4.0+: 7pt, 3.5+: 5pt, <3.5: 2pt)
   ├── Total Reviews (>100: 5pt, >50: 3pt, >10: 2pt, <10: 1pt)
   ├── Review Response Rate (>90%: 5pt, >70%: 3pt, >50%: 2pt)
   └── MAX: 20 points

4. RELIABILITY SCORE (15% weight = max 15 points)
   ├── Response Time to Quotes (<2hr: 5pt, <6hr: 3pt, <24hr: 1pt)
   ├── SLA Compliance (100%: 5pt, >90%: 3pt, >80%: 2pt)
   ├── Dispute History (0 disputes: 5pt, 1-2: 3pt, 3+: 0pt)
   └── MAX: 15 points

5. LONGEVITY SCORE (10% weight = max 10 points)
   ├── On Platform (>2 years: 5pt, >1 year: 3pt, >6 months: 2pt)
   ├── Total Revenue (>₹50L: 3pt, >₹10L: 2pt, >₹1L: 1pt)
   ├── Profile Age (>3 years business: 2pt, >1 year: 1pt)
   └── MAX: 10 points
```

### Trust Score Badge System:
```
TRUST SCORE 90-100: 🏆 PLATINUM TRUSTED
├── ✅ All documents verified
├── ✅ 500+ bookings completed
├── ✅ 4.5+ rating
├── ✅ 0% cancellation rate
└── Displayed as: 🏆 PLATINUM | Score: 95

TRUST SCORE 70-89: 🥇 GOLD TRUSTED
├── ✅ Most documents verified
├── ✅ 100+ bookings
├── ✅ 4.0+ rating
└── Displayed as: 🥇 GOLD | Score: 82

TRUST SCORE 50-69: 🥈 SILVER TRUSTED
├── ⏳ Some documents pending
├── ✅ 50+ bookings
├── ✅ 3.5+ rating
└── Displayed as: 🥈 SILVER | Score: 61

TRUST SCORE 30-49: 🥉 BRONZE
├── ⏳ Basic verification done
├── ✅ 10+ bookings
└── Displayed as: 🥉 BRONZE | Score: 42

TRUST SCORE <30: ⚠️ NEW / UNVERIFIED
├── ❌ Documents not verified
├── ⚠️ Few bookings
└── Displayed as: ⚠️ NEW VENDOR | Score: 18
```

### User Sees Trust Score:
```
VENDOR LISTING CARD:
┌────────────────────────────────────────────────────┐
│  ABC Banquet Hall ⭐ 4.5 (234 reviews)              │
│  🏆 PLATINUM TRUSTED - Score: 95/100               │
│  ✅ GST ✅ PAN ✅ Bank ✅ 500+ bookings             │
│  📍 Patna | ₹1,80,000                              │
│  [View Details]                                     │
└────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────┐
│  XYZ Banquet Hall ⭐ 3.8 (45 reviews)               │
│  🥈 SILVER TRUSTED - Score: 58/100                 │
│  ✅ PAN ✅ Bank | ⚠️ GST pending                     │
│  📍 Patna | ₹1,50,000                              │
│  [View Details]                                     │
└────────────────────────────────────────────────────┘
```

**API Endpoints:**
```
GET    /api/public/vendors/:id/trust-score    # User sees trust score
GET    /api/vendor/trust-score                # Vendor sees own score
GET    /api/vendor/trust-score/improvements   # Suggestions to improve

GET    /api/admin/trust-scores                # Admin: all scores
GET    /api/admin/trust-scores/:vendorId      # Admin: vendor score
PUT    /api/admin/trust-scores/:vendorId/override # Admin override
```

---

## STEP 35: Multi-Vendor Package Builder (NEW)

### Current Problem:
Package builder hai but ek booking mein multiple vendors combine nahi ho sakte. Example: Hall Vendor A + Photographer Vendor B + Catering Vendor C ek sath book nahi ho sakta.

### New Multi-Vendor Package Flow:
```
USER CREATES PACKAGE:
┌────────────────────────────────────────────────────────────┐
│  MULTI-VENDOR PACKAGE BUILDER                             │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Step 1: Select Base Service                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  🏛️ Banquet Hall: ABC Banquet (Vendor A)           │   │
│  │  Date: 15 Dec 2026 | Guests: 200                   │   │
│  │  Price: ₹1,20,000                                   │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Step 2: Add More Services (From Different Vendors)       │
│  ┌────────────────────────────────────────────────────┐   │
│  │  📸 Photography: Lens Studio (Vendor B)            │   │
│  │  Package: Standard (2 photographers + video)       │   │
│  │  Price: ₹30,000                                    │   │
│  │  [+ Change Vendor]                                  │   │
│  └────────────────────────────────────────────────────┘   │
│  ┌────────────────────────────────────────────────────┐   │
│  │  🍽️ Catering: Tasty Bites (Vendor C)               │   │
│  │  Menu: Veg+Non-Veg @ ₹600/plate                   │   │
│  │  Price: ₹1,20,000                                  │   │
│  │  [+ Change Vendor]                                  │   │
│  └────────────────────────────────────────────────────┘   │
│  ┌────────────────────────────────────────────────────┐   │
│  │  🎨 Decoration: Decor House (Vendor D)             │   │
│  │  Theme: Premium                                   │   │
│  │  Price: ₹35,000                                    │   │
│  │  [+ Change Vendor]                                  │   │
│  └────────────────────────────────────────────────────┘   │
│  ┌────────────────────────────────────────────────────┐   │
│  │  🎵 DJ: Sound Masters (Vendor E)                   │   │
│  │  Package: Premium Sound + Lights                  │   │
│  │  Price: ₹15,000                                    │   │
│  │  [+ Change Vendor]                                  │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Step 3: Final Summary                                     │
│  ┌────────────────────────────────────────────────────┐   │
│  │  PACKAGE SUMMARY                                   │   │
│  │  ─────────────────────────────────────             │   │
│  │  ABC Banquet (Vendor A):     ₹1,20,000             │   │
│  │  Lens Studio (Vendor B):     ₹30,000               │   │
│  │  Tasty Bites (Vendor C):     ₹1,20,000             │   │
│  │  Decor House (Vendor D):     ₹35,000               │   │
│  │  Sound Masters (Vendor E):   ₹15,000               │   │
│  │  ─────────────────────────────────────             │   │
│  │  Multi-Vendor Discount (5%): -₹16,000             │   │
│  │  Platform Fee (10%):         ₹30,400              │   │
│  │  ─────────────────────────────────────             │   │
│  │  TOTAL:                     ₹3,34,400              │   │
│  │                                                    │   │
│  │  Milestone Payment Schedule:                       │   │
│  │  ├─ Advance (10%): ₹33,440                        │   │
│  │  ├─ Preparation (30%): ₹1,00,320                  │   │
│  │  ├─ Pre-Event (40%): ₹1,33,760                   │   │
│  │  └─ Final (20%): ₹66,880                         │   │
│  │                                                    │   │
│  │  Each vendor gets paid individually via escrow     │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  [🛒 Book Complete Package]                                │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### How Multi-Vendor Escrow Works:
```
USER PAYS ₹3,34,400 (Total)

Platform Escrow splits automatically:
├── Vendor A (ABC Banquet): ₹1,20,000 - 10% = ₹1,08,000
├── Vendor B (Lens Studio): ₹30,000 - 10% = ₹27,000
├── Vendor C (Tasty Bites): ₹1,20,000 - 10% = ₹1,08,000
├── Vendor D (Decor House): ₹35,000 - 10% = ₹31,500
├── Vendor E (Sound Masters): ₹15,000 - 10% = ₹13,500
└── Platform Commission: ₹30,400

Each vendor's payment released per their own milestones
If Vendor D cancels → Only Vendor D's amount refunded
Other vendors continue unaffected
```

**API Endpoints:**
```
POST   /api/user/multi-vendor-package          # Create multi-vendor package
POST   /api/user/multi-vendor-package/:id/add  # Add another vendor
DELETE /api/user/multi-vendor-package/:id/remove/:vendorId
GET    /api/user/multi-vendor-package/:id      # Get package details
POST   /api/user/multi-vendor-package/:id/book # Book complete package
GET    /api/user/multi-vendor-package/:id/status # Per-vendor status

GET    /api/admin/multi-vendor-packages        # Admin: all packages
```

---

## STEP 36: WhatsApp Automation (NEW)

### Concept:
Notification system hai (Push, SMS, Email). Lekin **WhatsApp automation** missing hai. WhatsApp India mein sabse zyada use hota hai.

### WhatsApp Message Templates:

```
1. BOOKING CONFIRMATION:
┌─────────────────────────────────────────────┐
│  ✅ Booking Confirmed!                      │
│                                             │
│  Hi {UserName},                            │
│                                             │
│  Aapki booking #BK12345 confirm ho gayi hai │
│                                             │
│  🏛️ {VendorName}                          │
│  📅 {EventDate} at {EventTime}             │
│  👥 {GuestCount} guests                    │
│  💰 ₹{Amount} paid (Milestone 1/4)         │
│                                             │
│  📋 Agreement: {agreement_link}            │
│  📍 Location: {map_link}                   │
│                                             │
│  Vendor Contact: {vendor_phone}             │
│  ──────────────────────────────────────    │
│  Need help? Reply SUPPORT                   │
└─────────────────────────────────────────────┘

2. PAYMENT REMINDER:
┌─────────────────────────────────────────────┐
│  ⏰ Payment Reminder!                       │
│                                             │
│  Hi {UserName},                            │
│                                             │
│  Aapki {MilestoneName} payment due hai:    │
│                                             │
│  Booking #BK12345                          │
│  Amount: ₹{Amount}                         │
│  Due Date: {DueDate}                       │
│  Late Fee: ₹{LateFee}/day after due date   │
│                                             │
│  🔗 Pay Now: {payment_link}                │
│                                             │
│  ──────────────────────────────────────    │
│  Reply STATUS for booking details           │
└─────────────────────────────────────────────┘

3. SITE VISIT REMINDER:
┌─────────────────────────────────────────────┐
│  🏠 Site Visit Tomorrow!                    │
│                                             │
│  Hi {UserName},                            │
│                                             │
│  Aapki site visit confirm hai:             │
│                                             │
│  🏛️ {VendorName}                          │
│  📍 {Address}                              │
│  📅 {Date} at {Time}                       │
│  Contact: {ManagerName} - {Phone}          │
│                                             │
│  📍 Get Directions: {map_link}              │
│                                             │
│  ──────────────────────────────────────    │
│  Reply CONFIRM or RESCHEDULE                │
└─────────────────────────────────────────────┘

4. REVIEW REMINDER:
┌─────────────────────────────────────────────┐
│  ⭐ How was your experience?                │
│                                             │
│  Hi {UserName},                            │
│                                             │
│  Aapka event complete ho gaya!            │
│  Kripya apna experience share karein:      │
│                                             │
│  🏛️ {VendorName}                          │
│  📅 {EventDate}                            │
│                                             │
│  ⭐ Rate Now: {review_link}                │
│                                             │
│  Aapki review se doosron ko help milegi!   │
│                                             │
│  ──────────────────────────────────────    │
│  Reply RATE to share feedback               │
└─────────────────────────────────────────────┘

5. VENDOR NEW BOOKING ALERT:
┌─────────────────────────────────────────────┐
│  🔔 New Booking Request!                    │
│                                             │
│  Hi {VendorName},                          │
│                                             │
│  Aapko naya booking request mila hai:      │
│                                             │
│  👤 {UserName}                             │
│  📅 {EventDate}                            │
│  👥 {GuestCount} guests                    │
│  💰 Amount: ₹{Amount}                      │
│                                             │
│  📋 View Details: {booking_link}            │
│                                             │
│  Kripya 12 hours mein response dein        │
│  ──────────────────────────────────────    │
│  Reply ACCEPT or REJECT                    │
└─────────────────────────────────────────────┘

6. SETTLEMENT ALERT (Vendor):
┌─────────────────────────────────────────────┐
│  💰 Payout Processed!                       │
│                                             │
│  Hi {VendorName},                          │
│                                             │
│  Aapka settlement process ho gaya:         │
│                                             │
│  Amount: ₹{Amount}                         │
│  Period: {StartDate} - {EndDate}           │
│  Commission Deducted: ₹{Commission}         │
│  TDS Deducted: ₹{TDS}                     │
│  Net Credit: ₹{NetAmount}                  │
│  Bank: {BankName} ****{Last4}              │
│  UTR: {UTRNumber}                          │
│                                             │
│  Expected Credit: 24-48 hours              │
│  ──────────────────────────────────────    │
│  Reply HELP for support                    │
└─────────────────────────────────────────────┘
```

### WhatsApp Integration Flow:
```
SYSTEM TRIGGER → WHATSAPP API → USER/VENDOR RECEIVES

Triggers:
├── Booking Confirmed → Template 1
├── Payment Due (24hr before) → Template 2
├── Payment Overdue (after due) → Template 2
├── Site Visit Tomorrow → Template 3
├── Site Visit Today (2hr before) → Template 3
├── Event Tomorrow → Custom reminder
├── Event Completed (24hr after) → Template 4
├── New Booking (Vendor) → Template 5
├── Settlement Done → Template 6
└── Quote Received → Custom template

Auto-Reply Handling:
├── User replies "SUPPORT" → Create ticket
├── User replies "CONFIRM" → Confirm action
├── User replies "RESCHEDULE" → Open reschedule form
├── Vendor replies "ACCEPT" → Auto-accept booking
├── Vendor replies "REJECT" → Ask reason
└── Any other reply → Forward to support
```

**API Endpoints:**
```
POST   /api/notifications/whatsapp/send       # Send WhatsApp msg
POST   /api/notifications/whatsapp/template    # Create template
GET    /api/notifications/whatsapp/templates   # List templates
PUT    /api/notifications/whatsapp/templates/:id # Update
POST   /api/notifications/whatsapp/webhook     # Receive replies

GET    /api/admin/whatsapp-logs               # Sent messages log
GET    /api/admin/whatsapp-analytics           # Delivery/read rates
```

---

## STEP 37: Vendor Response SLA System (NEW)

### Concept:
Vendor kitni der mein response de raha hai, ye track karo. Agar SLA miss hota hai to auto-penalty lagao.

### SLA Rules:
```
SLA METRICS:
┌──────────────────────────┬────────────┬──────────────┐
│  Action                  │  Target SLA │  Penalty     │
├──────────────────────────┼────────────┼──────────────┤
│  Quote Reply             │  2 hours    │  -5 rank pts │
│  Site Visit Confirmation │  4 hours    │  -3 rank pts │
│  Booking Accept/Reject   │  12 hours   │  -5 rank pts │
│  User Message Reply      │  1 hour     │  -2 rank pts │
│  Check-in Confirmation   │  30 min     │  -3 rank pts │
│  Dispute Response        │  24 hours   │  -10 rank pts│
└──────────────────────────┴────────────┴──────────────┘
```

### Auto-Penalty System:
```
If Vendor misses SLA:
├── 1st miss: Warning notification
├── 2nd miss: -2 trust score
├── 3rd miss: -5 trust score + ranking penalty
├── 4th miss: -10 trust score + temporary suspension (24hr)
└── 5th+ miss: Account review by admin

Auto-Release Penalty:
├── If vendor maintains SLA for 7 days → Penalty removed
├── Admin can manually override penalties
└── Vendor can dispute penalty (raise ticket)
```

### Vendor SLA Dashboard:
```
VENDOR DASHBOARD → PERFORMANCE:
┌────────────────────────────────────────────────────────────┐
│  YOUR SLA PERFORMANCE (This Month)                        │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  📊 OVERALL SLA COMPLIANCE: 87% 🟢                         │
│                                                            │
│  ┌──────────────────────┬─────────┬─────────┬──────────┐  │
│  │  Metric              │  Target │  Your   │  Status  │  │
│  ├──────────────────────┼─────────┼─────────┼──────────┤  │
│  │  Quote Reply         │  2 hrs  │  1.5hr  │ ✅       │  │
│  │  Site Visit Confirm  │  4 hrs  │  3.2hr  │ ✅       │  │
│  │  Booking Response    │  12 hrs │  8.5hr  │ ✅       │  │
│  │  Message Reply       │  1 hr   │  45min  │ ✅       │  │
│  │  Dispute Response    │  24 hrs │  36hrs  │ ⚠️ Late  │  │
│  └──────────────────────┴─────────┴─────────┴──────────┘  │
│                                                            │
│  ⚠️ 1 miss this month (Dispute Response)                  │
│  Penalty: -3 ranking points (auto-applied)               │
│  Will auto-remove after 7 days of good SLA               │
│                                                            │
│  [View Details]  [Dispute Penalty]                        │
└────────────────────────────────────────────────────────────┘
```

### Admin SLA Controls:
```
GET    /api/admin/sla/vendors                # Vendor SLA compliance
GET    /api/admin/sla/vendors/:id            # Specific vendor SLA
PUT    /api/admin/sla/rules                  # Update SLA targets
PUT    /api/admin/sla/penalties/:id/waive    # Waive penalty
PUT    /api/admin/sla/penalties/:id/apply    # Manual penalty
```

---

## STEP 38: Fraud Protection System (NEW)

### Concept:
Platform grow karega to fraud bhi badhega. **Fake bookings, fake reviews, refund abuse, multiple accounts** — sab detect karna hoga.

### Fraud Detection Rules:

```
1. FAKE BOOKING DETECTION:
├── Same user books & cancels >3 times in 30 days → FLAG
├── New user (<7 days old) creates booking >₹1L → FLAG
├── Multiple bookings from same IP different accounts → FLAG
├── Payment fails >3 times then success with different card → FLAG
├── Booking created at 2AM-5AM with different vendor each time → FLAG

2. MULTIPLE ACCOUNT DETECTION:
├── Same phone number → Multiple accounts → BLOCK
├── Same email → Different names → FLAG
├── Same device ID → Different accounts → FLAG
├── Same UPI/VPA linked to multiple accounts → FLAG
├── Same bank account → Different vendor accounts → BLOCK

3. FAKE REVIEW DETECTION:
├── User writes 10+ reviews in one day → FLAG
├── All 5-star reviews, no text → FLAG for spam
├── Same IP writes reviews for same vendor → FLAG
├── User account created today → Review today → FLAG
├── Vendor has sudden spike of 20+ reviews in 1 day → FLAG

4. REFUND ABUSE DETECTION:
├── User books & cancels >3 times in 30 days → FLAG
├── User raises dispute for every booking → FLAG
├── User claims "service not delivered" but no evidence → FLAG
├── Refund requested >₹50K within 24hr of booking → FLAG
├── User account created <30 days ago → High refund requests → FLAG
```

### Risk Scoring System:
```
Each action gets risk score:
├── 0-20: Safe (No action)
├── 21-50: Low Risk (Monitor)
├── 51-70: Medium Risk (Verify manually)
├── 71-90: High Risk (Hold action, notify admin)
└── 91-100: Critical (Auto-block, escalate)

Example:
├── New user + Booking >₹1L: Risk 65 (Medium)
├── Same IP + Multiple accounts + Same phone: Risk 95 (Critical)
├── 10 reviews in 1 day + No text: Risk 80 (High)
└── 5 cancellations in 30 days: Risk 55 (Medium)
```

### Admin Fraud Dashboard:
```
┌────────────────────────────────────────────────────────────┐
│  🛡️ FRAUD DETECTION DASHBOARD                             │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  🔴 CRITICAL (Auto-blocked): 3 today                      │
│  ├── Vendor #V456: Same bank as Vendor #V123 → BLOCKED   │
│  ├── User #U789: Refund abuse (5 requests) → BLOCKED     │
│  └── User #U101: Multiple accounts (3) → All BLOCKED     │
│                                                            │
│  🟡 MEDIUM RISK (Pending review): 12                      │
│  ├── User #U202: New account, ₹2L booking → VERIFY      │
│  ├── Vendor #V303: 15 reviews from same IP → REVIEW     │
│  └── [View All]                                           │
│                                                            │
│  🟢 AUTO-RESOLVED: 45 today                               │
│  ├── 30 false positives (no fraud)                        │
│  ├── 10 minor flags (auto-cleared)                        │
│  └── 5 manually reviewed (no action needed)              │
│                                                            │
│  📊 FRAUD STATS THIS MONTH:                                │
│  ├── Total flags: 234                                      │
│  ├── Confirmed fraud: 23 (9.8%)                           │
│  ├── Amount saved: ₹4,50,000                              │
│  └── Accounts blocked: 18                                 │
│                                                            │
│  [⚙️ Rules]  [📋 Review Queue]  [📊 Reports]              │
└────────────────────────────────────────────────────────────┘
```

**API Endpoints:**
```
POST   /api/admin/fraud/check                # Manual fraud check
GET    /api/admin/fraud/flags                # All flagged items
GET    /api/admin/fraud/flags/:id            # Flag details
PUT    /api/admin/fraud/flags/:id/resolve    # Resolve flag
PUT    /api/admin/fraud/flags/:id/block      # Block user/vendor
PUT    /api/admin/fraud/flags/:id/dismiss    # Dismiss as false

GET    /api/admin/fraud/rules                # Detection rules
PUT    /api/admin/fraud/rules/:id            # Update rule sensitivity
POST   /api/admin/fraud/rules               # Add new rule

GET    /api/admin/fraud/reports              # Fraud analytics
```

---

## STEP 39: Vendor Performance Scorecard (NEW)

### Concept:
Har vendor ka **monthly performance scorecard** generate hota hai. Admin monitor karta hai. Vendor apna score dekh sakta hai.

### Monthly Scorecard:
```
┌────────────────────────────────────────────────────────────┐
│  VENDOR PERFORMANCE SCORECARD                             │
│  Month: December 2026                                     │
│  Vendor: ABC Banquet Hall                                 │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  OVERALL SCORE: 82/100 🥇 GOLD                             │
│                                                            │
│  ┌──────────────────────────────┬────────┬───────┐       │
│  │  Metric                      │  Score  │  Max │       │
│  ├──────────────────────────────┼────────┼───────┤       │
│  │  1. Response Rate            │  18    │  20   │       │
│  │     └─ 95% inquiries replied within SLA               │       │
│  │                                                    │       │
│  │  2. Acceptance Rate          │  15    │  20   │       │
│  │     └─ 80% bookings accepted (20 rejected)        │       │
│  │                                                    │       │
│  │  3. Completion Rate          │  20    │  20   │       │
│  │     └─ 100% bookings completed (0 cancelled)       │       │
│  │                                                    │       │
│  │  4. Customer Satisfaction    │  17    │  20   │       │
│  │     └─ 4.5/5 avg rating this month                 │       │
│  │                                                    │       │
│  │  5. SLA Compliance           │  12    │  15   │       │
│  │     └─ 87% SLA met (1 miss)                       │       │
│  │                                                    │       │
│  │  6. Revenue Contribution     │  5     │  5    │       │
│  │     └─ Top 10% vendor this month                   │       │
│  └──────────────────────────────────────────────┘       │
│                                                            │
│  REWARDS:                                                  │
│  🎉 Score >80 → Free Featured Listing 1 week              │
│  🎉 Score >90 → Commission discount 2% next month         │
│                                                            │
│  IMPROVEMENTS NEEDED:                                      │
│  ⚠ Acceptance Rate: 80% (target 90%)                      │
│  ⚠ SLA Compliance: 87% (target 95%)                      │
│                                                            │
│  [📥 Download Report]  [📊 Historical Trend]              │
└────────────────────────────────────────────────────────────┘
```

### Score Calculation Rules:
```
1. RESPONSE RATE (Max 20 points)
   ├── >95%: 20pts | >90%: 15pts | >80%: 10pts | >70%: 5pts | <70%: 0pts
   
2. ACCEPTANCE RATE (Max 20 points)
   ├── >90%: 20pts | >80%: 15pts | >70%: 10pts | >60%: 5pts | <60%: 0pts
   
3. COMPLETION RATE (Max 20 points)
   ├── 100%: 20pts | >95%: 15pts | >90%: 10pts | >80%: 5pts | <80%: 0pts
   
4. CUSTOMER SATISFACTION (Max 20 points)
   ├── >4.5: 20pts | >4.0: 15pts | >3.5: 10pts | >3.0: 5pts | <3.0: 0pts
   
5. SLA COMPLIANCE (Max 15 points)
   ├── 100%: 15pts | >95%: 12pts | >90%: 10pts | >80%: 5pts | <80%: 0pts
   
6. REVENUE CONTRIBUTION (Max 5 points)
   ├── Top 5%: 5pts | Top 10%: 4pts | Top 25%: 3pts | Top 50%: 2pts
   
TOTAL MAX: 100 POINTS
```

### Scorecard Rewards:
```
SCORE >90: PLATINUM 🏆
├── 2% commission discount next month
├── Free Gold featured listing (1 week)
├── Priority support (24/7)
├── "Top Vendor" badge on profile
└── Invitation to vendor advisory board

SCORE 80-89: GOLD 🥇
├── Free Silver featured listing (1 week)
├── Priority support
├── "Top Performer" badge
└── Monthly webinar access

SCORE 70-79: SILVER 🥈
├── Standard support
└── "Reliable Vendor" badge

SCORE 60-69: BRONZE 🥉
├── Basic support
└── No badge

SCORE <60: NEEDS IMPROVEMENT ⚠️
├── Admin review triggered
├── Performance improvement plan
└── Risk of account suspension if continues
```

**API Endpoints:**
```
GET    /api/vendor/scorecard                # Current month score
GET    /api/vendor/scorecard/history        # Historical scores
GET    /api/vendor/scorecard/:month          # Specific month

GET    /api/admin/scorecards                # All vendor scores
GET    /api/admin/scorecards/leaderboard    # Top vendors
GET    /api/admin/scorecards/:vendorId      # Specific vendor
GET    /api/admin/scorecards/improvements   # Poor performers
```

---

## STEP 40: Waitlist System (NEW)

### Concept:
Jab koi hall/room booked ho, user **waitlist** join kar sakta hai. Cancellation hote hi notify ho jayega.

### Waitlist Flow:
```
USER SEARCHES → Hall not available
┌────────────────────────────────────────────────────────────┐
│  😔 Hall booked for 15 Dec 2026                           │
│                                                            │
│  But you can join waitlist!                                │
│  Usually 3-5 cancellations happen per month               │
│                                                            │
│  📊 Cancellation Probability: Medium (23% chance)         │
│                                                            │
│  [🔔 JOIN WAITLIST]  [See Alternative Halls]              │
│                                                            │
└────────────────────────────────────────────────────────────┘

USER JOINS WAITLIST:
┌────────────────────────────────────────────────────────────┐
│  ✅ You're on waitlist!                                    │
│                                                            │
│  Position: #3                                             │
│  Total waitlisted: 7 users                                │
│                                                            │
│  You'll get instant notification if:                      │
│  • Someone cancels their booking                          │
│  • Vendor adds more availability                         │
│                                                            │
│  ⏰ Waitlist expires: 30 Nov 2026 (auto-removed)          │
│                                                            │
│  [✓ Keep me waitlisted]  [✕ Leave Waitlist]              │
│                                                            │
└────────────────────────────────────────────────────────────┘

CANCELLATION HAPPENS → Auto-notify:
┌────────────────────────────────────────────────────────────┐
│  🎉 Good News! A spot just opened up!                     │
│                                                            │
│  ABC Banquet Hall is now available for 15 Dec 2026        │
│                                                            │
│  ⏰ First come first serve!                                │
│  You have 24 hours to claim this slot                    │
│                                                            │
│  [🛒 Book Now - ₹1,80,000]                                │
│  [❌ Not interested]                                       │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### Waitlist Rules:
```
- Max 50 users per date/service on waitlist
- Priority: First come, first served
- Waitlist expires 15 days before event (auto-cleanup)
- Each cancellation triggers notification to first 5 waitlisted
- If user doesn't respond in 24hr → Next user notified
- User can leave waitlist anytime
- Vendor can see how many are waitlisted (demand indicator)
- Admin can view all waitlists
```

**API Endpoints:**
```
POST   /api/user/waitlist/join              # Join waitlist
POST   /api/user/waitlist/leave             # Leave waitlist
GET    /api/user/waitlist                   # My waitlists
GET    /api/user/waitlist/:id/position      # My position

GET    /api/vendor/waitlist/:serviceId/:date # Vendor sees waitlist
GET    /api/vendor/waitlist/demand          # Demand insights

GET    /api/admin/waitlist                  # All waitlists
GET    /api/admin/waitlist/stats            # Waitlist analytics
```

---

## STEP 41: Geographic Structure (Bihar Expansion) (NEW)

### Concept:
Platform Bihar target kar raha hai. Isliye **State → District → Subdivision → Block → Panchayat → Village** structure hona chahiye.

### Geographic Hierarchy:
```
BIHAR GEOGRAPHIC STRUCTURE:

State: Bihar
├── Division: Patna, Tirhut, Darbhanga, Saran, etc.
│   ├── District: Patna
│   │   ├── Subdivision: Patna Sadar, Danapur, Paliganj
│   │   │   ├── Block: Patna City, Sampatchak, Phulwarisharif
│   │   │   │   ├── Panchayat: Khadauni, Barauni, Gaur
│   │   │   │   │   └── Village: Bahadurpur, Kurkuri, Tutirai
│   │   │   │   └── ...
│   │   │   └── ...
│   │   └── Danapur
│   │       ├── Block: Danapur, Maner, Naubatpur
│   │       │   └── ...
│   │       └── ...
│   └── District: Gaya, Nalanda, Bhojpur, etc.
└── Total: 9 Divisions, 38 Districts, 101 Subdivisions, 
           534 Blocks, 8,406 Panchayats, 45,098 Villages
```

### How It Works:
```
USER SEARCHES:
├── Option 1: Search by city (Patna, Gaya) → Already works
├── Option 2: Search by district → "Patna district ke halls"
├── Option 3: Search by block → "Barh block mein tent house"
└── Option 4: Search by panchayat → "Phulwarisharif mein salon"

VENDOR REGISTRATION:
├── Vendor selects: State → District → Subdivision → Block
├── OR: "I serve entire district" option
├── OR: "I serve entire state" option (travel charges apply)
└── Service area saved at geographic level

ADMIN CONTROLS:
├── CRUD: State, Division, District, Subdivision, Block, Panchayat, Village
├── Import from government database
├── Bulk upload via CSV
└── Map visualization (GIS integration)
```

### Database Tables:
```
geographic_states:       id, name, code (e.g., "BR")
geographic_divisions:    id, state_id, name
geographic_districts:    id, division_id, name, code
geographic_subdivisions: id, district_id, name
geographic_blocks:       id, subdivision_id, name
geographic_panchayats:   id, block_id, name
geographic_villages:     id, panchayat_id, name

vendor_service_areas:
├── vendor_id
├── geo_level (state/division/district/subdivision/block/panchayat/village)
├── geo_id (ID of the level)
└── travel_charges (if outside base city)
```

**API Endpoints:**
```
GET    /api/public/geo/states               # All states
GET    /api/public/geo/divisions/:stateId   # Divisions
GET    /api/public/geo/districts/:divisionId # Districts
GET    /api/public/geo/subdivisions/:districtId # Subdivisions
GET    /api/public/geo/blocks/:subdivisionId # Blocks
GET    /api/public/geo/panchayats/:blockId   # Panchayats
GET    /api/public/geo/villages/:panchayatId # Villages
GET    /api/public/geo/search?q=Bahadurpur   # Search any geographic entity

GET    /api/admin/geo                        # Admin: manage geography
POST   /api/admin/geo/import                 # Import from CSV
POST   /api/admin/geo/state                  # Add state
PUT    /api/admin/geo/state/:id              # Update state
DELETE /api/admin/geo/state/:id              # Delete state (and children)
POST   /api/admin/geo/bulk-upload            # Bulk CSV upload
```

---

# PHASE 6: REVENUE & GROWTH MODULES (Steps 42-52)

---

## STEP 42: Event Planner Dashboard

### User's Central Dashboard:
```
EVENT PLANNER:
├── Overall Progress: 60% (6/10 services booked)
├── Service Status:
│   ├── ✅ Banquet Hall (Confirmed)
│   ├── ✅ Photography (Confirmed)
│   ├── ⏳ Catering (Negotiating)
│   └── ❌ DJ (Not started)
├── Budget Tracker:
│   ├── Total: ₹10,00,000
│   ├── Spent: ₹2,45,000 (24.5%)
│   └── Remaining: ₹6,35,000
├── Timeline:
│   ├── 20 Nov: Menu Finalization
│   ├── 1 Dec: Pre-wedding Shoot
│   └── 15 Dec: WEDDING DAY 🎉
└── Quick Actions: Add service, Chat, Pay
```

**API Endpoints:**
```
GET    /api/user/event-planner               # Dashboard data
POST   /api/user/event-planner/events        # Create event
GET    /api/user/event-planner/events        # My events
PUT    /api/user/event-planner/events/:id    # Update event
DELETE /api/user/event-planner/events/:id    # Delete event
GET    /api/user/event-planner/:eventId/progress  # Progress
```

---

## STEP 43: Budget Planner

### User Sets Budget:
```
- Set total budget for event
- Allocate budget per category
- Track actual spending vs budget
- Get alerts when over budget
- Smart suggestions for savings
- Unallocated funds tracking
```

**API Endpoints:**
```
POST   /api/user/budget-planner              # Create budget
GET    /api/user/budget-planner/:eventId     # Get budget
PUT    /api/user/budget-planner/:id          # Update budget
GET    /api/user/budget-planner/:id/alerts   # Budget alerts
GET    /api/user/budget-planner/:id/suggestions # AI suggestions
```

---

## STEP 44: Auto Settlement Engine

### Vendor Payout Automation:
```
Settlement Frequency: Daily / Weekly / Monthly
Settlement Day: Monday (for weekly)
Minimum Amount: ₹5,000 (carry forward if less)

Settlement Process:
1. System calculates all completed bookings
2. Deducts platform commission
3. Deducts TDS (1%)
4. Generates settlement report
5. Admin approval (>₹5L requires manual)
6. NEFT/RTGS to vendor bank
7. SMS/Email confirmation
8. Updates settlement status
```

**API Endpoints:**
```
PUT    /api/vendor/settlement-settings        # Set frequency/bank
GET    /api/vendor/settlement-history          # Past settlements
GET    /api/vendor/settlement-pending          # Pending amount

GET    /api/admin/settlements                 # All settlements
POST   /api/admin/settlements/process         # Run settlement
POST   /api/admin/settlements/:id/approve     # Approve
POST   /api/admin/settlements/:id/release     # Force release
GET    /api/admin/settlements/reports         # Settlement report
```

---

## STEP 45: TDS & GST Settlement

### Tax Compliance:
```
TDS (Section 194-O):
- 1% on gross amount for vendor payouts
- Deducted before vendor receives payment
- Deposited to government
- TDS certificate to vendor

GST:
- 18% GST on services (where applicable)
- GST invoice generated per booking
- GSTR-1 report generation
- Vendor-wise GST summary
```

**API Endpoints:**
```
GET    /api/vendor/tds-certificates           # TDS cert download
GET    /api/vendor/gst-invoices               # GST invoices

GET    /api/admin/tds-reports                 # TDS reports
GET    /api/admin/gst-reports                 # GST reports
POST   /api/admin/gst-reports/generate        # Generate GSTR-1
GET    /api/admin/tax-summary                 # Tax summary
```

---

## STEP 46: Featured Listing Engine (Admin Controls)

### Paid Promotion for Vendors:
```
Admins sets pricing for featured listings:

🥉 BRONZE (₹500/week)
├── Top 3 search position
├── "Featured" badge
└── 2x more views

🥈 SILVER (₹1,000/week)
├── Top 2 search position
├── Highlighted card
├── "Star Vendor" badge
└── 3x more views

🥇 GOLD (₹2,500/week)
├── Top 1 search position
├── Premium card design
├── "Premium Vendor" badge
├── 5x more views
└── Homepage carousel
```

**API Endpoints:**
```
GET    /api/vendor/featured-packages          # Available packages
POST   /api/vendor/featured/subscribe         # Subscribe
GET    /api/vendor/featured/status            # My featured status
PUT    /api/vendor/featured/cancel            # Cancel

PUT    /api/admin/featured/pricing            # Set prices
GET    /api/admin/featured/active             # Active listings
DELETE /api/admin/featured/:id                # Remove listing
```

---

## STEP 47: Lead Boost Package (Admin Controls)

### Vendor Buys Leads:
```
Lead Types (Admin sets pricing):
├── Basic Lead (₹50): Just inquiry
├── Warm Lead (₹150): Quote requested
├── Hot Lead (₹300): Site visit done
└── Premium Lead (₹500): Budget > ₹5L

Lead Packages (Admin sets):
├── Starter: 10 leads (₹1,000)
├── Growth: 50 leads (₹4,000)
├── Pro: 100 leads (₹7,000)
└── Enterprise: 500 leads (₹30,000)
```

**API Endpoints:**
```
GET    /api/vendor/lead-packages              # Available packages
POST   /api/vendor/lead/buy                   # Buy lead package
GET    /api/vendor/lead/available             # Available leads
POST   /api/vendor/lead/purchase/:leadId      # Buy specific lead
GET    /api/vendor/lead/history               # Purchased leads

PUT    /api/admin/lead-pricing                # Set lead prices
POST   /api/admin/lead-packages               # Create package
GET    /api/admin/lead-transactions           # All transactions
```

---

## STEP 48: Referral Program

### User Referral:
```
- User gets referral code
- Friend signs up: ₹50 to referrer
- Friend's first booking: ₹200 to referrer
- Friend books >₹50,000: ₹500 to referrer
- Friend gets 10% discount on first booking
```

### Vendor Referral:
```
- Vendor refers other vendors
- New vendor signs up: ₹500
- First booking: ₹1,000
- Referred vendor earns ₹1L: ₹2,000
- Referred vendor gets 0% commission first month
```

**API Endpoints:**
```
GET    /api/user/referral                     # My referral code
POST   /api/user/referral/apply               # Apply referral code
GET    /api/user/referral/earnings            # Earnings history
POST   /api/user/referral/withdraw            # Withdraw earnings

GET    /api/vendor/referral                   # Vendor referral
POST   /api/vendor/referral/apply             # Apply vendor code

GET    /api/admin/referral-stats              # Referral stats
PUT    /api/admin/referral-rules              # Set reward amounts
```

---

## STEP 49: Review & Rating System

### Multi-Category Rating:
```
For Banquet: Food ⭐, Decoration ⭐, Service ⭐, Value ⭐, Ambiance ⭐
For Hotel: Cleanliness ⭐, Location ⭐, Amenities ⭐, Staff ⭐
For Salon: Skill ⭐, Products ⭐, Punctuality ⭐, Behavior ⭐
For Photo: Quality ⭐, Delivery ⭐, Professionalism ⭐
```

### Features:
```
- Photo upload (up to 5)
- Verified booking badge
- Helpful votes
- Vendor response
- Admin moderation (remove fake)
- AI sentiment analysis
```

**API Endpoints:**
```
POST   /api/user/reviews                      # Write review
GET    /api/user/reviews                      # My reviews
GET    /api/public/services/:id/reviews       # Service reviews
PUT    /api/vendor/reviews/:id/respond        # Vendor response

GET    /api/admin/reviews/pending             # Pending moderation
PUT    /api/admin/reviews/:id/approve         # Approve review
DELETE /api/admin/reviews/:id                 # Remove review
```

---

## STEP 50: Notification System

### Notification Channels:
```
- Push Notification (Firebase)
- SMS (Twilio)
- Email (SendGrid)
- WhatsApp (Business API)
- In-app notification
```

### Notification Types:
```
User: Booking confirmed, Payment due, Milestone reminder, Event reminder
Vendor: New booking, New inquiry, Payment received, Payout processed
Admin: New vendor, Dispute raised, High-value booking, System alert
```

**API Endpoints:**
```
PUT    /api/user/notification-settings        # User preferences
PUT    /api/vendor/notification-settings      # Vendor preferences

POST   /api/admin/notifications/send          # Send notification
POST   /api/admin/notifications/broadcast     # Broadcast to all
GET    /api/admin/notification-logs           # Sent logs
```

---

## STEP 51: Support Tickets & Dispute Resolution (Admin Handles)

### Ticket System:
```
- User/Vendor raises ticket
- Category: Payment, Booking, Vendor, Technical
- Priority: Low, Medium, High, Urgent
- Admin assigns to support team
- Conversation thread
- Attachment upload
- Status: Open → In Progress → Resolved → Closed
```

### Dispute Resolution:
```
- Dispute raised (user/vendor)
- Funds frozen in escrow
- Admin reviews evidence
- Admin decision: Refund / Release / Partial
- Decision notification to both
- Escrow adjusted accordingly
```

**API Endpoints:**
```
POST   /api/user/support-tickets              # Create ticket
GET    /api/user/support-tickets              # My tickets
POST   /api/user/support-tickets/:id/message  # Add message

POST   /api/vendor/support-tickets            # Vendor ticket

GET    /api/admin/tickets                     # All tickets
GET    /api/admin/tickets/:id                 # Ticket details
PUT    /api/admin/tickets/:id/assign          # Assign to staff
PUT    /api/admin/tickets/:id/status          # Update status

POST   /api/admin/disputes                    # Create dispute
GET    /api/admin/disputes                    # All disputes
PUT    /api/admin/disputes/:id/resolve        # Resolve (refund/release)
```

---

## STEP 52: Reports & Analytics Dashboard (Admin)

### Admin Reports:
```
Revenue Reports:
├── Daily Revenue Graph
├── Monthly Revenue
├── Category-wise Revenue
├── Vendor-wise Revenue
└── Commission Collected

Booking Reports:
├── Total Bookings
├── By Category
├── By Status (Confirmed/Completed/Cancelled)
├── Conversion Rate (Inquiry → Booking)
└── Peak Booking Periods

Vendor Reports:
├── Top Performing Vendors
├── Vendor Ratings Distribution
├── Vendor Growth
└── Vendor Compliance

User Reports:
├── User Growth
├── User Retention
├── Average Booking Value
└── User Demographics

Financial Reports:
├── Escrow Balance
├── Pending Settlements
├── TDS Summary
├── GST Summary
└── P&L Statement
```

**API Endpoints:**
```
GET    /api/admin/reports/dashboard           # Main dashboard
GET    /api/admin/reports/revenue             # Revenue report
GET    /api/admin/reports/revenue/:period     # By period
GET    /api/admin/reports/bookings            # Booking report
GET    /api/admin/reports/vendors             # Vendor report
GET    /api/admin/reports/users               # User report
GET    /api/admin/reports/financial           # Financial report
GET    /api/admin/reports/export              # Export as CSV/PDF
```

---

# PHASE 7: AI FEATURES & OPTIMIZATION (Steps 53-60)

---

## STEP 53: AI Budget Planner

### AI Generates Budget Based on User Input:
```
User: "200 guest wedding in Patna, budget ₹10 lakh"
AI Output:
├── Banquet Hall: ₹2,50,000 (25%)
├── Food & Catering: ₹1,50,000 (15%)
├── Decoration: ₹80,000 (8%)
├── Photography: ₹50,000 (5%)
├── Makeup: ₹30,000 (3%)
├── Tent House: ₹60,000 (6%)
├── DJ/Music: ₹20,000 (2%)
├── Miscellaneous: ₹60,000 (6%)
└── Buffer: ₹3,00,000 (30%)
```

**API Endpoints:**
```
POST   /api/ai/budget-planner               # Generate budget plan
POST   /api/ai/budget-planner/regenerate    # Regenerate
POST   /api/ai/suggestions                  # Get AI suggestions
```

---

## STEP 54: AI Package Recommendation

### AI Recommends Complete Packages:
```
User: "Budget ₹5 lakh, 150 guests, wedding in Gaya"

AI Recommends:
🥇 BEST VALUE: ₹4,80,000
├── Hall: XYZ Palace (⭐4.5)
├── Food: Veg+Non-Veg (₹600/plate)
├── Decoration: Premium Theme
├── Photography: Standard Package
├── DJ: Included
└── Save ₹20,000

🥈 BUDGET: ₹3,50,000
├── Hall: PQR Garden (⭐4.2)
├── Food: Veg Only (₹500/plate)
├── Decoration: Basic
└── Photography: Basic

🥉 LUXURY: ₹6,50,000
├── Hall: ABC Banquet (⭐4.8)
├── Food: Premium Menu (₹800/plate)
├── Decoration: Luxury
├── Photography: Premium + Drone
├── DJ: Premium Sound + Lighting
└── Makeup: Bridal Package included
```

**API Endpoints:**
```
POST   /api/ai/package-recommendations      # Get recommendations
POST   /api/ai/package-recommendations/refresh # Refresh
```

---

## STEP 55: AI Natural Language Search

### Understanding Natural Language:
```
User: "Patna mein 500 guest ka AC banquet hall jahan parking ho aur veg non veg dono mile, budget 2 lakh"
AI Parses:
├── Location: Patna
├── Capacity: 500 guests
├── Type: AC Banquet Hall
├── Parking: Required
├── Food: Veg+Non-Veg
└── Budget: ₹2,00,000

Results: 5 matching halls
```

### Voice Search:
```
- User can speak in Hindi/English
- Voice-to-text conversion
- Natural language processing
- Results based on parsed query
```

**API Endpoints:**
```
POST   /api/ai/natural-search               # Natural language search
POST   /api/ai/voice-search                 # Voice search
GET    /api/ai/search-suggestions           # Auto-complete suggestions
```

---

## STEP 56: Mobile App - User (React Native/Flutter)

### User Mobile App Features:
```
- Search with filters
- Browse categories
- Vendor list & detail
- Compare vendors
- Quote request & negotiation
- Site visit request
- Package builder
- Booking & milestone tracker
- Event planner dashboard
- Budget planner
- Payments & escrow view
- Reviews & ratings
- Profile management
- Referral program
- Notifications
- Chat with vendor
```

**Development:**
```
- React Native / Flutter (cross-platform)
- Push notifications (FCM)
- Google Maps integration
- Payment SDK (Razorpay/Stripe)
- Deep linking
- Offline support
- App store deployment
- Performance optimization
```

---

## STEP 57: Mobile App - Vendor (React Native/Flutter)

### Vendor Mobile App Features:
```
- Dashboard with stats
- Booking management (accept/reject)
- Quote builder & send
- Site visit confirmations
- Staff assignment
- Availability calendar
- Earnings & payout view
- Featured listing purchase
- Lead boost purchase
- Reviews & responses
- Notifications
- Chat with user
- Profile management
```

---

## STEP 58: Performance Optimization & Caching

### Optimization Techniques:
```
- Redis caching for frequent queries
- CDN for images/videos
- Database indexing
- API pagination
- Lazy loading
- Image compression
- Server-side rendering (SSR)
- Database query optimization
- Load balancing
- Auto-scaling
```

---

## STEP 59: Security & Compliance

### Security Features:
```
- SSL/HTTPS everywhere
- JWT with refresh tokens
- Rate limiting on APIs
- Input validation (XSS, SQL injection prevention)
- Data encryption at rest
- PCI DSS compliance (payments)
- 2FA for admin accounts
- Audit logs for all admin actions
- Document verification for vendors
- Fraud detection system
- Regular security audits
- GDPR/Data privacy compliance
```

---

## STEP 60: Deployment, Testing & Go-Live

### Testing:
```
- Unit tests (Jest)
- Integration tests
- E2E tests (Cypress)
- API load testing
- Security penetration testing
- Cross-browser testing
- Mobile device testing
- Payment flow testing
```

### Deployment:
```
- CI/CD pipeline (GitHub Actions)
- Staging environment
- Production environment
- Database migration scripts
- Backup & recovery plan
- Monitoring (Sentry, Datadog)
- Error tracking
- Performance monitoring
```

### Go-Live:
```
- Soft launch (limited cities)
- Beta testing with 100 vendors
- Bug fixes & iterations
- Full launch with marketing
- 24/7 support team ready
- Escrow float funded
```

---

## 📋 TOTAL PHASE SUMMARY

```
PHASE 1: FOUNDATION (Steps 1-8)
├── Project scaffolding (4 apps)
├── Database schema (32+ tables)
├── Auth system (JWT + OTP)
├── Admin skeleton + dashboard
├── Category management
├── Commission settings
├── Platform settings
└── Staff/Sub-admin management

PHASE 2: VENDOR MANAGEMENT (Steps 9-14)
├── Vendor registration + documents
├── Admin approval workflow
├── Vendor dashboard + profile
├── Service creation (7 categories)
├── Branch & staff management
├── Availability calendar
└── Analytics & reports

PHASE 3: USER APP & CORE BOOKING (Steps 15-22)
├── Search & browse
├── Vendor detail pages
├── Compare system
├── Quote & negotiation
├── Site visit management
├── Booking engine (4 types)
├── Payment gateway integration
└── Basic escrow wallet

PHASE 4: ADVANCED BOOKING (Steps 23-31)
├── Multi-step payment (milestones)
├── Milestone tracker
├── Package customization builder
├── Dynamic pricing engine
├── Availability blocking engine
├── Booking agreement + eSign
├── Refund & cancellation engine
├── Multiple branch/hall management
└── Staff allocation

PHASE 5: MISSING CRITICAL MODULES (Steps 32-41)
├── Event Requirement Form (NEW)
├── Search Ranking Engine (NEW)
├── Vendor Trust Score System (NEW)
├── Multi-Vendor Package Builder (NEW)
├── WhatsApp Automation (NEW)
├── Vendor Response SLA System (NEW)
├── Fraud Protection System (NEW)
├── Vendor Performance Scorecard (NEW)
├── Waitlist System (NEW)
└── Geographic Structure (NEW - Bihar Expansion)

PHASE 6: REVENUE & GROWTH (Steps 42-52)
├── Event planner dashboard
├── Budget planner
├── Auto settlement engine
├── TDS & GST compliance
├── Featured listing engine
├── Lead boost package
├── Referral program
├── Review & rating system
├── Notification system (4 channels)
├── Support tickets & disputes
└── Reports & analytics

PHASE 7: AI & OPTIMIZATION (Steps 53-60)
├── AI budget planner
├── AI package recommendations
├── AI natural language search
├── Mobile apps (user + vendor)
├── Performance optimization
├── Security & compliance
├── Testing & deployment
```

---

## ⏱️ TOTAL ESTIMATE

| Phase | Steps | Est. Timeline | Admin | Backend | Frontend | Vendor |
|-------|-------|---------------|-------|---------|----------|--------|
| **Phase 1** | 1-8 | 2-3 months | ✅ Full | ✅ Full | ⏳ Partial | ⏳ Partial |
| **Phase 2** | 9-14 | 2-3 months | ✅ Full | ✅ Full | ❌ | ✅ Full |
| **Phase 3** | 15-22 | 2-3 months | ⏳ Monitor | ✅ Full | ✅ Full | ⏳ Partial |
| **Phase 4** | 23-31 | 2-3 months | ⏳ Monitor | ✅ Full | ✅ Full | ✅ Full |
| **Phase 5** | 32-41 | 2-3 months | ✅ Full | ✅ Full | ✅ Full | ✅ Full |
| **Phase 6** | 42-52 | 2-3 months | ✅ Full | ✅ Full | ✅ Full | ✅ Full |
| **Phase 7** | 53-60 | 2-3 months | ⏳ Monitor | ✅ Full | ✅ Full | ⏳ Partial |
| **TOTAL** | **60** | **~12-18 months** | **Full Control** | **Full** | **Full** | **Full** |

---

## 🔑 KEY POINT: ADMIN CONTROLS EVERYTHING

Admin ke paas sabka control hai. Ye wo features hai jo sirf admin ke paas hain:

| Feature | Admin Can |
|---------|-----------|
| Vendor Approval | Approve/Reject/Suspend/Delete vendors |
| User Management | Block/Unblock/View users, verify identity |
| Category CRUD | Create/Edit/Delete categories & sub-categories |
| Commission | Set commission % per category & per vendor |
| Bookings | View all, cancel, modify, reassign vendor |
| Payments | View all, manual release, manual hold, refund |
| Escrow | Full control over all escrow transactions |
| Settlement | Approve/reject, manual payout, override amounts |
| TDS/GST | Configure tax rules, generate reports, file returns |
| Featured Listing | Set pricing, approve, remove, schedule |
| Lead Boost | Set pricing, manage packages, assign leads |
| Referral | Set reward amounts, view stats, pay rewards |
| Content | Banners, offers, coupons, promotions, blog |
| Reviews | Approve, edit, remove fake/abusive reviews |
| Disputes | Resolve with refund/release/partial decision |
| Reports | All analytics & financial reports, export |
| Fraud Detection | Configure rules, block users, review flags |
| Trust Scores | Override vendor trust scores manually |
| Ranking Weights | Adjust search ranking algorithm weights |
| Scorecards | View all vendor performance scorecards |
| SLA Rules | Configure SLA targets and penalties |
| WhatsApp | Manage templates, view delivery logs |
| Geographic | CRUD states, districts, blocks, villages |
| Event Requirements | View submissions, analyze conversion stats |
| Multi-Vendor Packages | View cross-vendor bookings, resolve issues |
| Waitlist | View all waitlists, manually assign slots |
| Staff | Create sub-admins with limited permissions |
| Settings | All platform-wide settings (pay, notification) |
| Templates | Booking agreement, WhatsApp, email templates |
| Pricing Rules | Dynamic pricing oversight, set pricing rules |
| Notifications | Send broadcast to all users/vendors |
| Audit Logs | View all admin & system activity logs |

---

**Document Prepared By:** Technical Analysis Team  
**Date:** June 2026  
**Version:** FINAL COMPLETE PLAN v2.0  
**Total:** 7 Phases | 60 Steps | 60+ Modules | ~12-18 Months