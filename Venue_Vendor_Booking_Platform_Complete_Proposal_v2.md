
# VENUE & VENDOR BOOKING PLATFORM (OYO-Style Extended)
# COMPLETE PROPOSAL DOCUMENT — VERSION 2.0 (ADVANCED)
## With All Missing Modules — Full Detail

---

## TABLE OF CONTENTS

1. Executive Summary
2. Platform Architecture
3. User Roles & Responsibilities
4. Detailed Service Specifications
5. Multi-Step Booking & Payment Flow (NEW)
6. Milestone Based Booking System (NEW)
7. Quote & Negotiation System (NEW)
8. Site Visit Management (NEW)
9. Availability Blocking Engine (NEW)
10. Package Customization Builder (NEW)
11. Vendor Service Area System (NEW)
12. Dynamic Pricing Engine (NEW)
13. Booking Agreement System (NEW)
14. Refund & Cancellation Engine (NEW)
15. Multiple Branch & Hall Management (NEW)
16. Staff Allocation System (NEW)
17. Compare System (NEW)
18. Event Planner Dashboard (NEW)
19. Budget Planner (NEW)
20. Escrow Wallet (NEW)
21. Auto Settlement Engine (NEW)
22. TDS & GST Settlement (NEW)
23. Featured Listing Engine (NEW)
24. Lead Boost Package (NEW)
25. Referral Program (NEW)
26. AI Features (NEW)
27. Booking Engine & Payment System
28. Notification System
29. Review & Rating System
30. Technology Stack
31. Security & Compliance
32. Development Phases
33. Team Requirements
34. Estimated Budget
35. Revenue Model
36. Competitive Advantage
37. Future Roadmap

---

## 1. EXECUTIVE SUMMARY

Ye ek **multi-vendor booking platform** hai jo **OYO ke model** ko extend karke banaya gaya hai. Isme sirf rooms/hotels nahi, balki **Banquet Halls, Marriage Halls, Party Halls, Salon Services, Tent House, Videography, Catering, DJ/Music** aur bhi kai services shamil hain.

Platform mein **3 main roles** hain: **Admin, Vendor, aur User**.

Ye **Version 2.0** document hai jisme sabse advanced features jaise **Multi-Step Payment, Milestone Booking, Quote Negotiation, Site Visit, Availability Blocking, Package Builder, Dynamic Pricing, Escrow Wallet, Auto Settlement, AI Features** sab kuch detail mein cover kiya gaya hai.

**Platform Name Suggestion:** "BookMyVenue" / "VenueHub" / "EventBook"

---

## 2. PLATFORM ARCHITECTURE OVERVIEW

```
┌─────────────────────────────────────────────────────────────┐
│                    PLATFORM ARCHITECTURE                     │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   ┌──────────┐    ┌──────────┐    ┌──────────┐              │
│   │  ADMIN   │    │  VENDOR  │    │   USER   │              │
│   │  PANEL   │    │  PANEL   │    │  APP/WEB │              │
│   └────┬─────┘    └────┬─────┘    └────┬─────┘              │
│        │               │               │                     │
│        └───────────────┼───────────────┘                     │
│                        │                                     │
│        ┌───────────────┴───────────────┐                     │
│        │      BACKEND SERVICES          │                     │
│        │  • User Management             │                     │
│        │  • Vendor Management           │                     │
│        │  • Booking Engine              │                     │
│        │  • Multi-Step Payment Flow     │                     │
│        │  • Milestone Workflow          │                     │
│        │  • Quote & Negotiation         │                     │
│        │  • Site Visit Management       │                     │
│        │  • Availability Blocking       │                     │
│        │  • Package Builder             │                     │
│        │  • Dynamic Pricing Engine      │                     │
│        │  • Escrow Wallet               │                     │
│        │  • Auto Settlement             │                     │
│        │  • Booking Agreement System    │                     │
│        │  • Refund & Cancellation       │                     │
│        │  • Payment Gateway             │                     │
│        │  • Notification System         │                     │
│        │  • Review & Rating             │                     │
│        │  • AI Features                 │                     │
│        │  • Analytics Dashboard         │                     │
│        └───────────────────────────────┘                     │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. USER ROLES & RESPONSIBILITIES

### 3.1 ADMIN PANEL (Super Admin + Sub-Admins)

**Admin ka kaam:**
- **Vendor Approval & Management:** Vendor ke documents verify karna, approve/reject karna
- **Commission Management:** Har vendor se kitna commission lena hai (%) set karna
- **Category Management:** Naye service categories add karna (Banquet, Salon, Tent, etc.)
- **User Management:** Users ko manage karna, complaints resolve karna
- **Payment Management:** Vendor payments release karna, refunds handle karna
- **Escrow Management:** Wallet balance monitor karna, disputes mein funds hold karna
- **Content Management:** Banners, promotions, offers manage karna
- **Analytics & Reports:** Full platform ka data dekhna - revenue, bookings, growth
- **Dispute Resolution:** Vendor aur user ke beech disputes solve karna
- **Review Moderation:** Fake reviews remove karna
- **Auto Settlement Monitoring:** Payouts track karna, failed transactions handle karna
- **TDS & GST Compliance:** Tax calculations aur reports generate karna
- **Dynamic Pricing Oversight:** Seasonal pricing rules approve karna
- **Agreement Templates:** Booking agreement templates manage karna

**Admin Dashboard Features:**
```
┌────────────────────────────────────────────────────────────┐
│  ADMIN DASHBOARD                                          │
├────────────────────────────────────────────────────────────┤
│  📊 Overview Cards:                                        │
│     • Total Users: 45,230                                 │
│     • Total Vendors: 1,240                                │
│     • Total Bookings: 8,950                               │
│     • Revenue: ₹1,25,40,000                               │
│     • Escrow Balance: ₹45,00,000                          │
│     • Pending Approvals: 23                               │
│     • Pending Settlements: ₹8,50,000                      │
│     • Active Disputes: 5                                  │
│                                                            │
│  📋 Menu Options:                                          │
│     • Dashboard Overview                                   │
│     • Vendor Management (Approve/Reject/Suspend)          │
│     • User Management (View/Block/Delete)                 │
│     • Category & Sub-Category Management                  │
│     • Booking Management (All Bookings)                   │
│     • Multi-Step Payment Tracker                          │
│     • Milestone Workflow Monitor                          │
│     • Quote & Negotiation Monitor                         │
│     • Site Visit Management                               │
│     • Availability Blocking Monitor                       │
│     • Package Builder Admin                               │
│     • Payment & Commission Management                     │
│     • Escrow Wallet Management                            │
│     • Auto Settlement Engine                               │
│     • TDS & GST Reports                                   │
│     • Refund & Cancellation Engine                        │
│     • Booking Agreement Templates                         │
│     • Dynamic Pricing Rules                               │
│     • Featured Listing Management                         │
│     • Lead Boost Package Management                       │
│     • Referral Program Management                         │
│     • Content Management (Banners, Offers, Blogs)      │
│     • Review & Rating Management                          │
│     • Reports & Analytics                                 │
│     • Settings (Platform Settings, Commission %)         │
│     • Support Tickets                                     │
│     • Notifications Management                            │
└────────────────────────────────────────────────────────────┘
```

---

### 3.2 VENDOR PANEL (Service Provider)

**Vendor Types (Multiple Services):**

#### A. ROOM/HOTEL VENDOR (OYO Style)
**Vendor ka kaam:**
- Apna property register karna (Hotel, Guest House, PG, Resort)
- Room details add karna:
  - Room Type: Single, Double, Suite, Deluxe, Family Room
  - Amenities: AC, WiFi, TV, Geyser, Parking, Breakfast
  - Room Photos (High Quality)
  - Pricing: Base Price, Weekend Price, Holiday Price
  - Availability Calendar
  - House Rules (Check-in/Check-out time, Cancellation Policy)
- Booking requests accept/reject karna
- Payment status dekhna
- Reviews & ratings dekhna
- Reports dekhna (Monthly earnings, occupancy rate)

#### B. BANQUET HALL / MARRIAGE HALL VENDOR
**Vendor ka kaam:**
- Hall details add karna:
  - Hall Name & Description
  - Location (Full Address + Map Pin)
  - Hall Capacity: 100-5000 guests
  - Hall Type: AC Hall, Open Lawn, Poolside, Terrace
  - Photos & Videos (360° Virtual Tour)
  - Pricing Packages:
    - Per Plate Rate (Veg / Non-Veg / Jain)
    - Hall Rent Only
    - Full Package (Decoration + Catering + Hall)
  - Food Menu Options:
    - Veg Menu (Starters, Main Course, Desserts)
    - Non-Veg Menu (Chicken, Mutton, Fish options)
    - Jain Menu (Without onion/garlic)
    - Custom Menu Option
  - Decoration Options:
    - Basic, Premium, Luxury themes
    - Flower decoration, Lighting, Stage setup
  - Additional Services:
    - DJ/Music System
    - Photography/Videography
    - Parking Space
    - Bridal Room / Changing Room
    - Power Backup
  - Availability Calendar (Block booked dates)
  - Cancellation Policy

#### C. SALON / MAKEUP ARTIST VENDOR
**Vendor ka kaam:**
- Salon/Studio details add karna:
  - Shop Name & Location
  - Services List:
    - Dulha Sajawat (Groom Makeup): ₹2,000 - ₹15,000
    - Dulhan Sajawat (Bridal Makeup): ₹5,000 - ₹50,000
    - Regular Makeup: ₹500 - ₹3,000
    - Hair Styling: ₹300 - ₹2,000
    - Mehendi: ₹500 - ₹5,000
    - Facial, Cleanup, Bleach
    - Nail Art
    - Party Makeup
    - Saree Draping
  - Portfolio Photos (Before/After)
  - Artist Experience & Certification
  - Home Service Available (Yes/No) + Charges
  - Package Deals (Bridal Package, Party Package)
  - Time Slots Management
  - Products Used (Brands mention)

#### D. TENT HOUSE VENDOR
**Vendor ka kaam:**
- Tent House details add karna:
  - Business Name & Location
  - Tent Types:
    - Shamiana/Tent (Small to Large)
    - AC Tent
    - Pagoda Tent
    - German Tent
    - Canopy
  - Furniture:
    - Chairs (Plastic, Banquet, Crystal)
    - Tables (Round, Rectangle, Cocktail)
    - Sofas, Dias, Stage
  - Catering Equipment:
    - Buffet Setup
    - Water Stations
    - Live Counter Setup
  - Lighting & Decoration
  - Pricing per item or package
  - Setup & Dismantle charges
  - Service Area (Cities covered)

#### E. PHOTOGRAPHY / VIDEOGRAPHY VENDOR
**Vendor ka kaam:**
- Studio details add karna:
  - Photographer/Videographer Name
  - Experience & Portfolio
  - Services:
    - Wedding Photography (Candid, Traditional)
    - Pre-Wedding Shoot
    - Engagement Photography
    - Birthday/Event Coverage
    - Corporate Events
    - Product Photography
    - Drone Photography
  - Packages:
    - Basic: 1 Photographer, 100 edited photos
    - Standard: 2 Photographers, Video, 300 photos
    - Premium: Team of 4, Cinematic Video, Album
    - Luxury: Full team, Drone, Same-day edit
  - Equipment Details (Camera, Lenses, Drones)
  - Delivery Timeline
  - Sample work gallery

#### F. CATERING SERVICE VENDOR
**Vendor ka kaam:**
- Catering business details
- Menu Categories:
  - North Indian, South Indian, Chinese, Continental
  - Live Counters (Dosa, Chaat, Pasta, etc.)
  - Dessert Specials
  - Beverage Stations
- Pricing: Per plate / Per kg / Custom quote
- Minimum/Maximum order quantity
- Service staff included or extra
- Tasting session option
- Equipment provided (plates, cutlery, etc.)

#### G. DJ / MUSIC / ENTERTAINMENT VENDOR
**Vendor ka kaam:**
- DJ/Artist details
- Equipment: Sound system, Lights, LED walls
- Music genres
- Event types handled
- Pricing per hour / per event
- Setup time requirements

**Common Vendor Features (All Types):**
```
┌────────────────────────────────────────────────────────────┐
│  VENDOR DASHBOARD                                         │
├────────────────────────────────────────────────────────────┤
│  📊 Overview:                                              │
│     • Total Bookings: 156                                  │
│     • Pending Requests: 12                                 │
│     • Total Earnings: ₹8,45,000                           │
│     • Platform Commission: ₹84,500 (10%)                  │
│     • Net Earnings: ₹7,60,500                              │
│     • Escrow Balance: ₹1,20,000                            │
│     • Rating: 4.7/5 ⭐                                    │
│                                                            │
│  📋 Menu:                                                  │
│     • Dashboard                                            │
│     • Profile Management (Business Info, Documents)        │
│     • Multi-Branch Management (Add branches)               │
│     • Multiple Hall Management (Add halls)               │
│     • Service Management (Add/Edit/Delete Services)      │
│     • Pricing & Packages                                   │
│     • Dynamic Pricing Rules (Seasonal, Weekend)          │
│     • Availability Calendar                                │
│     • Availability Blocking Engine                         │
│     • Staff Allocation (Assign staff to events)            │
│     • Bookings (New/Confirmed/Completed/Cancelled)       │
│     • Milestone Tracker (Track payment stages)             │
│     • Quote & Negotiation Inbox                          │
│     • Site Visit Requests                                  │
│     • Package Builder (Create combo packages)            │
│     • Customer Reviews & Ratings                           │
│     • Payments & Withdrawals                               │
│     • Auto Settlement Settings                             │
│     • TDS & GST Reports                                    │
│     • Analytics (Daily/Weekly/Monthly Reports)            │
│     • Featured Listing (Buy promotion)                   │
│     • Lead Boost (Buy leads)                             │
│     • Support & Help                                       │
│     • Settings (Notification, Bank Details, Service Area)  │
└────────────────────────────────────────────────────────────┘
```

**Vendor Registration Process:**
1. Sign up with Email/Mobile
2. Business Details fill karna
3. Documents Upload (GST, ID Proof, Business License)
4. Bank Account Details for payouts
5. Admin Approval (24-48 hours)
6. Profile Setup Complete
7. Service Area define karna (Radius/Cities)
8. Services Live

---

### 3.3 USER APP/WEB (Customer)

**User ka kaam:**
- Search & Discover services
- Compare vendors (side-by-side)
- Book services with multi-step payment
- Quote request & negotiation
- Site visit booking
- Package customization
- Budget planning
- Event planner dashboard
- Make payments (escrow protected)
- Track bookings & milestones
- Review & Rate

**User Journey Flow:**

```
┌────────────────────────────────────────────────────────────┐
│  USER APP FLOW                                            │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1. OPEN APP                                              │
│     ↓                                                     │
│  2. SELECT SERVICE CATEGORY                              │
│     ┌─────────┬──────────┬──────────┬──────────┐           │
│     │  Rooms  │  Banquet │  Salon   │  Tent    │           │
│     │ Hotels  │  Halls   │ Makeup   │ House    │           │
│     └─────────┴──────────┴──────────┴──────────┘           │
│     ↓                                                     │
│  3. SEARCH WITH FILTERS                                   │
│     • Location (City/Area/Pincode)                       │
│     • Date & Time                                         │
│     • Budget Range                                        │
│     • Guest Count (for halls)                             │
│     • Rating (4+ stars, etc.)                             │
│     • Amenities/Services filter                           │
│     • Service Area (Near me)                              │
│     ↓                                                     │
│  4. VIEW LISTINGS                                         │
│     • Card View: Photo, Name, Rating, Price, Distance     │
│     • Map View: Pins on map                               │
│     • Sort: Price Low-High, Rating, Distance, Popular   │
│     • Compare: Select 2-3 to compare side-by-side        │
│     ↓                                                     │
│  5. VIEW DETAILS                                          │
│     • Full Description                                    │
│     • All Photos (Gallery)                                │
│     • 360° Virtual Tour                                   │
│     • Amenities List                                      │
│     • Pricing Breakdown (with Dynamic Pricing)           │
│     • Reviews & Ratings                                   │
│     • Location Map                                        │
│     • Vendor Contact (Chat/Call)                          │
│     • Availability Calendar                               │
│     ↓                                                     │
│  6. REQUEST QUOTE / BOOK DIRECT                           │
│     • Request Custom Quote (for large events)             │
│     • Negotiate Price                                     │
│     • OR Select Package & Book                            │
│     ↓                                                     │
│  7. PACKAGE CUSTOMIZATION (Optional)                      │
│     • Hall + Food + Decoration + Photography + DJ        │
│     • System calculates final price                     │
│     ↓                                                     │
│  8. SITE VISIT REQUEST (Optional)                         │
│     • Select date for site visit                        │
│     • Vendor confirms                                     │
│     • Visit completed → Feedback                          │
│     ↓                                                     │
│  9. CHECKOUT & MULTI-STEP PAYMENT                         │
│     • Booking Summary                                     │
│     • Milestone Payment Schedule                        │
│     • Apply Coupon                                        │
│     • Pay First Milestone (Advance)                     │
│     • Payment goes to Escrow Wallet                     │
│     ↓                                                     │
│  10. BOOKING CONFIRMED                                    │
│     • Confirmation SMS/Email/Notification               │
│     • Booking Agreement generated                       │
│     • Milestone tracker activated                       │
│     ↓                                                     │
│  11. EVENT PLANNER DASHBOARD                              │
│     • Track all services (Hall ✓, Photo ✓, Catering ❌) │
│     • Budget tracker (Spent ₹6L, Remaining ₹4L)         │
│     • Milestone payment reminders                       │
│     ↓                                                     │
│  12. MILESTONE PAYMENTS                                   │
│     • Step 2: Menu Finalization → Pay 30%               │
│     • Step 3: Decoration Final → Pay 40%                │
│     • Step 4: Event Complete → Pay 20%                  │
│     • Each payment goes to escrow first                 │
│     • Vendor receives after milestone complete          │
│     ↓                                                     │
│  13. EXPERIENCE & REVIEW                                  │
│     • Rate vendor (1-5 stars)                           │
│     • Write review                                        │
│     • Upload photos                                       │
│     • Report issues                                       │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 4. DETAILED SERVICE SPECIFICATIONS

### 4.1 BANQUET HALL / MARRIAGE HALL BOOKING (Detailed)

**User Search Flow:**
```
User opens app → Selects "Banquet/Marriage Hall"

Step 1: Location Selection
  ├── Current Location auto-detect
  ├── City select (Dropdown)
  ├── Area/Locality search
  └── OR "Near Me" option

Step 2: Event Details
  ├── Event Type: Wedding, Engagement, Birthday, Corporate, etc.
  ├── Date: Calendar picker (Single date / Date range)
  ├── Time: Day event / Evening event / Full day
  └── Guest Count: Slider (50 - 5000 guests)

Step 3: Food Preference
  ├── Veg Only
  ├── Non-Veg
  ├── Jain Food
  ├── Mix (Veg + Non-Veg)
  └── Outside Catering Allowed (Yes/No)

Step 4: Budget Range
  ├── Per Plate: ₹200 - ₹5000+
  ├── Total Budget: ₹50,000 - ₹50,00,000+
  └── Hall Rent Only: ₹10,000 - ₹5,00,000+

Step 5: Additional Filters
  ├── Hall Type: AC / Non-AC / Lawn / Poolside / Terrace
  ├── Parking: Yes/No (Capacity)
  ├── Rooms Available: Yes/No (For guests to stay)
  ├── Decoration Included: Yes/No
  ├── Alcohol Allowed: Yes/No
  ├── Music/DJ Allowed: Yes/No
  ├── Rating: 3+/4+/4.5+ stars
  └── Distance: Within 5km/10km/20km

Step 6: Results Display
  ├── Card View: Photo, Name, Rating, Price, Distance
  ├── Map View: Pins on map
  ├── Sort: Price Low-High, Rating, Distance, Popular
  └── Compare: Select 2-3 halls to compare side-by-side
```

**Hall Detail Page:**
```
┌────────────────────────────────────────────────────────────┐
│  📸 PHOTO GALLERY (Swipeable)                             │
│     • Main Hall Photos (10-20 photos)                     │
│     • 360° Virtual Tour (if available)                    │
│     • Video Walkthrough                                   │
│                                                            │
│  🏛️ HALL NAME & RATING                                    │
│     ⭐ 4.5 (234 Reviews)                                  │
│     📍 Location: Sector 18, Noida (2.5 km away)           │
│     🏢 Branches: 3 branches available                     │
│                                                            │
│  💰 PRICING (Dynamic Pricing Applied)                     │
│     • Per Plate (Veg): ₹800 (Base: ₹700, Weekend +₹100)  │
│     • Per Plate (Non-Veg): ₹1,000                         │
│     • Hall Rent: ₹25,000 (if outside catering)            │
│     • Full Package: ₹1,50,000 (100 guests, Veg, Decor)    │
│     • [View Price Breakdown] button                       │
│                                                            │
│  📋 HALL DETAILS                                          │
│     • Capacity: 200-500 guests                            │
│     • Hall Type: AC Banquet Hall                          │
│     • Size: 5,000 sq ft                                   │
│     • Parking: 50 cars                                    │
│     • Rooms: 10 rooms available for guests                │
│     • Multiple Halls: Hall A, Hall B, Hall C              │
│                                                            │
│  🍽️ FOOD MENU (Sample)                                    │
│     Veg Starters: 8 items                                 │
│     Veg Main Course: 12 items                             │
│     Desserts: 5 items                                     │
│     Live Counter: 2 (Dosa, Chaat)                         │
│     [View Full Menu] button                               │
│                                                            │
│  🎨 DECORATION OPTIONS                                    │
│     • Basic: ₹15,000 (Flower, drapes)                     │
│     • Premium: ₹35,000 (Theme based, lighting)            │
│     • Luxury: ₹75,000 (Imported flowers, LED, stage)      │
│                                                            │
│  ✅ AMENITIES                                             │
│     [✓] AC & Power Backup                                 │
│     [✓] Bridal Room                                       │
│     [✓] DJ/Music System                                   │
│     [✓] Valet Parking                                     │
│     [✓] Wheelchair Accessible                             │
│     [✓] Changing Rooms (2)                                │
│                                                            │
│  📅 AVAILABILITY CALENDAR                                 │
│     [Green: Available] [Red: Booked] [Yellow: Pending]     │
│     • Click date to see time slots                        │
│                                                            │
│  💬 REVIEWS (234)                                         │
│     ⭐⭐⭐⭐⭐ "Excellent service, food was amazing!"         │
│     ⭐⭐⭐⭐ "Good hall but parking was crowded"            │
│     [View All Reviews]                                    │
│                                                            │
│  📞 CONTACT VENDOR                                        │
│     [💬 Chat Now]  [📞 Call Now]  [📍 Get Directions]     │
│     [🏠 Request Site Visit]                               │
│                                                            │
│  🛒 [REQUEST QUOTE]  [BOOK NOW] Buttons                   │
└────────────────────────────────────────────────────────────┘
```

---

### 4.2 ROOM/HOTEL BOOKING (OYO Style)

**User Search:**
```
• Location: City/Area/Hotel Name
• Check-in Date & Time
• Check-out Date & Time
• Number of Guests & Rooms
• Filters:
  - Price Range
  - Star Rating
  - Amenities (AC, WiFi, Breakfast, Parking, Pool, Gym)
  - Property Type (Hotel, Resort, PG, Guest House)
  - Couple Friendly (Yes/No)
  - Local ID Accepted (Yes/No)
```

**Hotel Detail Page:**
```
• Photo Gallery (Room photos, common areas)
• Hotel Name, Rating, Reviews count
• Address with Map
• Price per night (with dynamic pricing breakdown)
• Room Types:
  - Single Room: ₹999/night (Weekend: ₹1,299)
  - Double Room: ₹1,499/night
  - Deluxe Room: ₹2,499/night
  - Suite: ₹4,999/night
• Amenities List with icons
• House Rules (Check-in: 12 PM, Check-out: 11 AM)
• Cancellation Policy
• Nearby Landmarks
• Similar Properties
• Compare button
```

---

### 4.3 SALON / MAKEUP ARTIST BOOKING

**User Search:**
```
• Location
• Service Type: Dulha Sajawat / Dulhan Sajawat / Regular Makeup / etc.
• Date & Time Slot
• Budget Range
• Gender Preference (Male/Female artist)
• Home Service Required (Yes/No)
```

**Artist Detail Page:**
```
• Portfolio Photos (Before/After)
• Artist Name & Experience (5 years)
• Rating & Reviews
• Services & Pricing:
  - Bridal Makeup: ₹15,000 (HD/Airbrush)
  - Party Makeup: ₹3,000
  - Dulha Makeup: ₹5,000
  - Hair Styling: ₹1,500
• Products Used (MAC, Huda Beauty, etc.)
• Availability Calendar
• Staff allocation visible (Senior artist / Junior)
• Book Appointment Button
```

---

### 4.4 TENT HOUSE BOOKING

**User Search:**
```
• Location
• Event Type & Date
• Tent Size Required (Small/Medium/Large)
• Guest Count
• Items Needed:
  - Tent/Shamiana
  - Chairs & Tables
  - Stage/Dias
  - Lighting
  - Catering Setup
```

---

### 4.5 PHOTOGRAPHY / VIDEOGRAPHY BOOKING

**User Search:**
```
• Location
• Event Type: Wedding / Pre-Wedding / Birthday / Corporate
• Date & Duration
• Budget Range
• Package Type: Basic/Standard/Premium/Luxury
• Style: Candid / Traditional / Cinematic
```

---

## 5. MULTI-STEP BOOKING & PAYMENT FLOW (MODULE 1)

### 5.1 Concept

Banquet Hall, Marriage Hall, Tent House, Catering, Photography jaise bade services mein **ek saath full payment** risky hai. Isliye **Multi-Step Payment System** implement kiya gaya hai jisme total amount ko **milestones** mein divide kiya jata hai.

### 5.2 How It Works (Real Example)

```
┌────────────────────────────────────────────────────────────┐
│  MULTI-STEP PAYMENT FLOW                                  │
│  Example: Banquet Hall Booking - Total ₹2,00,000         │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  STEP 1: BOOKING CONFIRMATION (10%)                       │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User Pays: ₹20,000 (10% of ₹2,00,000)             │   │
│  │  Admin Commission (10%): ₹2,000                   │   │
│  │  Vendor Receives: ₹18,000                         │   │
│  │  Status: BOOKING CONFIRMED                        │   │
│  │  Escrow Status: ₹20,000 held in escrow             │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 2: EVENT PREPARATION (30%)                         │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User Pays: ₹60,000 (30% of ₹2,00,000)             │   │
│  │  Admin Commission (10%): ₹6,000                    │   │
│  │  Vendor Receives: ₹54,000                          │   │
│  │  Status: PREPARATION IN PROGRESS                   │   │
│  │  Escrow Status: ₹80,000 total held                │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 3: BEFORE EVENT (40%)                                │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User Pays: ₹80,000 (40% of ₹2,00,000)             │   │
│  │  Admin Commission (10%): ₹8,000                    │   │
│  │  Vendor Receives: ₹72,000                          │   │
│  │  Status: READY FOR EVENT                           │   │
│  │  Escrow Status: ₹1,60,000 total held               │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 4: EVENT COMPLETED (20%)                             │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User Pays: ₹40,000 (20% of ₹2,00,000)             │   │
│  │  Admin Commission (10%): ₹4,000                    │   │
│  │  Vendor Receives: ₹36,000                          │   │
│  │  Status: EVENT COMPLETED ✅                        │   │
│  │  Escrow Status: ₹2,00,000 released fully            │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━   │
│  TOTAL SUMMARY:                                            │
│  • User Paid: ₹2,00,000                                    │
│  • Admin Commission (10%): ₹20,000                         │
│  • Vendor Received: ₹1,80,000                              │
│  • All payments via Escrow Wallet                         │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 5.3 Payment Schedule Configuration (Vendor Side)

Vendor apne hisab se payment schedule set kar sakta hai:

```
Vendor Dashboard → Payment Settings:

Default Schedule (System Recommended):
┌─────────────────┬─────────┬────────────────────────────┐
│ Milestone       │ Percent │ Trigger Condition          │
├─────────────────┼─────────┼────────────────────────────┤
│ Booking Advance │ 10%     │ Booking Confirmed          │
│ Preparation     │ 30%     │ 15 days before event       │
│ Pre-Event       │ 40%     │ 3 days before event        │
│ Post-Event      │ 20%     │ Event completed + 24hrs   │
└─────────────────┴─────────┴────────────────────────────┘

Custom Schedule (Vendor can modify):
┌─────────────────┬─────────┬────────────────────────────┐
│ Milestone       │ Percent │ Trigger Condition          │
├─────────────────┼─────────┼────────────────────────────┤
│ Booking Advance │ 25%     │ Booking Confirmed          │
│ Pre-Event       │ 50%     │ 7 days before event        │
│ Post-Event      │ 25%     │ Event completed           │
└─────────────────┴─────────┴────────────────────────────┘

Minimum Advance: 10% (System enforced)
```

### 5.4 User Notification Flow

```
📱 SMS/Email/Notification Timeline:

Day 0:    "Booking Confirmed! Pay ₹20,000 advance to secure your date."
Day -15:  "Reminder: ₹60,000 payment due in 3 days for event preparation."
Day -3:   "Reminder: ₹80,000 final pre-event payment due tomorrow."
Day +1:   "Event completed! ₹40,000 balance payment due within 24 hours."
Day +2:   "Payment complete! Please rate your experience."
```

### 5.5 Late Payment Penalty

```
If user milestone payment late karta hai:

Grace Period: 24 hours
After 24 hours:
  • Daily penalty: 0.5% of due amount
  • After 7 days: Vendor can cancel booking (forfeiture applies)
  • After 15 days: Auto cancellation, advance forfeited

Example: ₹60,000 due, paid after 3 days
  • Penalty: ₹60,000 × 0.5% × 3 = ₹900
  • Total to pay: ₹60,900
```

---

## 6. MILESTONE BASED BOOKING SYSTEM (MODULE 2)

### 6.1 Concept

Har service type ke liye **different milestones** hote hain. Ye milestones **workflow stages** hain jo booking ko track karte hain.

### 6.2 Service-Specific Milestone Workflows

#### A. BANQUET HALL MILESTONES

```
┌────────────────────────────────────────────────────────────┐
│  BANQUET HALL MILESTONE WORKFLOW                          │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1️⃣ INQUIRY                                               │
│     ├── User sends inquiry                                  │
│     ├── Vendor responds with quote/options                │
│     └── Status: INQUIRY RECEIVED                           │
│                            ↓                               │
│  2️⃣ SITE VISIT (Optional but Recommended)                 │
│     ├── User requests site visit                          │
│     ├── Vendor confirms date/time                         │
│     ├── Visit completed                                    │
│     └── Status: SITE VISIT DONE                          │
│                            ↓                               │
│  3️⃣ QUOTE & NEGOTIATION                                   │
│     ├── Vendor sends quote                                │
│     ├── User negotiates (if needed)                       │
│     ├── Final price agreed                                  │
│     └── Status: QUOTE FINALIZED                          │
│                            ↓                               │
│  4️⃣ BOOKING ADVANCE (10% Payment)                         │
│     ├── User pays advance                                 │
│     ├── Payment held in escrow                            │
│     ├── Booking confirmed                                  │
│     └── Status: BOOKING CONFIRMED ✅                      │
│                            ↓                               │
│  5️⃣ MENU FINALIZATION                                       │
│     ├── User selects food menu                            │
│     ├── Vendor confirms menu availability                 │
│     ├── Menu locked in system                             │
│     └── Status: MENU FINALIZED                           │
│                            ↓                               │
│  6️⃣ DECORATION FINALIZATION                                 │
│     ├── User selects decoration theme                     │
│     ├── Vendor shows mockup/design                        │
│     ├── Decoration approved                                 │
│     └── Status: DECORATION FINALIZED                     │
│                            ↓                               │
│  7️⃣ PRE-EVENT PAYMENT (40% Payment)                       │
│     ├── User pays 40% before event                        │
│     ├── Vendor starts preparation                         │
│     └── Status: PREPARATION COMPLETE                      │
│                            ↓                               │
│  8️⃣ EVENT DAY                                               │
│     ├── Vendor delivers service                           │
│     ├── User confirms service delivered                   │
│     └── Status: EVENT COMPLETED ✅                        │
│                            ↓                               │
│  9️⃣ FINAL PAYMENT (20% Balance)                           │
│     ├── User pays balance                                 │
│     ├── Vendor receives full payment                      │
│     └── Status: PAYMENT COMPLETE ✅                        │
│                            ↓                               │
│  🔟 REVIEW & RATING                                         │
│     ├── User rates experience                             │
│     ├── Vendor responds (optional)                        │
│     └── Status: BOOKING CLOSED ✅                         │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

#### B. PHOTOGRAPHY MILESTONES

```
┌────────────────────────────────────────────────────────────┐
│  PHOTOGRAPHY MILESTONE WORKFLOW                           │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1️⃣ INQUIRY                                               │
│  2️⃣ PACKAGE SELECTION                                     │
│  3️⃣ BOOKING ADVANCE (30%)                               │
│  4️⃣ PRE-WEDDING SHOOT (if included)                     │
│  5️⃣ EVENT COVERAGE (Wedding Day)                        │
│  6️⃣ RAW FOOTAGE DELIVERY                                  │
│  7️⃣ EDITING PHASE (30% Payment)                         │
│  8️⃣ ALBUM/VIDEO DELIVERY                                  │
│  9️⃣ FINAL PAYMENT (40% Balance)                         │
│  🔟 REVIEW & RATING                                         │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

#### C. TENT HOUSE MILESTONES

```
┌────────────────────────────────────────────────────────────┐
│  TENT HOUSE MILESTONE WORKFLOW                            │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1️⃣ INQUIRY                                               │
│  2️⃣ SITE VISIT (Measure area)                           │
│  3️⃣ QUOTE FINALIZATION                                    │
│  4️⃣ BOOKING ADVANCE (30%)                               │
│  5️⃣ MATERIAL PREPARATION                                  │
│  6️⃣ SETUP DAY (40% Payment)                             │
│  7️⃣ EVENT DAY                                             │
│  8️⃣ DISMANTLE (30% Balance)                             │
│  9️⃣ REVIEW & RATING                                       │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

#### D. SALON/MAKEUP MILESTONES

```
┌────────────────────────────────────────────────────────────┐
│  SALON/MAKEUP MILESTONE WORKFLOW                          │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1️⃣ INQUIRY                                               │
│  2️⃣ SERVICE SELECTION                                     │
│  3️⃣ TRIAL SESSION (Optional - 50% of service cost)     │
│  4️⃣ BOOKING CONFIRMATION (Full Payment)                  │
│  5️⃣ SERVICE DAY                                           │
│  6️⃣ REVIEW & RATING                                       │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 6.3 Milestone Tracker (User View)

```
┌────────────────────────────────────────────────────────────┐
│  MILESTONE TRACKER - Booking #BK12345                     │
│  ABC Banquet Hall - Wedding - 15 Dec 2026                 │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  ✅ 1. Inquiry Received (2 Nov 2026)                     │
│  ✅ 2. Site Visit Done (5 Nov 2026)                        │
│  ✅ 3. Quote Finalized (₹2,00,000) (8 Nov 2026)          │
│  ✅ 4. Booking Advance Paid (₹20,000) (10 Nov 2026)      │
│  ⏳ 5. Menu Finalization (Due: 20 Nov 2026)              │
│  ⏳ 6. Decoration Finalization (Due: 25 Nov 2026)        │
│  ⏳ 7. Pre-Event Payment (₹80,000) (Due: 10 Dec 2026)  │
│  ⏳ 8. Event Day (15 Dec 2026)                            │
│  ⏳ 9. Final Payment (₹40,000)                           │
│  ⏳ 10. Review & Rating                                    │
│                                                            │
│  [📋 View Details]  [💬 Chat with Vendor]  [📞 Call]      │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 7. QUOTE & NEGOTIATION SYSTEM (MODULE 3)

### 7.1 Concept

Banquet industry mein **fixed price kam hota hai**. Har event alag hota hai - guest count, menu, decoration sab alag. Isliye **Quote & Negotiation System** bahut important hai.

### 7.2 How It Works

```
┌────────────────────────────────────────────────────────────┐
│  QUOTE & NEGOTIATION FLOW                                 │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  STEP 1: USER SENDS INQUIRY                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User: "Wedding, 200 guests, 15 Dec 2026"          │   │
│  │  Requirements:                                     │   │
│  │  • Veg + Non-Veg menu                             │   │
│  │  • Flower decoration                              │   │
│  │  • DJ + Sound system                              │   │
│  │  • Budget: ₹1,50,000                              │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 2: VENDOR SENDS QUOTE                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Vendor Quote: ₹1,80,000                           │   │
│  │  Breakdown:                                        │   │
│  │  • Hall Rent: ₹30,000                             │   │
│  │  • Food (200 × ₹600): ₹1,20,000                   │   │
│  │  • Decoration: ₹20,000                            │   │
│  │  • DJ: ₹10,000                                    │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 3: USER NEGOTIATES                                  │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User Counter Offer: ₹1,60,000                       │   │
│  │  Message: "Budget tight hai, ₹1,60,000 mein        │   │
│  │           kar sakte hain?"                          │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 4: VENDOR COUNTER OFFER                             │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Vendor: "₹1,70,000 final price"                     │   │
│  │  Modified:                                         │   │
│  │  • Hall Rent: ₹25,000 (discount ₹5,000)           │   │
│  │  • Food: ₹1,20,000                                 │   │
│  │  • Decoration: ₹15,000 (basic instead of premium) │   │
│  │  • DJ: ₹10,000                                     │   │
│  │  Valid for: 48 hours                               │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 5: USER ACCEPTS                                     │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User: ACCEPTED ✅                                   │   │
│  │  Final Price: ₹1,70,000                            │   │
│  │  Proceed to Booking & Payment                       │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 7.3 Negotiation Rules

```
┌────────────────────────────────────────────────────────────┐
│  NEGOTIATION RULES                                        │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  • Maximum 3 counter offers per side (total 6 rounds)    │
│  • Quote valid for 48 hours (auto-expire)                 │
│  • Minimum acceptable price: Vendor can set floor price   │
│  • If no agreement: System suggests similar vendors       │
│  • Negotiation history saved for reference                │
│  • Admin can view all negotiations for dispute           │
│                                                            │
│  Counter Offer Limits:                                     │
│  • User can request max 30% discount from first quote     │
│  • Vendor can increase price max 10% from first quote     │
│  • System shows "Fair Price" indicator                    │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 7.4 Vendor Quote Builder

```
Vendor Dashboard → Create Quote:

┌────────────────────────────────────────────────────────────┐
│  QUOTE BUILDER                                            │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Event Type: [Wedding ▼]                                  │
│  Date: [15 Dec 2026]                                       │
│  Guest Count: [200]                                        │
│                                                            │
│  SERVICES:                                                 │
│  ┌────────────────────────────────────────────────────┐   │
│  │ ☑ Hall Rent                    ₹30,000             │   │
│  │ ☑ Food (Veg + Non-Veg)       ₹1,20,000             │   │
│  │   ├─ Per Plate: ₹600                               │   │
│  │ ☑ Decoration (Premium)          ₹20,000             │   │
│  │ ☑ DJ + Sound System             ₹10,000             │   │
│  │ ☐ Photography (Optional)        ₹25,000             │   │
│  │ ☐ Rooms for Guests (10 rooms)   ₹15,000             │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  SUBTOTAL: ₹1,80,000                                       │
│  Discount: [-₹10,000]                                      │
│  PLATFORM FEE (10%): ₹18,000                             │
│  ─────────────────────────────────────────                 │
│  TOTAL QUOTE: ₹1,88,000                                    │
│  (User will see: ₹1,80,000 + Platform fee ₹18,000 = ₹1,98,000)│
│                                                            │
│  [💾 Save Draft]  [📤 Send Quote]                          │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 8. SITE VISIT MANAGEMENT (MODULE 4)

### 8.1 Concept

Banquet Hall booking ke liye **site visit mandatory** hota hai. User hall dekhna chahta hai, capacity check karna chahta hai, parking dekhna chahta hai. Isliye dedicated **Site Visit Management System** chahiye.

### 8.2 Site Visit Flow

```
┌────────────────────────────────────────────────────────────┐
│  SITE VISIT MANAGEMENT FLOW                               │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  STEP 1: USER REQUESTS SITE VISIT                         │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User clicks "Request Site Visit" on hall page     │   │
│  │  Selects preferred dates (3 options):               │   │
│  │  • Option 1: 5 Nov 2026, 11:00 AM                 │   │
│  │  • Option 2: 6 Nov 2026, 2:00 PM                  │   │
│  │  • Option 3: 7 Nov 2026, 10:00 AM                 │   │
│  │  Guest Count: 200                                   │   │
│  │  Special Requests: "Parking capacity check karna"  │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 2: VENDOR CONFIRMS                                  │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Vendor selects: 5 Nov 2026, 11:00 AM               │   │
│  │  Contact Person: Mr. Sharma (Manager)             │   │
│  │  Phone: +91 98765 43210                             │   │
│  │  Instructions: "Main gate se enter, left side"    │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 3: REMINDERS                                        │
│  ┌────────────────────────────────────────────────────┐   │
│  │  24 hours before: SMS reminder                       │   │
│  │  2 hours before: Push notification                   │   │
│  │  "Your site visit is at 11:00 AM today"             │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 4: SITE VISIT COMPLETED                             │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Vendor marks: "Visit Completed"                    │   │
│  │  User receives: "Site visit done! Rate your visit"│   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 5: USER FEEDBACK                                    │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User feedback:                                     │   │
│  │  • Hall Size: ⭐⭐⭐⭐⭐                               │   │
│  │  • Cleanliness: ⭐⭐⭐⭐                               │   │
│  │  • Parking: ⭐⭐⭐⭐⭐                               │   │
│  │  • Staff Behavior: ⭐⭐⭐⭐⭐                          │   │
│  │  • Comment: "Hall achha hai, final karna hai"       │   │
│  │  • Interested: YES / NO / MAYBE                   │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 6: FOLLOW-UP                                        │
│  ┌────────────────────────────────────────────────────┐   │
│  │  If Interested = YES:                               │   │
│  │  Vendor sends quote within 24 hours                 │   │
│  │                                                      │   │
│  │  If Interested = NO:                                │   │
│  │  System suggests similar halls                    │   │
│  │                                                      │   │
│  │  If Interested = MAYBE:                             │   │
│  │  Reminder after 3 days                              │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 8.3 Site Visit Features

```
┌────────────────────────────────────────────────────────────┐
│  SITE VISIT FEATURES                                      │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  For User:                                                 │
│  • Request visit with 3 preferred time slots              │
│  • Add special requests/questions                         │
│  • Get directions (Google Maps integration)              │
│  • Upload photos during visit (optional)                  │
│  • Rate visit experience                                  │
│  • Compare multiple hall visits                           │
│                                                            │
│  For Vendor:                                               │
│  • Accept/Reject/Reschedule visit requests               │
│  • Assign staff for site visit                          │
│  • Mark visit as completed                                │
│  • View user feedback                                     │
│  • Track conversion rate (visit → booking)               │
│                                                            │
│  For Admin:                                                │
│  • Monitor all site visits                                │
│  • Track no-shows                                         │
│  • Generate reports (visit to booking ratio)            │
│                                                            │
│  Site Visit Limits:                                        │
│  • Free user: 3 site visits per month                     │
│  • Premium user: Unlimited site visits                    │
│  • Vendor: Can set max visits per day (default 5)        │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 9. AVAILABILITY BLOCKING ENGINE (MODULE 5)

### 9.1 Concept

Jab ek **Banquet Hall book hota hai**, toh automatically usi din **Decoration, Catering, Photography, DJ** sab bhi block ho jana chahiye. **Double booking nahi honi chahiye.**

### 9.2 How It Works

```
┌────────────────────────────────────────────────────────────┐
│  AVAILABILITY BLOCKING ENGINE                             │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  SCENARIO: User books ABC Banquet Hall for 15 Dec 2026   │
│                                                            │
│  BEFORE BOOKING:                                           │
│  ┌────────────────────────────────────────────────────┐   │
│  │  15 Dec 2026 Status:                                │   │
│  │  • Hall A: Available ✅                             │   │
│  │  • Hall B: Available ✅                             │   │
│  │  • Decoration Team 1: Available ✅                │   │
│  │  • Decoration Team 2: Available ✅                │   │
│  │  • Catering: Available ✅                           │   │
│  │  • Photography: Available ✅                        │   │
│  │  • DJ: Available ✅                                 │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  USER BOOKS: Hall A + Decoration + Catering + DJ         │
│                            ↓                               │
│  AFTER BOOKING:                                            │
│  ┌────────────────────────────────────────────────────┐   │
│  │  15 Dec 2026 Status:                                │   │
│  │  • Hall A: BLOCKED ❌ (Booked by User)              │   │
│  │  • Hall B: Available ✅                             │   │
│  │  • Decoration Team 1: BLOCKED ❌ (Assigned to Hall A)│  │
│  │  • Decoration Team 2: Available ✅                  │   │
│  │  • Catering: BLOCKED ❌ (Assigned to Hall A)      │   │
│  │  • Photography: Available ✅ (Not booked)           │   │
│  │  • DJ: BLOCKED ❌ (Assigned to Hall A)              │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  NEXT USER SEARCHES:                                       │
│  "15 Dec 2026, Banquet Hall"                              │
│  → System shows: Hall B only (Hall A blocked)             │
│  → System shows: Decoration Team 2 only                   │
│  → System shows: Photography available                    │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 9.3 Blocking Rules

```
┌────────────────────────────────────────────────────────────┐
│  BLOCKING RULES                                           │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1. HALL BLOCKING:                                         │
│     • Full day block (if event is full day)               │
│     • Half day block (if morning or evening event)        │
│     • Buffer time: 2 hours before and after event         │
│                                                            │
│  2. STAFF BLOCKING:                                        │
│     • Decoration team assigned → Blocked for that date    │
│     • Catering staff assigned → Blocked                   │
│     • DJ assigned → Blocked                               │
│     • Photographer assigned → Blocked                     │
│                                                            │
│  3. EQUIPMENT BLOCKING:                                  │
│     • Tent items assigned → Blocked                       │
│     • Sound system assigned → Blocked                     │
│     • Lighting equipment assigned → Blocked               │
│                                                            │
│  4. CROSS-VENDOR BLOCKING:                               │
│     • If user books Hall from Vendor A                    │
│     • And Decoration from Vendor B                        │
│     • System blocks both vendors' resources               │
│                                                            │
│  5. AUTO-RELEASE:                                          │
│     • If booking cancelled → Auto release all blocks      │
│     • If payment not received in 24hrs → Auto release     │
│                                                            │
│  6. WAITLIST:                                              │
│     • If hall blocked, user can join waitlist             │
│     • If cancellation → Waitlist user gets priority       │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 9.4 Availability Calendar (Vendor View)

```
┌────────────────────────────────────────────────────────────┐
│  AVAILABILITY CALENDAR - ABC Banquet Hall                  │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  December 2026                                             │
│  ┌────┬────┬────┬────┬────┬────┬────┐                    │
│  │ Sun│ Mon│ Tue│ Wed│ Thu│ Fri│ Sat│                    │
│  ├────┼────┼────┼────┼────┼────┼────┤                    │
│  │    │    │  1 │  2 │  3 │  4 │  5 │                    │
│  │    │    │ 🟢 │ 🟢 │ 🟢 │ 🟢 │ 🟡 │                    │
│  ├────┼────┼────┼────┼────┼────┼────┤                    │
│  │  6 │  7 │  8 │  9 │ 10 │ 11 │ 12 │                    │
│  │ 🟢 │ 🟢 │ 🟢 │ 🔴 │ 🟢 │ 🟢 │ 🟡 │                    │
│  ├────┼────┼────┼────┼────┼────┼────┤                    │
│  │ 13 │ 14 │ 15 │ 16 │ 17 │ 18 │ 19 │                    │
│  │ 🟢 │ 🟢 │ 🔴 │ 🟢 │ 🟢 │ 🟢 │ 🟡 │                    │
│  ├────┼────┼────┼────┼────┼────┼────┤                    │
│  │ 20 │ 21 │ 22 │ 23 │ 24 │ 25 │ 26 │                    │
│  │ 🟢 │ 🟢 │ 🟢 │ 🟢 │ 🔴 │ 🟢 │ 🟡 │                    │
│  ├────┼────┼────┼────┼────┼────┼────┤                    │
│  │ 27 │ 28 │ 29 │ 30 │ 31 │    │    │                    │
│  │ 🟢 │ 🟢 │ 🟢 │ 🟢 │ 🟢 │    │    │                    │
│  └────┴────┴────┴────┴────┴────┴────┘                    │
│                                                            │
│  🟢 Available    🔴 Booked    🟡 Pending                   │
│                                                            │
│  Click on date to see:                                     │
│  • Hall availability (A/B/C)                              │
│  • Staff availability                                     │
│  • Equipment availability                                 │
│                                                            │
│  [📅 Bulk Block Dates]  [📤 Export Calendar]             │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 10. PACKAGE CUSTOMIZATION BUILDER (MODULE 6)

### 10.1 Concept

User ek jagah se **Hall + Food + Decoration + Photography + DJ** sab book karna chahta hai. System ek **combined package** banata hai aur **final price calculate** karta hai.

### 10.2 How It Works

```
┌────────────────────────────────────────────────────────────┐
│  PACKAGE CUSTOMIZATION BUILDER                            │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  STEP 1: SELECT BASE SERVICE                              │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Base Service: ABC Banquet Hall                    │   │
│  │  Date: 15 Dec 2026                                 │   │
│  │  Guests: 200                                       │   │
│  │  Base Price: ₹30,000 (Hall Rent)                   │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 2: ADD FOOD                                         │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ☑ Food & Catering                                   │   │
│  │  Menu Type: [Veg + Non-Veg ▼]                      │   │
│  │  Per Plate: ₹600                                   │   │
│  │  Total: 200 × ₹600 = ₹1,20,000                     │   │
│  │  [✏ Customize Menu]                                │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 3: ADD DECORATION                                   │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ☑ Decoration                                        │   │
│  │  Theme: [Premium ▼]                                │   │
│  │  Price: ₹35,000                                    │   │
│  │  Includes: Flower, Lighting, Stage, Drapes        │   │
│  │  [✏ Customize Decoration]                          │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 4: ADD PHOTOGRAPHY                                  │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ☑ Photography                                     │   │
│  │  Package: [Standard ▼]                             │   │
│  │  Price: ₹30,000                                    │   │
│  │  Includes: 2 Photographers, Video, 300 Photos     │   │
│  │  [✏ View Portfolio]                                │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 5: ADD DJ/MUSIC                                     │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ☑ DJ + Sound System                               │   │
│  │  Package: [Premium ▼]                              │   │
│  │  Price: ₹15,000                                    │   │
│  │  Includes: DJ, 2 Speakers, 2 Lights, Mic          │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 6: ADD MORE SERVICES                                │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ☐ Makeup Artist                                   │   │
│  │  ☐ Tent House                                      │   │
│  │  ☐ Transportation                                 │   │
│  │  ☐ Security                                        │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 7: FINAL PACKAGE SUMMARY                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │  PACKAGE SUMMARY                                   │   │
│  │  ─────────────────────────────────────────         │   │
│  │  Hall Rent:                    ₹30,000             │   │
│  │  Food & Catering:              ₹1,20,000           │   │
│  │  Decoration:                   ₹35,000             │   │
│  │  Photography:                  ₹30,000             │   │
│  │  DJ + Sound:                   ₹15,000             │   │
│  │  ─────────────────────────────────────────         │   │
│  │  Subtotal:                     ₹2,30,000           │   │
│  │  Package Discount (5%):         -₹11,500           │   │
│  │  Platform Fee (10%):            ₹22,850           │   │
│  │  ─────────────────────────────────────────         │   │
│  │  TOTAL PACKAGE PRICE:          ₹2,41,350           │   │
│  │                                                      │   │
│  │  You Save: ₹11,500 (Package discount)              │   │
│  │                                                      │   │
│  │  [💾 Save Package]  [🛒 Book Now]                    │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 10.3 Package Discount Rules

```
┌────────────────────────────────────────────────────────────┐
│  PACKAGE DISCOUNT RULES                                   │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  • 2 Services: 3% discount                                │
│  • 3 Services: 5% discount                                │
│  • 4+ Services: 8% discount                             │
│  • All from same vendor: Extra 2% discount                │
│  • Combo deals: Hall + Food = 10% off on decoration      │
│                                                            │
│  Vendor can create pre-built packages:                    │
│  • "Wedding Basic" - Hall + Food + Decoration            │
│  • "Wedding Premium" - Hall + Food + Decoration + Photo   │
│  • "Wedding Luxury" - All services included               │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 11. VENDOR SERVICE AREA SYSTEM (MODULE 7)

### 11.1 Concept

Vendor batata hai ki woh **kitne area** mein service de sakta hai. Uske basis par user ko results dikhaye jate hain.

### 11.2 Service Area Configuration

```
┌────────────────────────────────────────────────────────────┐
│  VENDOR SERVICE AREA CONFIGURATION                        │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Vendor: ABC Tent House, Patna                            │
│                                                            │
│  Service Area Type:                                        │
│  ○ Fixed Radius (km)                                     │
│  ● Multiple Cities                                        │
│  ○ Entire State                                           │
│  ○ Pan India                                              │
│                                                            │
│  Selected: Multiple Cities                                │
│                                                            │
│  Cities Covered:                                           │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ☑ Patna (Base City)                               │   │
│  │  ☑ Gaya                                            │   │
│  │  ☑ Muzaffarpur                                     │   │
│  │  ☑ Bhagalpur                                       │   │
│  │  ☑ Darbhanga                                       │   │
│  │  ☐ Ranchi (Add +₹2,000 travel)                    │   │
│  │  ☐ Varanasi (Add +₹3,000 travel)                  │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Travel Charges:                                           │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Within 10 km:     FREE                            │   │
│  │  10-30 km:         ₹500                            │   │
│  │  30-50 km:         ₹1,000                          │   │
│  │  50-100 km:        ₹2,000                          │   │
│  │  100+ km:          ₹5,000 + ₹10/km extra           │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Auto-calculate travel charges in quote                   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 11.3 User Search with Service Area

```
User searches: "Tent House in Gaya"

System shows vendors jo Gaya mein service dete hain:
┌────────────────────────────────────────────────────────────┐
│  Results for "Tent House in Gaya"                         │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1. ABC Tent House (Patna) ⭐ 4.5                        │
│     Distance: 120 km from Gaya                            │
│     Base Price: ₹50,000                                    │
│     Travel Charges: ₹5,000 + ₹200 (20km extra) = ₹5,200 │
│     Total: ₹55,200                                        │
│     [View Details]                                         │
│                                                            │
│  2. XYZ Tent House (Gaya) ⭐ 4.2                          │
│     Distance: 5 km from Gaya                                │
│     Base Price: ₹45,000                                    │
│     Travel Charges: FREE                                  │
│     Total: ₹45,000                                        │
│     [View Details]                                         │
│                                                            │
│  [🔃 Sort by: Price | Rating | Distance]                 │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 12. DYNAMIC PRICING ENGINE (MODULE 8)

### 12.1 Concept

Price **automatically change** hota hai based on:
- Season (Wedding season, festivals)
- Day of week (Weekend vs Weekday)
- Demand (High demand = Higher price)
- Advance booking (Early bird discount)
- Last minute (Urgency premium)

### 12.2 Dynamic Pricing Rules

```
┌────────────────────────────────────────────────────────────┐
│  DYNAMIC PRICING RULES                                    │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1. SEASONAL PRICING:                                      │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Season          │ Multiplier │ Example (Base ₹1L) │   │
│  ├──────────────────┼────────────┼──────────────────────┤   │
│  │  Off Season      │ 0.8x       │ ₹80,000            │   │
│  │  Normal          │ 1.0x       │ ₹1,00,000          │   │
│  │  Wedding Season  │ 1.5x       │ ₹1,50,000          │   │
│  │  Festival        │ 1.3x       │ ₹1,30,000          │   │
│  │  New Year Eve    │ 2.0x       │ ₹2,00,000          │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  2. DAY OF WEEK PRICING:                                   │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Day             │ Multiplier │ Example (Base ₹1L) │   │
│  ├──────────────────┼────────────┼──────────────────────┤   │
│  │  Monday          │ 0.8x       │ ₹80,000            │   │
│  │  Tuesday-Friday  │ 0.9x       │ ₹90,000            │   │
│  │  Saturday        │ 1.2x       │ ₹1,20,000          │   │
│  │  Sunday          │ 1.1x       │ ₹1,10,000          │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  3. ADVANCE BOOKING DISCOUNT:                            │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Booked Before     │ Discount   │                    │   │
│  ├──────────────────┼────────────┼──────────────────────┤   │
│  │  6+ months       │ 15%        │                    │   │
│  │  3-6 months      │ 10%        │                    │   │
│  │  1-3 months      │ 5%         │                    │   │
│  │  < 1 month       │ 0%         │                    │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  4. LAST MINUTE PREMIUM:                                   │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Booked Before     │ Premium    │                    │   │
│  ├──────────────────┼────────────┼──────────────────────┤   │
│  │  < 7 days        │ +20%       │                    │   │
│  │  < 3 days        │ +30%       │                    │   │
│  │  < 1 day         │ +50%       │                    │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  5. DEMAND-BASED PRICING:                                │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Booking Rate      │ Multiplier │                  │   │
│  ├──────────────────┼────────────┼──────────────────────┤   │
│  │  < 30% booked    │ 0.9x       │ Low demand        │   │
│  │  30-70% booked   │ 1.0x       │ Normal demand     │   │
│  │  70-90% booked   │ 1.2x       │ High demand       │   │
│  │  > 90% booked    │ 1.5x       │ Very high demand  │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 12.3 Dynamic Pricing Example

```
┌────────────────────────────────────────────────────────────┐
│  DYNAMIC PRICING CALCULATION                              │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Hall: ABC Banquet Hall                                    │
│  Base Price: ₹1,00,000                                    │
│  Date: 15 December 2026 (Saturday - Wedding Season)       │
│  Booked: 3 months in advance                              │
│                                                            │
│  Calculation:                                              │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Base Price:                    ₹1,00,000          │   │
│  │  × Seasonal (Wedding): 1.5x    ₹1,50,000          │   │
│  │  × Day (Saturday): 1.2x        ₹1,80,000          │   │
│  │  × Demand (High): 1.2x           ₹2,16,000          │   │
│  │  - Advance Booking (3 months): -10%                │   │
│  │  ─────────────────────────────────────────         │   │
│  │  FINAL PRICE:                   ₹1,94,400          │   │
│  │                                                      │   │
│  │  Without Dynamic Pricing: ₹1,50,000                  │   │
│  │  With Dynamic Pricing: ₹1,94,400                     │   │
│  │  Vendor earns extra: ₹44,400                         │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  User sees: "₹1,94,400 (Includes seasonal pricing)"       │
│  [View Price Breakdown] button                            │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 12.4 Vendor Dynamic Pricing Settings

```
Vendor Dashboard → Pricing Settings:

┌────────────────────────────────────────────────────────────┐
│  DYNAMIC PRICING SETTINGS                                 │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Enable Dynamic Pricing: [✓ ON]                           │
│                                                            │
│  Seasonal Pricing:                                         │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Season Name    │ Start      │ End        │ Multiplier│   │
│  ├─────────────────┼────────────┼────────────┼───────────┤   │
│  │  Wedding Season │ 15 Nov     │ 15 Feb     │ 1.5x      │   │
│  │  Summer         │ 1 Apr      │ 30 Jun     │ 0.8x      │   │
│  │  Festival       │ 1 Oct      │ 10 Nov     │ 1.3x      │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Weekend Pricing:                                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Saturday: +20%                                     │   │
│  │  Sunday: +10%                                       │   │
│  │  Friday: +5%                                        │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Early Bird Discount:                                      │
│  ┌────────────────────────────────────────────────────┐   │
│  │  6+ months: 15%                                     │   │
│  │  3-6 months: 10%                                    │   │
│  │  1-3 months: 5%                                     │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  [💾 Save Settings]                                        │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 13. BOOKING AGREEMENT SYSTEM (MODULE 9)

### 13.1 Concept

Banquet booking mein **written agreement** bahut important hai. Isme price, date, cancellation policy, refund rules sab likha hota hai. **User aur Vendor dono sign** karte hain.

### 13.2 Agreement Flow

```
┌────────────────────────────────────────────────────────────┐
│  BOOKING AGREEMENT FLOW                                   │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  STEP 1: SYSTEM GENERATES AGREEMENT                       │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Agreement generated automatically after            │   │
│  │  quote acceptance and first payment                 │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 2: USER REVIEWS & SIGNS                             │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User receives PDF agreement                        │   │
│  │  Reviews all terms and conditions                   │   │
│  │  Digital signature (eSign) or OTP confirmation    │   │
│  │  Status: USER SIGNED ✅                            │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 3: VENDOR REVIEWS & SIGNS                           │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Vendor receives PDF agreement                      │   │
│  │  Reviews terms                                      │   │
│  │  Digital signature (eSign) or OTP confirmation    │   │
│  │  Status: VENDOR SIGNED ✅                          │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  STEP 4: AGREEMENT EXECUTED                                 │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Both parties signed                                │   │
│  │  Agreement stored in system (legally binding)     │   │
│  │  Booking fully confirmed                            │   │
│  │  Status: AGREEMENT EXECUTED ✅                      │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 13.3 Agreement Template

```
┌────────────────────────────────────────────────────────────┐
│  BOOKING AGREEMENT TEMPLATE                               │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  BOOKING AGREEMENT #AGR-2026-001                          │
│                                                            │
│  Date: 10 November 2026                                   │
│                                                            │
│  BETWEEN:                                                  │
│  VENDOR: ABC Banquet Hall                                  │
│  Address: Sector 18, Noida, UP                            │
│  GST: 09ABCDE1234F1Z5                                     │
│                                                            │
│  AND:                                                      │
│  USER: Rahul Sharma                                        │
│  Address: 123, ABC Colony, Delhi                           │
│  Phone: +91 98765 43210                                    │
│                                                            │
│  EVENT DETAILS:                                            │
│  • Event Type: Wedding                                     │
│  • Date: 15 December 2026                                  │
│  • Time: 7:00 PM - 11:00 PM                                │
│  • Guest Count: 200                                        │
│  • Hall: Hall A (AC Banquet Hall)                         │
│                                                            │
│  SERVICES & PRICING:                                       │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Service              │  Amount                    │   │
│  ├───────────────────────┼────────────────────────────┤   │
│  │  Hall Rent            │  ₹30,000                   │   │
│  │  Food (Veg+Non-Veg)   │  ₹1,20,000                 │   │
│  │  Decoration (Premium) │  ₹35,000                   │   │
│  │  DJ + Sound           │  ₹15,000                   │   │
│  ├───────────────────────┼────────────────────────────┤   │
│  │  TOTAL                │  ₹2,00,000                 │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  PAYMENT SCHEDULE:                                         │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Milestone          │  Amount    │  Due Date       │   │
│  ├─────────────────────┼────────────┼─────────────────┤   │
│  │  Booking Advance    │  ₹20,000   │  10 Nov 2026   │   │
│  │  Pre-Event Payment  │  ₹80,000   │  10 Dec 2026   │   │
│  │  Final Payment      │  ₹40,000   │  16 Dec 2026   │   │
│  │  Platform Fee       │  ₹20,000   │  Included      │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  CANCELLATION POLICY:                                      │
│  • 30+ days before: 100% refund                           │
│  • 15-30 days: 75% refund                                 │
│  • 7-15 days: 50% refund                                  │
│  • < 7 days: No refund                                     │
│                                                            │
│  VENDOR CANCELLATION:                                      │
│  • 100% refund + ₹10,000 penalty to user                 │
│                                                            │
│  FORCE MAJEURE:                                            │
│  • Government restrictions, natural disasters             │
│  • 100% refund or date change option                      │
│                                                            │
│  ADDITIONAL TERMS:                                         │
│  • Outside catering not allowed without permission        │
│  • Alcohol permitted only with license                     │
│  • Music must stop by 10:00 PM as per local laws          │
│  • Damage to property will be charged                      │
│                                                            │
│  SIGNATURES:                                               │
│  ┌────────────────────┐    ┌────────────────────┐        │
│  │  VENDOR SIGNATURE  │    │  USER SIGNATURE    │        │
│  │  [Digital Sign]    │    │  [Digital Sign]    │        │
│  │  Date: 10 Nov 2026 │    │  Date: 10 Nov 2026 │        │
│  └────────────────────┘    └────────────────────┘        │
│                                                            │
│  [📥 Download PDF]  [📧 Email Agreement]                   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 13.4 Agreement Features

```
┌────────────────────────────────────────────────────────────┐
│  AGREEMENT SYSTEM FEATURES                                │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  • Auto-generated PDF after first payment                 │
│  • Digital signature (eSign integration)                │
│  • OTP-based confirmation (for users without eSign)       │
│  • Legally binding (as per IT Act 2000)                   │
│  • Admin can view all agreements                          │
│  • Dispute resolution reference document                  │
│  • Auto-reminders for unsigned agreements                 │
│  • Template management (Admin can edit templates)         │
│  • Multi-language support (Hindi + English)               │
│                                                            │
│  Agreement Status Tracking:                                │
│  • Draft → Pending User Sign → Pending Vendor Sign →      │
│    Executed → Completed                                   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 14. REFUND & CANCELLATION ENGINE (MODULE 10)

### 14.1 Concept

**Advanced refund system** jo har scenario handle kare - user cancellation, vendor cancellation, force majeure, partial refunds, sab kuch.

### 14.2 Cancellation Scenarios

```
┌────────────────────────────────────────────────────────────┐
│  REFUND & CANCELLATION SCENARIOS                        │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  SCENARIO 1: USER CANCELLATION                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Cancellation Timeline │ Refund % │ Processing Fee │   │
│  ├────────────────────────┼──────────┼────────────────┤   │
│  │  30+ days before       │ 100%     │ ₹0             │   │
│  │  15-30 days before     │ 75%      │ ₹500           │   │
│  │  7-15 days before      │ 50%      │ ₹1,000         │   │
│  │  3-7 days before       │ 25%      │ ₹1,500         │   │
│  │  < 3 days before       │ 0%       │ ₹2,000         │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Example: User cancels 20 days before (₹2,00,000 booking)│
│  • Refund: 75% = ₹1,50,000                                │
│  • Processing Fee: ₹500                                     │
│  • Net Refund: ₹1,49,500                                    │
│                                                            │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━   │
│                                                            │
│  SCENARIO 2: VENDOR CANCELLATION                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Vendor cancels → 100% refund to user             │   │
│  │  + ₹10,000 penalty to user (from vendor deposit)  │   │
│  │  + Vendor rating penalty (-1 star)                  │   │
│  │  + Admin review for repeated cancellations        │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Example: Vendor cancels (₹2,00,000 booking)             │
│  • User Refund: ₹2,00,000 (100%)                          │
│  • User Compensation: ₹10,000 (from vendor)               │
│  • Total User gets: ₹2,10,000                              │
│  • Vendor penalty: ₹10,000 + rating drop                  │
│                                                            │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━   │
│                                                            │
│  SCENARIO 3: FORCE MAJEURE                                │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Events: Government ban, Natural disaster,          │   │
│  │          Pandemic, Curfew, Bandh                    │   │
│  │                                                     │   │
│  │  Policy: 100% refund OR date change (no fee)     │   │
│  │  Admin verification required                        │   │
│  │  Both parties exempt from penalties               │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Example: Government bans large gatherings                │
│  • User gets: 100% refund (₹2,00,000)                     │
│  • No penalty to vendor                                   │
│  • Option to reschedule to new date (no extra charge)    │
│                                                            │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━   │
│                                                            │
│  SCENARIO 4: PARTIAL CANCELLATION                       │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User booked: Hall + Food + Decoration + DJ       │   │
│  │  Cancels: Decoration only                           │   │
│  │                                                     │   │
│  │  Refund: Decoration amount only (as per timeline) │   │
│  │  Rest services continue as planned                  │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Example: Cancels decoration 10 days before (₹35,000)      │
│  • Refund: 50% of ₹35,000 = ₹17,500                       │
│  • Processing fee: ₹500                                   │
│  • Net Refund: ₹17,000                                      │
│                                                            │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━   │
│                                                            │
│  SCENARIO 5: NO-SHOW (User doesn't attend)                │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User doesn't show up on event day                │   │
│  │  No refund                                            │   │
│  │  Vendor keeps full payment (from escrow)          │   │
│  │  User gets 1 warning, then account suspension     │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━   │
│                                                            │
│  SCENARIO 6: VENDOR NO-SHOW                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Vendor doesn't show up                             │   │
│  │  100% refund to user                                │   │
│  │  ₹25,000 penalty to user (from vendor deposit)    │   │
│  │  Vendor account suspended                           │   │
│  │  Admin intervention required                        │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 14.3 Refund Processing Flow

```
┌────────────────────────────────────────────────────────────┐
│  REFUND PROCESSING FLOW                                   │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1. User/Vendor requests cancellation                       │
│  2. System calculates refund amount based on rules         │
│  3. Admin approval (for refunds > ₹50,000)              │
│  4. Refund initiated from escrow wallet                   │
│  5. User receives refund in 5-7 business days           │
│  6. Refund confirmation SMS/Email sent                   │
│  7. Booking status updated to "Cancelled"                │
│  8. Availability auto-released                            │
│                                                            │
│  Refund Methods:                                           │
│  • Original payment method (UPI/Card/Wallet)              │
│  • Platform wallet (instant credit)                       │
│  • Bank transfer (for large amounts)                      │
│                                                            │
│  Refund Timeline:                                          │
│  • UPI/Wallet: 1-2 business days                          │
│  • Credit Card: 5-7 business days                           │
│  • Debit Card: 5-7 business days                          │
│  • Net Banking: 3-5 business days                         │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 15. MULTIPLE BRANCH & HALL MANAGEMENT (MODULE 11 & 12)

### 15.1 Multiple Branch Management

```
┌────────────────────────────────────────────────────────────┐
│  MULTIPLE BRANCH MANAGEMENT                               │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  VENDOR ACCOUNT: ABC Banquets                             │
│  Owner: Mr. Rajesh Kumar                                  │
│                                                            │
│  BRANCHES:                                                 │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Branch 1: ABC Banquet - Patna                      │   │
│  │  Address: Boring Road, Patna                        │   │
│  │  Manager: Mr. Sharma                                  │   │
│  │  Phone: +91 98765 43210                               │   │
│  │  Halls: 3 (Hall A, Hall B, Hall C)                  │   │
│  │  Status: Active ✅                                   │   │
│  │                                                      │   │
│  │  Branch 2: ABC Banquet - Gaya                       │   │
│  │  Address: Station Road, Gaya                        │   │
│  │  Manager: Mr. Gupta                                   │   │
│  │  Phone: +91 98765 43211                               │   │
│  │  Halls: 2 (Hall D, Hall E)                          │   │
│  │  Status: Active ✅                                   │   │
│  │                                                      │   │
│  │  Branch 3: ABC Banquet - Muzaffarpur                │   │
│  │  Address: Maripur, Muzaffarpur                      │   │
│  │  Manager: Mr. Singh                                   │   │
│  │  Phone: +91 98765 43212                               │   │
│  │  Halls: 1 (Hall F)                                  │   │
│  │  Status: Under Maintenance 🟡                        │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Features:                                                 │
│  • Single login for all branches                          │
│  • Branch-wise revenue reports                            │
│  • Branch-wise availability                               │
│  • Manager assignment per branch                          │
│  • Separate pricing per branch                            │
│  • Cross-branch booking (user can book any branch)       │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 15.2 Multiple Halls Under One Vendor

```
┌────────────────────────────────────────────────────────────┐
│  MULTIPLE HALL MANAGEMENT - ABC Banquet (Patna)         │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  HALL A (Main Hall)                                        │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Capacity: 500 guests                               │   │
│  │  Type: AC Banquet Hall                              │   │
│  │  Size: 8,000 sq ft                                  │   │
│  │  Price: ₹30,000 (rent) / ₹800 per plate           │   │
│  │  Amenities: Stage, DJ, Parking (100 cars)          │   │
│  │  Availability: [View Calendar]                      │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  HALL B (Medium Hall)                                      │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Capacity: 250 guests                               │   │
│  │  Type: AC Hall                                      │   │
│  │  Size: 4,000 sq ft                                  │   │
│  │  Price: ₹20,000 (rent) / ₹700 per plate           │   │
│  │  Amenities: Stage, Parking (50 cars)               │   │
│  │  Availability: [View Calendar]                      │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  HALL C (Small Hall)                                       │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Capacity: 100 guests                               │   │
│  │  Type: Non-AC Hall                                  │   │
│  │  Size: 2,000 sq ft                                  │   │
│  │  Price: ₹10,000 (rent) / ₹600 per plate           │   │
│  │  Amenities: Basic setup                             │   │
│  │  Availability: [View Calendar]                      │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  Each hall has:                                            │
│  • Separate pricing                                       │
│  • Separate availability calendar                         │
│  • Separate amenities                                     │
│  • Separate reviews & ratings                             │
│  • Can be booked individually or together                 │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 16. STAFF ALLOCATION SYSTEM (MODULE 13)

### 16.1 Concept

Vendor apne **staff ko events assign** kar sakta hai. Ye HR nahi hai, sirf **service allocation** hai.

### 16.2 Staff Allocation Flow

```
┌────────────────────────────────────────────────────────────┐
│  STAFF ALLOCATION SYSTEM                                  │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  VENDOR: ABC Photography Studio                           │
│                                                            │
│  STAFF LIST:                                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ID  │ Name        │ Role           │ Status       │   │
│  ├──────┼─────────────┼────────────────┼──────────────┤   │
│  │  001 │ Rahul       │ Lead Photographer│ Available   │   │
│  │  002 │ Priya       │ Photographer   │ Available    │   │
│  │  003 │ Amit        │ Videographer   │ Assigned     │   │
│  │  004 │ Sneha       │ Editor         │ Available    │   │
│  │  005 │ Vikram      │ Drone Operator │ Available    │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  NEW BOOKING: Wedding - 15 Dec 2026 (Premium Package)     │
│                                                            │
│  ASSIGN STAFF:                                             │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Service              │  Assigned Staff           │   │
│  ├───────────────────────┼────────────────────────────┤   │
│  │  Lead Photography     │  Rahul (001)               │   │
│  │  Second Photographer  │  Priya (002)               │   │
│  │  Videography          │  Amit (003) - Already assigned │   │
│  │  Drone Coverage       │  Vikram (005)              │   │
│  │  Post-Production      │  Sneha (004)               │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  CONFLICT DETECTED:                                        │
│  ⚠ Amit (003) already assigned to Event #BK12344 on      │
│    15 Dec 2026. Cannot assign!                            │
│                                                            │
│  SOLUTION:                                                 │
│  • Assign alternative: Rajesh (006) - Available           │
│  • Or: Upgrade to Premium Team (includes backup staff)    │
│                                                            │
│  [✓ Confirm Assignment]  [✏ Modify]                        │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 16.3 Staff Features

```
┌────────────────────────────────────────────────────────────┐
│  STAFF ALLOCATION FEATURES                                │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  For Vendor:                                               │
│  • Add staff members (Name, Role, Phone, Photo)          │
│  • Assign staff to specific events                        │
│  • View staff calendar (who is free/busy)                 │
│  • Conflict detection (auto-alert if double-booked)       │
│  • Staff performance tracking                             │
│  • Staff payroll (optional integration)                   │
│                                                            │
│  For User (Visible):                                       │
│  • "Your assigned photographer: Rahul (5 years exp)"     │
│  • Staff photo and bio visible                            │
│  • Option to request specific staff (if available)        │
│                                                            │
│  Staff Roles Examples:                                   │
│  • Photography: Lead Photographer, Second Photographer,     │
│    Videographer, Drone Operator, Editor                   │
│  • Banquet: Hall Manager, Catering Manager, Decorator,    │
│    DJ, Security                                           │
│  • Salon: Senior Artist, Junior Artist, Assistant         │
│  • Tent: Setup Team Lead, Workers, Driver                 │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 17. COMPARE SYSTEM (MODULE 14)

### 17.1 Concept

User **2-3 vendors ko side-by-side compare** kar sakta hai - price, capacity, rating, food, amenities sab.

### 17.2 Compare Interface

```
┌────────────────────────────────────────────────────────────┐
│  COMPARE VENDORS                                          │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Compare 3 Banquet Halls for Wedding (200 guests)         │
│                                                            │
│  ┌──────────────────┬──────────────────┬──────────────────┐│
│  │  ABC Banquet     │  XYZ Palace      │  PQR Garden      ││
│  │  ⭐ 4.5 (234)    │  ⭐ 4.2 (156)    │  ⭐ 4.7 (89)     ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  📸 [Photo]      │  📸 [Photo]      │  📸 [Photo]      ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  PRICE           │  PRICE           │  PRICE           ││
│  │  ₹1,80,000       │  ₹1,50,000       │  ₹2,00,000       ││
│  │  Per plate: ₹900 │  Per plate: ₹750 │  Per plate: ₹1,000││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  CAPACITY        │  CAPACITY        │  CAPACITY        ││
│  │  500 guests      │  300 guests      │  400 guests      ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  HALL TYPE       │  HALL TYPE       │  HALL TYPE       ││
│  │  AC Hall         │  AC Hall         │  Open Lawn       ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  PARKING         │  PARKING         │  PARKING         ││
│  │  100 cars ✅     │  50 cars ✅      │  80 cars ✅      ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  FOOD RATING     │  FOOD RATING     │  FOOD RATING     ││
│  │  ⭐ 4.6           │  ⭐ 4.1           │  ⭐ 4.8           ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  DECORATION      │  DECORATION      │  DECORATION      ││
│  │  Included        │  Extra ₹15,000   │  Included        ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  DJ INCLUDED     │  DJ INCLUDED     │  DJ INCLUDED     ││
│  │  ✅ Yes          │  ❌ No           │  ✅ Yes          ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  ROOMS           │  ROOMS           │  ROOMS           ││
│  │  10 rooms ✅     │  5 rooms ✅      │  8 rooms ✅      ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  DISTANCE        │  DISTANCE        │  DISTANCE        ││
│  │  2.5 km          │  5.0 km          │  8.0 km          ││
│  ├──────────────────┼──────────────────┼──────────────────┤│
│  │  [🛒 Book Now]   │  [🛒 Book Now]   │  [🛒 Book Now]   ││
│  │  [❌ Remove]     │  [❌ Remove]     │  [❌ Remove]     ││
│  └──────────────────┴──────────────────┴──────────────────┘│
│                                                            │
│  [➕ Add More]  [📊 Download Comparison]                   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 17.3 Compare Features

```
┌────────────────────────────────────────────────────────────┐
│  COMPARE SYSTEM FEATURES                                  │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  • Compare up to 3 vendors at a time                      │
│  • Highlight best option (green) and worst (red)        │
│  • Price comparison with breakdown                      │
│  • Feature checklist (tick/cross)                       │
│  • Rating comparison (category-wise)                      │
│  • Distance from user location                            │
│  • Save comparison for later                            │
│  • Share comparison (WhatsApp, Email)                   │
│  • Download as PDF                                      │
│  • Auto-suggest "Best Value" based on algorithm           │
│                                                            │
│  Compare Categories:                                     │
│  • Rooms/Hotels: Price, Rating, Amenities, Location      │
│  • Banquet: Price, Capacity, Food, Decoration, Parking   │
│  • Salon: Price, Rating, Services, Products, Experience  │
│  • Photography: Price, Package, Style, Equipment, Delivery│
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 18. EVENT PLANNER DASHBOARD (MODULE 15)

### 18.1 Concept

User ke paas ek **central dashboard** hoga jahan woh apne **poore event** ko track kar sakta hai - kaunse services book ho gaye, kaunse pending hain, budget kitna bacha hai.

### 18.2 Event Planner Dashboard

```
┌────────────────────────────────────────────────────────────┐
│  EVENT PLANNER DASHBOARD                                  │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  EVENT: Rahul & Priya's Wedding                            │
│  Date: 15 December 2026                                    │
│  Location: Patna                                            │
│                                                            │
│  ┌────────────────────────────────────────────────────┐   │
│  │  OVERALL PROGRESS                                    │   │
│  │  ████████████████████░░░░░░░░░░  60% Complete       │   │
│  │  6 of 10 services booked                             │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  SERVICES STATUS:                                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │  ✅ Banquet Hall        │ ABC Banquet │ ₹2,00,000  │   │
│  │     Status: Confirmed, Agreement Signed              │   │
│  │     Next: Menu Finalization (Due: 20 Nov)           │   │
│  │                                                      │   │
│  │  ✅ Photography         │ Lens Studio │ ₹30,000    │   │
│  │     Status: Confirmed, Advance Paid                  │   │
│  │     Next: Pre-wedding shoot (Due: 1 Dec)            │   │
│  │                                                      │   │
│  │  ✅ Makeup Artist       │ Glam Squad  │ ₹15,000    │   │
│  │     Status: Confirmed                                │   │
│  │     Next: Trial session (Due: 10 Dec)               │   │
│  │                                                      │   │
│  │  ⏳ Catering            │ Pending     │ ₹1,20,000  │   │
│  │     Status: Quote received, Negotiating             │   │
│  │     Action: Accept or Counter offer                 │   │
│  │                                                      │   │
│  │  ❌ Tent House          │ Not Started │ ₹50,000    │   │
│  │     Status: Search pending                           │   │
│  │     Action: Search vendors                          │   │
│  │                                                      │   │
│  │  ❌ DJ/Music            │ Not Started │ ₹15,000    │   │
│  │  ❌ Transportation      │ Not Started │ ₹20,000    │   │
│  │  ❌ Invitation Cards    │ Not Started │ ₹10,000    │   │
│  │  ❌ Gifts/Favors        │ Not Started │ ₹15,000    │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  BUDGET TRACKER:                                           │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Total Budget:        ₹10,00,000                     │   │
│  │  Spent:               ₹2,45,000 (24.5%)             │   │
│  │  Committed:           ₹1,20,000 (Pending payment) │   │
│  │  Remaining:           ₹6,35,000                      │   │
│  │                                                      │   │
│  │  [View Budget Breakdown]  [📊 Download Report]     │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  TIMELINE:                                                 │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Today: 10 Nov 2026                                  │   │
│  │  ├─ 20 Nov: Menu Finalization (ABC Banquet)        │   │
│  │  ├─ 25 Nov: Decoration Finalization                 │   │
│  │  ├─ 1 Dec: Pre-wedding Shoot                        │   │
│  │  ├─ 10 Dec: Makeup Trial                            │   │
│  │  ├─ 10 Dec: Pre-Event Payment (₹80,000)           │   │
│  │  └─ 15 Dec: WEDDING DAY 🎉                          │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  [➕ Add New Service]  [📅 View Calendar]  [💬 Group Chat]│
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 18.3 Event Planner Features

```
┌────────────────────────────────────────────────────────────┐
│  EVENT PLANNER FEATURES                                   │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  • Create multiple events (Wedding, Birthday, etc.)       │
│  • Add services from any category                         │
│  • Track booking status for each service                  │
│  • Budget tracker with alerts (if over budget)          │
│  • Timeline with reminders                                │
│  • Group chat with all vendors                            │
│  • Document storage (Agreements, invoices, photos)      │
│  • Guest list management (RSVP tracking)                  │
│  • Task checklist (Wedding planning tasks)                │
│  • Share event with family members (view-only)            │
│  • Export event summary (PDF)                             │
│                                                            │
│  Event Types Supported:                                  │
│  • Wedding, Engagement, Birthday, Anniversary            │
│  • Corporate Event, Conference, Seminar                  │
│  • Baby Shower, Naming Ceremony                         │
│  • House Warming, Retirement Party                       │
│  • Custom Event (user-defined)                          │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 19. BUDGET PLANNER (MODULE 16)

### 19.1 Concept

User apna **total budget set** karta hai aur system **track** karta hai kitna spend hua, kitna bacha hai, aur **over-budget alerts** deta hai.

### 19.2 Budget Planner Interface

```
┌────────────────────────────────────────────────────────────┐
│  BUDGET PLANNER                                           │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  EVENT: Wedding                                            │
│  Total Budget: ₹10,00,000                                  │
│                                                            │
│  ┌────────────────────────────────────────────────────┐   │
│  │  BUDGET ALLOCATION                                   │   │
│  │                                                      │   │
│  │  Banquet Hall         │ ₹2,50,000 │ 25% │ ████     │   │
│  │  Catering             │ ₹1,50,000 │ 15% │ ██░░     │   │
│  │  Decoration           │ ₹80,000   │ 8%  │ █░░░     │   │
│  │  Photography          │ ₹50,000   │ 5%  │ ░░░░     │   │
│  │  Makeup               │ ₹30,000   │ 3%  │ ░░░░     │   │
│  │  Tent House           │ ₹60,000   │ 6%  │ █░░░     │   │
│  │  DJ/Music             │ ₹20,000   │ 2%  │ ░░░░     │   │
│  │  Transportation       │ ₹30,000   │ 3%  │ ░░░░     │   │
│  │  Miscellaneous        │ ₹30,000   │ 3%  │ ░░░░     │   │
│  │  ─────────────────────────────────────────         │   │
│  │  Total Allocated:     ₹7,00,000 │ 70%              │   │
│  │  Unallocated:         ₹3,00,000 │ 30%              │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  ACTUAL SPENDING vs BUDGET:                                │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Category        │ Budget    │ Spent    │ Status   │   │
│  ├──────────────────┼───────────┼──────────┼──────────┤   │
│  │  Banquet Hall    │ ₹2,50,000 │ ₹2,00,000│ ✅ Under │   │
│  │  Catering        │ ₹1,50,000 │ ₹1,20,000│ ✅ Under │   │
│  │  Decoration      │ ₹80,000   │ ₹85,000  │ ⚠️ Over  │   │
│  │  Photography     │ ₹50,000   │ ₹30,000  │ ✅ Under │   │
│  │  Makeup          │ ₹30,000   │ ₹15,000  │ ✅ Under │   │
│  │  Tent House      │ ₹60,000   │ ₹0       │ ⏳ Pending│   │
│  │  DJ/Music        │ ₹20,000   │ ₹0       │ ⏳ Pending│   │
│  ├──────────────────┼───────────┼──────────┼──────────┤   │
│  │  TOTAL           │ ₹7,00,000 │ ₹4,50,000│ ✅ Under │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  ALERTS:                                                   │
│  ⚠️ Decoration budget exceeded by ₹5,000!                 │
│  💡 Suggestion: Reduce Tent House budget by ₹5,000         │
│                                                            │
│  [✏ Edit Budget]  [📊 View Reports]  [🔔 Set Alerts]      │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 19.3 Budget Alerts

```
┌────────────────────────────────────────────────────────────┐
│  BUDGET ALERT SYSTEM                                      │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Alert Types:                                              │
│  • 50% budget spent: "Half budget used!"                  │
│  • 80% budget spent: "Warning: 80% budget used!"         │
│  • 100% budget spent: "Budget exhausted!"                 │
│  • Category over-budget: "Decoration exceeded by ₹5,000"   │
│  • Unallocated funds: "₹3,00,000 still unallocated"       │
│                                                            │
│  Smart Suggestions:                                        │
│  • "Your budget is tight. Consider reducing decoration"  │
│  • "You have ₹3L unallocated. Add more services!"        │
│  • "Similar events spend 30% on food. You're at 15%"   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 20. ESCROW WALLET (MODULE 17)

### 20.1 Concept

**Escrow Wallet** mein user ka payment pehle **platform hold** karta hai. Jab milestone complete hota hai, tabhi vendor ko payment milta hai. **Direct transfer risky** hai.

### 20.2 Escrow Flow

```
┌────────────────────────────────────────────────────────────┐
│  ESCROW WALLET SYSTEM                                     │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  WHY ESCROW?                                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  WITHOUT ESCROW (Risky):                            │   │
│  │  User → Direct Payment → Vendor                     │   │
│  │  ❌ Vendor can run away                               │   │
│  │  ❌ Vendor can give poor service                     │   │
│  │  ❌ User has no protection                            │   │
│  │                                                      │   │
│  │  WITH ESCROW (Safe):                                │   │
│  │  User → Escrow Wallet → Milestone Complete → Vendor │   │
│  │  ✅ Payment held by platform                        │   │
│  │  ✅ Vendor gets paid only after delivery           │   │
│  │  ✅ User protected from fraud                       │   │
│  │  ✅ Dispute resolution possible                     │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  ESCROW FLOW:                                              │
│                                                            │
│  Step 1: USER PAYS                                         │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User pays ₹20,000 (Booking Advance)                │   │
│  │  Payment goes to Platform Escrow Wallet             │   │
│  │  User sees: "Payment held in escrow"                │   │
│  │  Vendor sees: "₹20,000 pending in escrow"          │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  Step 2: MILESTONE COMPLETE                                │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Booking Confirmed (Milestone 1 complete)           │   │
│  │  System releases: ₹18,000 to Vendor (after 10%)   │   │
│  │  System keeps: ₹2,000 (Platform commission)         │   │
│  │  Vendor receives: ₹18,000 in bank account         │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  Step 3: DISPUTE (If any)                                  │
│  ┌────────────────────────────────────────────────────┐   │
│  │  If user raises dispute:                            │   │
│  │  • Funds frozen in escrow                           │   │
│  │  • Admin reviews dispute                            │   │
│  │  • Decision: Full refund / Partial refund / Release │   │
│  │  • Funds released accordingly                       │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  ESCROW BALANCES:                                          │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Platform Escrow Balance: ₹45,00,000               │   │
│  │  Pending Release: ₹8,50,000                        │   │
│  │  Disputed Amount: ₹2,00,000                        │   │
│  │  Released This Month: ₹35,00,000                   │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 20.3 Escrow Wallet Features

```
┌────────────────────────────────────────────────────────────┐
│  ESCROW WALLET FEATURES                                   │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  For User:                                                 │
│  • View all escrow transactions                           │
│  • Track payment status (Pending/Released/Refunded)      │
│  • Request refund (if eligible)                         │
│  • Dispute button (if service not delivered)             │
│                                                            │
│  For Vendor:                                               │
│  • View pending escrow amounts                            │
│  • Request release (after milestone)                      │
│  • Track released payments                                │
│  • View commission deductions                             │
│                                                            │
│  For Admin:                                                │
│  • Full escrow dashboard                                  │
│  • Release payments manually (if needed)                │
│  • Handle disputes                                        │
│  • Generate escrow reports                                │
│  • Set auto-release rules                                 │
│                                                            │
│  Auto-Release Rules:                                     │
│  • Milestone confirmed by user → Auto release in 24hrs  │
│  • No user response in 48hrs → Auto release to vendor   │
│  • Dispute raised → Hold until resolved                   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 21. AUTO SETTLEMENT ENGINE (MODULE 18)

### 21.1 Concept

Vendor ko **automatic payout** milta hai based on schedule - **Daily, Weekly, Monthly**. Manual process nahi, sab automatic.

### 21.2 Auto Settlement Flow

```
┌────────────────────────────────────────────────────────────┐
│  AUTO SETTLEMENT ENGINE                                   │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  VENDOR SETTLEMENT SETTINGS:                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Vendor: ABC Banquet Hall                           │   │
│  │                                                      │   │
│  │  Settlement Frequency: [Weekly ▼]                   │   │
│  │  Options: Daily / Weekly / Bi-weekly / Monthly      │   │
│  │                                                      │   │
│  │  Settlement Day: [Monday ▼]                         │   │
│  │                                                      │   │
│  │  Minimum Settlement Amount: ₹5,000                  │   │
│  │  (If less than ₹5,000, carry forward to next cycle) │   │
│  │                                                      │   │
│  │  Bank Account: ****4321 (HDFC Bank)                 │   │
│  │  IFSC: HDFC0001234                                   │   │
│  │                                                      │   │
│  │  [💾 Save Settings]                                  │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  SETTLEMENT CYCLE EXAMPLE (Weekly - Every Monday):        │
│                                                            │
│  Week 1 (1-7 Dec):                                         │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Bookings Completed: 5                               │   │
│  │  Total Earned: ₹1,50,000                             │   │
│  │  Platform Commission (10%): ₹15,000                  │   │
│  │  Net Amount: ₹1,35,000                               │   │
│  │  TDS (1%): ₹1,350                                    │   │
│  │  GST (if applicable): ₹0                             │   │
│  │  ─────────────────────────────────────────         │   │
│  │  Settlement Amount: ₹1,33,650                        │   │
│  │  Status: ✅ Settled on 9 Dec 2026                    │   │
│  │  UTR: HDFC1234567890                                 │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  AUTO-SETTLEMENT PROCESS:                                  │
│  1. System calculates all completed bookings               │
│  2. Deducts platform commission                            │
│  3. Deducts TDS (if applicable)                           │
│  4. Generates settlement report                           │
│  5. Admin approval (if amount > ₹5L)                     │
│  6. Initiates NEFT/RTGS to vendor bank                     │
│  7. Vendor receives SMS/Email confirmation              │
│  8. Updates settlement status                             │
│                                                            │
│  SETTLEMENT REPORT:                                        │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Settlement ID: SET-2026-001                        │   │
│  │  Period: 1-7 Dec 2026                               │   │
│  │  Total Bookings: 5                                  │   │
│  │  Gross Amount: ₹1,50,000                            │   │
│  │  Commission: -₹15,000                               │   │
│  │  TDS: -₹1,350                                       │   │
│  │  Net Amount: ₹1,33,650                              │   │
│  │  Bank: HDFC ****4321                                │   │
│  │  Status: Completed ✅                                │   │
│  │  [📥 Download Report]                                │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 22. TDS & GST SETTLEMENT (MODULE 19)

### 22.1 Concept

**Tax compliance** future scale ke liye bahut important hai. **TDS (Tax Deducted at Source)** aur **GST** ka proper handling.

### 22.2 TDS & GST Calculation

```
┌────────────────────────────────────────────────────────────┐
│  TDS & GST SETTLEMENT                                     │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  TDS (Tax Deducted at Source):                             │
│  ┌────────────────────────────────────────────────────┐   │
│  │  As per Section 194-O (Platform TDS):             │   │
│  │  • TDS Rate: 1% on gross amount                 │   │
│  │  • Deducted by platform before vendor payout      │   │
│  │  • Deposited to government by platform            │   │
│  │  • TDS certificate provided to vendor           │   │
│  │                                                      │   │
│  │  Example: ₹1,00,000 booking                        │   │
│  │  • Gross: ₹1,00,000                                 │   │
│  │  • Commission (10%): ₹10,000                        │   │
│  │  • TDS (1% on ₹90,000): ₹900                       │   │
│  │  • Vendor receives: ₹89,100                        │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  GST (Goods & Services Tax):                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Vendor GST Registration:                          │   │
│  │  • Registered Vendor: GST invoice mandatory        │   │
│  │  • Unregistered Vendor: No GST (under threshold)   │   │
│  │                                                      │   │
│  │  GST Calculation (Registered Vendor):              │   │
│  │  • Service Value: ₹1,00,000                         │   │
│  │  • GST (18%): ₹18,000                               │   │
│  │  • Total: ₹1,18,000                                 │   │
│  │  • User pays: ₹1,18,000 (inclusive)                │   │
│  │  • Platform commission on ₹1,00,000 (excl. GST)    │   │
│  │                                                      │   │
│  │  GST Reports:                                        │   │
│  │  • Monthly GSTR-1 (for platform)                   │   │
│  │  • Vendor-wise GST summary                         │   │
│  │  • User GST invoice download                         │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  TAX REPORTS (Admin):                                      │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Monthly Tax Report - December 2026                │   │
│  │                                                      │   │
│  │  Total Bookings: ₹5,00,00,000                        │   │
│  │  Platform Commission: ₹50,00,000                     │   │
│  │  TDS Deducted: ₹4,50,000                             │   │
│  │  GST Collected: ₹90,00,000                           │   │
│  │  GST Paid to Govt: ₹90,00,000                        │   │
│  │  TDS Deposited: ₹4,50,000                            │   │
│  │                                                      │   │
│  │  [📥 Download GSTR-1]  [📥 Download TDS Report]    │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 23. FEATURED LISTING ENGINE (MODULE 20)

### 23.1 Concept

Vendor **extra pay** karta hai aur uska listing **top position** mein aata hai. Search results mein pehle dikhata hai.

### 23.2 Featured Listing System

```
┌────────────────────────────────────────────────────────────┐
│  FEATURED LISTING ENGINE                                  │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  VENDOR DASHBOARD → PROMOTE:                               │
│                                                            │
│  ┌────────────────────────────────────────────────────┐   │
│  │  FEATURED LISTING PACKAGES                         │   │
│  │                                                      │   │
│  │  🥉 BRONZE (₹500/week)                              │   │
│  │  • Top 3 position in search results                 │   │
│  │  • Highlighted border                               │   │
│  │  • "Featured" badge                                   │   │
│  │  • 2x more views                                    │   │
│  │                                                      │   │
│  │  🥈 SILVER (₹1,000/week)                            │   │
│  │  • Top 2 position in search results                 │   │
│  │  • Highlighted border + background                │   │
│  │  • "Featured" badge + Star icon                     │   │
│  │  • 3x more views                                    │   │
│  │  • Homepage carousel placement                      │   │
│  │                                                      │   │
│  │  🥇 GOLD (₹2,500/week)                              │   │
│  │  • Top 1 position in search results                 │   │
│  │  • Premium card design                              │   │
│  │  • "Premium Vendor" badge                           │   │
│  │  • 5x more views                                    │   │
│  │  • Homepage + Category page featured                │
│  │  • Push notification to nearby users                │   │
│  │                                                      │   │
│  │  [🛒 Buy Now]                                        │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  SEARCH RESULTS WITH FEATURED LISTINGS:                    │
│  ┌────────────────────────────────────────────────────┐   │
│  │  🔥 FEATURED                                        │   │
│  │  ┌────────────────────────────────────────────────┐ │   │
│  │  │ ⭐ PREMIUM VENDOR                               │ │   │
│  │  │ ABC Banquet Hall ⭐ 4.8 (500 reviews)          │ │   │
│  │  │ ₹1,50,000 | 500 guests | AC Hall              │ │   │
│  │  │ [Sponsored]                                     │ │   │
│  │  └────────────────────────────────────────────────┘ │   │
│  │                                                      │   │
│  │  🔥 FEATURED                                        │   │
│  │  ┌────────────────────────────────────────────────┐ │   │
│  │  │ ⭐ FEATURED                                     │ │   │
│  │  │ XYZ Palace ⭐ 4.5 (234 reviews)                 │ │   │
│  │  │ ₹1,20,000 | 300 guests | AC Hall                │ │   │
│  │  └────────────────────────────────────────────────┘ │   │
│  │                                                      │   │
│  │  Regular Listings:                                   │   │
│  │  ┌────────────────────────────────────────────────┐ │   │
│  │  │ PQR Garden ⭐ 4.2 (89 reviews)                  │ │   │
│  │  │ ₹1,00,000 | 400 guests | Lawn                   │ │   │
│  │  └────────────────────────────────────────────────┘ │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 24. LEAD BOOST PACKAGE (MODULE 21)

### 24.1 Concept

Vendor **leads kharid** sakta hai. Matlab user ne inquiry kiya par booking nahi ki, toh vendor us user ka contact le sakta hai.

### 24.2 Lead Boost System

```
┌────────────────────────────────────────────────────────────┐
│  LEAD BOOST PACKAGE                                       │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  HOW IT WORKS:                                             │
│  1. User searches "Banquet Hall in Patna"                  │
│  2. User clicks "Get Quote" on 5 halls                   │
│  3. User finalizes 1 hall (ABC Banquet)                  │
│  4. Other 4 halls get "Lost Lead" notification           │
│  5. Other halls can "Buy Lead" to contact user           │
│                                                            │
│  LEAD PRICING:                                             │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Lead Type           │  Price    │  Quality        │   │
│  ├──────────────────────┼───────────┼─────────────────┤   │
│  │  Basic Lead          │  ₹50      │  Inquiry only   │   │
│  │  Warm Lead           │  ₹150     │  Quote requested│   │
│  │  Hot Lead            │  ₹300     │  Site visit done│   │
│  │  Premium Lead        │  ₹500     │  Budget > ₹5L   │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  LEAD BOOST PACKAGES:                                      │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Package          │  Leads  │  Price    │  Valid │   │
│  ├───────────────────┼─────────┼───────────┼────────┤   │
│  │  Starter          │  10     │  ₹1,000   │  30 days│   │
│  │  Growth           │  50     │  ₹4,000   │  60 days│   │
│  │  Pro              │  100    │  ₹7,000   │  90 days│   │
│  │  Enterprise       │  500    │  ₹30,000  │  180 days│  │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  LEAD QUALITY SCORE:                                       │
│  ┌────────────────────────────────────────────────────┐   │
│  │  User filled: Event type, Date, Guest count, Budget │   │
│  │  → Quality Score: 90/100 (Hot Lead)                  │   │
│  │                                                      │   │
│  │  User filled: Only event type                        │   │
│  │  → Quality Score: 40/100 (Basic Lead)                │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  [🛒 Buy Lead Package]                                     │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 25. REFERRAL PROGRAM (MODULE 22)

### 25.1 Concept

**User referral** aur **Vendor referral** dono ka program. Refer karne par rewards milega.

### 25.2 Referral Program Details

```
┌────────────────────────────────────────────────────────────┐
│  REFERRAL PROGRAM                                         │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  USER REFERRAL PROGRAM:                                    │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Your Referral Code: RAHUL2026                       │   │
│  │  Share with friends and earn!                        │   │
│  │                                                      │   │
│  │  Rewards:                                            │   │
│  │  • Friend signs up: You get ₹50                      │   │
│  │  • Friend's first booking: You get ₹200               │   │
│  │  • Friend books > ₹50,000: You get ₹500               │   │
│  │  • Friend books > ₹1,00,000: You get ₹1,000         │   │
│  │                                                      │   │
│  │  Friend's Benefit:                                     │   │
│  │  • First booking gets 10% extra discount             │   │
│  │                                                      │   │
│  │  Your Earnings: ₹2,500 (Total referrals: 15)         │   │
│  │  [💰 Withdraw to Bank]  [📤 Share Code]               │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  VENDOR REFERRAL PROGRAM:                                  │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Your Referral Code: VENDOR2026                      │   │
│  │  Refer other vendors and earn!                       │   │
│  │                                                      │   │
│  │  Rewards:                                            │   │
│  │  • Vendor signs up: You get ₹500                     │   │
│  │  • Vendor's first booking: You get ₹1,000           │   │
│  │  • Vendor earns ₹1,00,000: You get ₹2,000           │   │
│  │                                                      │   │
│  │  Referred Vendor's Benefit:                          │   │
│  │  • First month 0% commission                         │   │
│  │  • Free featured listing for 1 week                 │   │
│  │                                                      │   │
│  │  Your Earnings: ₹5,000 (Total referrals: 8)        │   │
│  │  [💰 Withdraw to Bank]  [📤 Share Code]               │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  REFERRAL TRACKING:                                        │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Referral History                                    │   │
│  │  ┌──────┬────────────┬──────────┬──────────┐       │   │
│  │  │ Name │ Action     │ Date     │ Reward   │       │   │
│  │  ├──────┼────────────┼──────────┼──────────┤       │   │
│  │  │ Amit │ Signup     │ 1 Dec    │ ₹50      │       │   │
│  │  │ Priya│ 1st Booking│ 5 Dec    │ ₹200     │       │   │
│  │  │ Raj  │ ₹50K+ Book │ 10 Dec   │ ₹500     │       │   │
│  │  └──────┴────────────┴──────────┴──────────┘       │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 26. AI FEATURES (MODULE 23, 24, 25)

### 26.1 AI Budget Planner (Module 23)

```
┌────────────────────────────────────────────────────────────┐
│  AI BUDGET PLANNER                                        │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  USER INPUT:                                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  "200 guest wedding in Patna, budget ₹10 lakh"      │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  AI GENERATES BUDGET PLAN:                                 │
│  ┌────────────────────────────────────────────────────┐   │
│  │  🤖 AI BUDGET PLANNER                                │   │
│  │                                                      │   │
│  │  Based on 200 guests in Patna:                        │   │
│  │                                                      │   │
│  │  📊 RECOMMENDED ALLOCATION:                          │   │
│  │  ┌────────────────────┬───────────┬────────────┐    │   │
│  │  │  Service           │  Amount   │  % of Budget│    │   │
│  │  ├────────────────────┼───────────┼────────────┤    │   │
│  │  │  Banquet Hall      │  ₹2,50,000│  25%       │    │   │
│  │  │  Food & Catering   │  ₹1,50,000│  15%       │    │   │
│  │  │  Decoration        │  ₹80,000  │  8%        │    │   │
│  │  │  Photography       │  ₹50,000  │  5%        │    │   │
│  │  │  Makeup            │  ₹30,000  │  3%        │    │   │
│  │  │  Tent House        │  ₹60,000  │  6%        │    │   │
│  │  │  DJ/Music          │  ₹20,000  │  2%        │    │   │
│  │  │  Misc (Gifts, etc.)│  ₹60,000  │  6%        │    │   │
│  │  ├────────────────────┼───────────┼────────────┤    │   │
│  │  │  TOTAL ALLOCATED   │  ₹7,00,000│  70%       │    │   │
│  │  │  BUFFER (Emergency)│  ₹3,00,000│  30%       │    │   │
│  │  └────────────────────┴───────────┴────────────┘    │   │
│  │                                                      │   │
│  │  💡 AI SUGGESTIONS:                                  │   │
│  │  • "Patna mein 200 guest ke liye ₹2.5L hall best    │   │
│  │     option hai. ABC Banquet recommended."           │   │
│  │  • "Food per plate ₹750 reasonable hai Patna mein"  │   │
│  │  • "Decoration mein ₹20,000 bacha sakte hain        │   │
│  │     basic theme lekar"                              │   │
│  │                                                      │   │
│  │  [✅ Use This Plan]  [✏ Modify]  [🔄 Regenerate]  │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 26.2 AI Package Recommendation (Module 24)

```
┌────────────────────────────────────────────────────────────┐
│  AI PACKAGE RECOMMENDATION                                │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  USER INPUT:                                               │
│  ┌────────────────────────────────────────────────────┐   │
│  │  "Budget ₹5 lakh, 150 guests, wedding in Gaya"      │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  AI RECOMMENDS PACKAGES:                                   │
│  ┌────────────────────────────────────────────────────┐   │
│  │  🤖 AI RECOMMENDED PACKAGES                          │   │
│  │                                                      │   │
│  │  🥇 BEST VALUE (₹4,80,000)                          │   │
│  │  ┌────────────────────────────────────────────────┐ │   │
│  │  │  Hall: XYZ Palace, Gaya (⭐ 4.5)               │ │   │
│  │  │  Food: Veg + Non-Veg (₹600/plate)              │ │   │
│  │  │  Decoration: Premium Theme                       │ │   │
│  │  │  Photography: Standard Package                   │ │   │
│  │  │  DJ: Included                                    │ │   │
│  │  │  Savings: ₹20,000 (vs individual booking)       │ │   │
│  │  └────────────────────────────────────────────────┘ │   │
│  │  [🛒 Book This Package]                             │   │
│  │                                                      │   │
│  │  🥈 BUDGET OPTION (₹3,50,000)                       │   │
│  │  ┌────────────────────────────────────────────────┐ │   │
│  │  │  Hall: PQR Garden, Gaya (⭐ 4.2)               │ │   │
│  │  │  Food: Veg only (₹500/plate)                   │ │   │
│  │  │  Decoration: Basic                               │ │   │
│  │  │  Photography: Basic Package                      │ │   │
│  │  │  DJ: Not included                                │ │   │
│  │  └────────────────────────────────────────────────┘ │   │
│  │  [🛒 Book This Package]                             │   │
│  │                                                      │   │
│  │  🥉 LUXURY OPTION (₹6,50,000)                       │   │
│  │  ┌────────────────────────────────────────────────┐ │   │
│  │  │  Hall: ABC Banquet, Gaya (⭐ 4.8)              │ │   │
│  │  │  Food: Premium Menu (₹800/plate)               │ │   │
│  │  │  Decoration: Luxury Theme                        │ │   │
│  │  │  Photography: Premium + Drone                    │ │   │
│  │  │  DJ: Premium Sound + Lighting                    │ │   │
│  │  │  Makeup: Bridal Package included               │ │   │
│  │  └────────────────────────────────────────────────┘ │   │
│  │  [🛒 Book This Package]                             │   │
│  │                                                      │   │
│  │  💡 AI Note: "Aapka budget ₹5L hai. Best Value    │   │
│  │     package ₹4.8L mein sab kuch mil jayega.        │   │
│  │     ₹20,000 bacha sakte hain."                     │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

### 26.3 AI Search (Module 25)

```
┌────────────────────────────────────────────────────────────┐
│  AI SEARCH                                                │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  NATURAL LANGUAGE SEARCH:                                  │
│  ┌────────────────────────────────────────────────────┐   │
│  │  Search: "Patna mein 500 guest ka AC banquet hall   │   │
│  │           jahan parking ho aur veg non veg dono     │   │
│  │           mile, budget 2 lakh"                      │   │
│  └────────────────────────────────────────────────────┘   │
│                            ↓                               │
│  AI UNDERSTANDS & SEARCHES:                                │
│  ┌────────────────────────────────────────────────────┐   │
│  │  🤖 AI Search Results                                │   │
│  │                                                      │   │
│  │  Parsed Query:                                       │   │
│  │  • Location: Patna                                   │   │
│  │  • Capacity: 500 guests                              │   │
│  │  • Type: AC Banquet Hall                             │   │
│  │  • Parking: Required                                 │   │
│  │  • Food: Veg + Non-Veg                               │   │
│  │  • Budget: ₹2,00,000                                 │   │
│  │                                                      │   │
│  │  Found 5 matching results:                           │   │
│  │                                                      │   │
│  │  1. ABC Banquet Hall ⭐ 4.7                          │   │
│  │     ✅ 500+ capacity | ✅ AC | ✅ Parking 100 cars   │   │
│  │     ✅ Veg+Non-Veg | 💰 ₹1,80,000 (within budget)   │   │
│  │     [🛒 View Details]                                  │   │
│  │                                                      │   │
│  │  2. XYZ Palace ⭐ 4.5                                │   │
│  │     ✅ 600 capacity | ✅ AC | ✅ Parking 80 cars     │   │
│  │     ✅ Veg+Non-Veg | 💰 ₹1,90,000 (within budget)   │   │
│  │     [🛒 View Details]                                  │   │
│  │                                                      │   │
│  │  3. PQR Garden ⭐ 4.3                                │   │
│  │     ❌ Open Lawn (not AC) | ✅ Parking 150 cars      │   │
│  │     ✅ Veg+Non-Veg | 💰 ₹1,50,000 (under budget)   │   │
│  │     [🛒 View Details]                                  │   │
│  │                                                      │   │
│  │  💡 AI Suggestion: "ABC Banquet Hall aapke budget   │   │
│  │     aur requirements ke liye best match hai."      │   │
│  └────────────────────────────────────────────────────┘   │
│                                                            │
│  VOICE SEARCH SUPPORT:                                     │
│  • User can speak in Hindi/English                        │
│  • AI converts speech to text                             │
│  • Processes natural language                             │
│  • Shows results                                          │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 27. BOOKING ENGINE & PAYMENT SYSTEM (ENHANCED)

### 27.1 Booking Types (Updated)

```
1. INSTANT BOOKING (Rooms, Salon)
   └── User books → Auto confirmed → Payment to escrow → Vendor notified

2. REQUEST BOOKING (Banquet Halls, Tent House)
   └── User requests → Vendor approves → Quote negotiation → Agreement → Payment to escrow

3. QUOTE BOOKING (Large Events, Custom Packages)
   └── User requests quote → Vendor sends custom price → Negotiation → Final quote → Agreement → Milestone payment to escrow

4. MILESTONE BOOKING (All large services)
   └── Multi-step payment → Escrow at each step → Auto-release on milestone completion
```

### 27.2 Payment Flow (With Escrow)

```
┌────────────────────────────────────────────────────────────┐
│  PAYMENT SYSTEM (WITH ESCROW)                             │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Payment Modes:                                            │
│  • UPI (Google Pay, PhonePe, PayTM)                       │
│  • Credit/Debit Cards                                     │
│  • Net Banking                                            │
│  • Wallets (PayTM, Mobikwik)                              │
│  • Cash on Delivery (COD) - Limited                       │
│                                                            │
│  Payment Structure:                                        │
│  • Full Payment (100% advance to escrow)                  │
│  • Partial Payment (Milestone-based to escrow)            │
│  • Pay at Venue (for small services, no escrow)          │
│                                                            │
│  Escrow Process:                                           │
│  User → Payment Gateway → Escrow Wallet → Milestone Done →│
│  → Auto Release to Vendor (after commission deduction)    │
│                                                            │
│  Commission Structure:                                     │
│  • Platform takes 10-20% commission per booking           │
│  • Vendor gets 80-90% (after TDS)                         │
│  • Commission varies by category                        │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 28. NOTIFICATION SYSTEM (ENHANCED)

```
┌────────────────────────────────────────────────────────────┐
│  NOTIFICATIONS (Push + SMS + Email + WhatsApp)            │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  FOR USER:                                                 │
│  • Booking Confirmed                                       │
│  • Payment Successful (Escrow confirmation)               │
│  • Milestone Payment Reminder (24hrs before due)          │
│  • Vendor accepted request                                 │
│  • Quote received from vendor                              │
│  • Site visit confirmed                                    │
│  • Agreement ready for signature                          │
│  • Milestone completed (payment released)                 │
│  • Special offers nearby                                   │
│  • Review reminder (after event)                          │
│  • Budget alert (over 80% spent)                          │
│  • Event day reminder (24 hours before)                   │
│                                                            │
│  FOR VENDOR:                                               │
│  • New Booking Request                                     │
│  • New Quote Request                                       │
│  • Site Visit Request                                      │
│  • Payment Received (Escrow confirmation)                 │
│  • Milestone Payment Released (to bank)                   │
│  • User cancelled booking                                  │
│  • Review received                                         │
│  • Payout processed (auto-settlement)                     │
│  • Featured listing expiring                             │
│  • Lead available for purchase                           │
│                                                            │
│  FOR ADMIN:                                                │
│  • New Vendor Registration                                │
│  • High-value booking (>₹5L)                              │
│  • Dispute raised                                          │
│  • Escrow balance low                                      │
│  • Auto-settlement failed                                  │
│  • System alerts                                           │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 29. REVIEW & RATING SYSTEM (ENHANCED)

```
Rating Categories (per service type):

For Rooms/Hotels:
• Cleanliness ⭐
• Location ⭐
• Value for Money ⭐
• Amenities ⭐
• Staff Behavior ⭐

For Banquet Halls:
• Food Quality ⭐
• Decoration ⭐
• Service ⭐
• Value for Money ⭐
• Ambiance ⭐

For Salon/Makeup:
• Skill/Quality ⭐
• Products Used ⭐
• Punctuality ⭐
• Value for Money ⭐
• Behavior ⭐

Review Features:
• Photo upload (up to 5 photos)
• Video review (optional)
• Verified booking badge (only after completed booking)
• Helpful/Not helpful votes
• Admin moderation
• Vendor response option
• AI sentiment analysis (positive/negative keywords)
• Review weight based on verified status
```

---

## 30. TECHNOLOGY STACK

```
┌────────────────────────────────────────────────────────────┐
│  TECHNOLOGY STACK                                         │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  FRONTEND:                                                 │
│  • User App: React Native / Flutter (iOS + Android)       │
│  • Web: React.js / Next.js                                │
│  • Vendor App: React Native / Flutter                     │
│  • Admin Panel: React.js + Material UI / Ant Design     │
│                                                            │
│  BACKEND:                                                  │
│  • Node.js / Python Django / Java Spring Boot             │
│  • REST API / GraphQL                                      │
│  • Microservices Architecture                              │
│                                                            │
│  DATABASE:                                                 │
│  • PostgreSQL (Primary Database)                          │
│  • MongoDB (Logs, Notifications, Chat)                  │
│  • Redis (Caching, Sessions, Real-time)                 │
│  • Elasticsearch (Search, AI recommendations)           │
│                                                            │
│  CLOUD & STORAGE:                                          │
│  • AWS / Google Cloud / Azure                             │
│  • S3 / Cloud Storage (Images/Videos)                     │
│  • CDN for fast image delivery                            │
│                                                            │
│  PAYMENT GATEWAY:                                          │
│  • Razorpay / PayU / Stripe                               │
│  • Escrow integration                                     │
│                                                            │
│  MAPS & LOCATION:                                        │
│  • Google Maps API                                        │
│  • Mapbox                                                 │
│                                                            │
│  NOTIFICATIONS:                                            │
│  • Firebase Cloud Messaging (FCM)                         │
│  • Twilio (SMS)                                           │
│  • SendGrid (Email)                                       │
│  • WhatsApp Business API                                  │
│                                                            │
│  AI/ML:                                                    │
│  • OpenAI / Google Gemini (NLP for search)                │
│  • TensorFlow / PyTorch (Recommendations)                 │
│  • Elasticsearch (Semantic search)                        │
│                                                            │
│  ANALYTICS:                                                │
│  • Google Analytics                                       │
│  • Mixpanel                                               │
│  • Custom Dashboards                                      │
│                                                            │
│  SECURITY:                                                 │
│  • SSL Encryption (HTTPS)                                 │
│  • JWT Authentication                                     │
│  • Rate Limiting                                          │
│  • Data Encryption at Rest                                │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 31. SECURITY & COMPLIANCE

```
• SSL Encryption (HTTPS)
• PCI DSS Compliance for payments
• GDPR / Data Privacy compliance
• KYC for vendors
• Document verification
• Fraud detection system
• Rate limiting on APIs
• Data backup (daily, weekly, monthly)
• Two-factor authentication (2FA)
• Escrow security (segregated accounts)
• TDS compliance (Section 194-O)
• GST compliance (invoicing)
• Digital signature compliance (IT Act 2000)
```

---

## 32. DEVELOPMENT PHASES (UPDATED)

```
┌────────────────────────────────────────────────────────────┐
│  PHASE 1: MVP (4-5 Months)                                │
│  • User App (Basic search, book, pay)                     │
│  • Vendor Panel (Basic profile, bookings)                 │
│  • Admin Panel (Basic management)                         │
│  • Rooms/Hotels + Banquet Halls only                      │
│  • Basic Payment Gateway                                  │
│  • Basic Escrow (simple hold)                            │
│                                                            │
│  PHASE 2: CORE FEATURES (3-4 Months)                    │
│  • Multi-Step Payment System                            │
│  • Milestone Booking Workflow                             │
│  • Quote & Negotiation System                             │
│  • Site Visit Management                                  │
│  • Availability Blocking Engine                         │
│  • Package Builder                                        │
│  • Add Salon, Tent House categories                       │
│  • Advanced filters & search                              │
│  • Review & Rating system                                 │
│  • Chat system                                            │
│                                                            │
│  PHASE 3: ADVANCED FEATURES (3-4 Months)                  │
│  • Dynamic Pricing Engine                                 │
│  • Booking Agreement System                               │
│  • Refund & Cancellation Engine                           │
│  • Multiple Branch & Hall Management                      │
│  • Staff Allocation                                       │
│  • Compare System                                         │
│  • Event Planner Dashboard                                │
│  • Budget Planner                                         │
│  • Escrow Wallet (Full)                                   │
│  • Auto Settlement Engine                                 │
│  • Add Photography, Catering, DJ                        │
│                                                            │
│  PHASE 4: AI & SCALE (3-4 Months)                         │
│  • AI Budget Planner                                      │
│  • AI Package Recommendation                              │
│  • AI Search (Natural Language)                         │
│  • TDS & GST Settlement                                   │
│  • Featured Listing Engine                                │
│  • Lead Boost Package                                     │
│  • Referral Program                                       │
│  • Multi-city expansion                                   │
│  • Loyalty program                                        │
│                                                            │
│  PHASE 5: OPTIMIZATION (Ongoing)                          │
│  • Performance tuning                                     │
│  • New features based on feedback                         │
│  • International expansion                                │
│  • IPO preparation                                        │
└────────────────────────────────────────────────────────────┘
```

---

## 33. TEAM REQUIREMENTS (UPDATED)

```
• Project Manager: 1
• Product Manager: 1
• UI/UX Designers: 3
• Frontend Developers: 4-5
• Backend Developers: 5-6
• Mobile App Developers: 3-4
• AI/ML Engineer: 2
• QA Engineers: 3
• DevOps Engineer: 2
• Business Analyst: 2
• Marketing Team: 5-6
• Customer Support: 8-10
• Legal/Compliance: 1-2
• Data Analyst: 2
```

---

## 34. ESTIMATED BUDGET (UPDATED)

```
┌────────────────────────────────────────────────────────────┐
│  DEVELOPMENT COST (Approximate)                           │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  Phase 1 (MVP):         ₹35-45 Lakhs                      │
│  Phase 2 (Core):      ₹30-40 Lakhs                      │
│  Phase 3 (Advanced):  ₹35-45 Lakhs                      │
│  Phase 4 (AI & Scale):₹25-35 Lakhs                      │
│                                                            │
│  TOTAL INITIAL:         ₹1.25 - 1.65 Crore               │
│                                                            │
│  Monthly Operational:   ₹10-15 Lakhs                      │
│  (Server, Staff, Marketing, Escrow float)                │
│                                                            │
│  Escrow Float Capital:  ₹50-100 Lakhs                     │
│  (For holding payments before settlement)                │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 35. REVENUE MODEL (UPDATED)

```
┌────────────────────────────────────────────────────────────┐
│  REVENUE STREAMS                                          │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  1. COMMISSION (Primary)                                  │
│     • Rooms/Hotels: 10-15% per booking                   │
│     • Banquet Halls: 10-20% per booking                   │
│     • Salon/Makeup: 15-20% per booking                    │
│     • Tent House: 10-15% per booking                      │
│     • Photography: 15-20% per booking                     │
│                                                            │
│  2. LISTING FEES                                          │
│     • Premium listing: ₹500-2,500/month                   │
│     • Featured placement                                  │
│                                                            │
│  3. ADVERTISEMENT                                         │
│     • Banner ads on app/web                               │
│     • Sponsored listings                                  │
│     • Push notification ads                               │
│                                                            │
│  4. SUBSCRIPTION PLANS (For Vendors)                      │
│     • Basic: Free (limited listings)                      │
│     • Pro: ₹999/month (unlimited + analytics)             │
│     • Premium: ₹2,999/month (priority support + featured)│
│                                                            │
│  5. LEAD BOOST                                            │
│     • Basic Lead: ₹50                                     │
│     • Premium Lead: ₹500                                │
│     • Lead packages: ₹1,000 - ₹30,000                   │
│                                                            │
│  6. VALUE-ADDED SERVICES                                  │
│     • Professional photography for vendor                 │
│     • Verified badge                                      │
│     • Insurance for bookings                              │
│     • Event planning assistance                           │
│                                                            │
│  7. ESCROW INTEREST (Future)                              │
│     • Interest on escrow float (compliance permitting)    │
│                                                            │
└────────────────────────────────────────────────────────────┘
```

---

## 36. COMPETITIVE ADVANTAGE (UPDATED)

```
✅ One-stop platform for ALL event needs
✅ Multi-Step Payment with Escrow protection
✅ Milestone-based booking workflow
✅ Quote & Negotiation system
✅ Site Visit management
✅ Availability Blocking Engine (no double booking)
✅ Package Customization Builder
✅ Dynamic Pricing (seasonal, demand-based)
✅ Booking Agreement system (legally binding)
✅ Advanced Refund & Cancellation engine
✅ Multiple Branch & Hall management
✅ Staff Allocation system
✅ Compare vendors side-by-side
✅ Event Planner Dashboard
✅ AI Budget Planner & Package Recommendation
✅ AI Natural Language Search
✅ Auto Settlement engine
✅ TDS & GST compliance
✅ Featured Listing & Lead Boost
✅ Referral Program
✅ Verified vendors with document check
✅ Transparent pricing (no hidden charges)
✅ Secure payments with escrow
✅ 24/7 customer support
✅ Multi-language support
✅ Loyalty rewards program
```

---

## 37. FUTURE ROADMAP (UPDATED)

```
• 2024 Q1-Q2: MVP Launch (Delhi NCR, Patna)
• 2024 Q3-Q4: Core Features + Multi-city (Mumbai, Bangalore, Hyderabad)
• 2025 Q1: Advanced Features + AI Launch
• 2025 Q2: Scale + TDS/GST full compliance
• 2025 Q3: Event Planning Tools + Insurance
• 2025 Q4: International markets (Dubai, Singapore)
• 2026: Vendor financing/loans
• 2026 Q4: IPO preparation
```

---

## CONCLUSION

Ye platform **OYO ke successful model** ko extend karke banaya gaya hai, jisme sirf rooms nahi balki **poore event ecosystem** ko cover kiya gaya hai. User ko ek jagah par **hall booking, makeup artist, tent house, photography, catering, DJ** sab kuch mil jayega.

**Sabse Important Modules (Top Priority):**
1. ✅ Multi-Step Payment System
2. ✅ Milestone Booking Workflow
3. ✅ Quote & Negotiation System
4. ✅ Site Visit Management
5. ✅ Package Builder
6. ✅ Availability Blocking Engine
7. ✅ Escrow Wallet
8. ✅ Multiple Branch & Hall Management
9. ✅ Dynamic Pricing Engine
10. ✅ Booking Agreement System
11. ✅ Auto Settlement Engine
12. ✅ Compare & Budget Planner
13. ✅ AI Search & AI Package Recommendation
14. ✅ Refund & Cancellation Workflow
15. ✅ TDS & GST Settlement
16. ✅ Featured Listing & Lead Boost
17. ✅ Referral Program
18. ✅ Staff Allocation

Ye sab modules milke ek **world-class, professional platform** banate hain jo India ke event industry ko digitally transform kar sakta hai.

---

**Document Prepared By:** Technical Team
**Date:** June 2026
**Version:** 2.0 (Advanced Complete)
**Confidentiality:** Strictly Confidential

---
