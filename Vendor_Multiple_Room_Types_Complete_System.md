
# VENDOR MULTIPLE SERVICE MANAGEMENT SYSTEM
## Complete Detail - Room Types, Amenities, Pricing, Selection Flow

---

## 1. VENDOR ROOM MANAGEMENT SYSTEM

### 1.1 Vendor Dashboard - Add Room Types

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  VENDOR DASHBOARD - ROOM MANAGEMENT                                         │
│  Hotel: Sunshine Residency, Patna                                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  📋 MY ROOM TYPES                                                           │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  [➕ Add New Room Type]                                               │   │
│  │                                                                       │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────┐  │   │
│  │  │ 🛏️ SINGLE    │  │ 🛏️🛏️ DOUBLE   │  │ ⭐ DELUXE    │  │ 👑 SUITE  │  │   │
│  │  │ Room         │  │ Room         │  │ Room         │  │ Room     │  │   │
│  │  │              │  │              │  │              │  │          │  │   │
│  │  │ ₹999/night   │  │ ₹1,499/night │  │ ₹2,499/night │  │ ₹4,999/  │  │   │
│  │  │ 5 rooms      │  │ 8 rooms      │  │ 4 rooms      │  │ 2 rooms  │  │   │
│  │  │ [✏ Edit]     │  │ [✏ Edit]     │  │ [✏ Edit]     │  │ [✏ Edit] │  │   │
│  │  │ [🗑️ Delete]  │  │ [🗑️ Delete]  │  │ [🗑️ Delete]  │  │ [🗑️ Delete]│  │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘  └──────────┘  │   │
│  │                                                                       │   │
│  │  ┌──────────────┐  ┌──────────────┐                                   │   │
│  │  │ 👨‍👩‍👧 FAMILY    │  │ 🏢 EXECUTIVE  │                                   │   │
│  │  │ Room         │  │ Room         │                                   │   │
│  │  │              │  │              │                                   │   │
│  │  │ ₹3,499/night │  │ ₹5,999/night │                                   │   │
│  │  │ 3 rooms      │  │ 2 rooms      │                                   │   │
│  │  │ [✏ Edit]     │  │ [✏ Edit]     │                                   │   │
│  │  │ [🗑️ Delete]  │  │ [🗑️ Delete]  │                                   │   │
│  │  └──────────────┘  └──────────────┘                                   │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. ADD/EDIT ROOM TYPE - COMPLETE FORM

### 2.1 Single Room Details

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  ADD ROOM TYPE - SINGLE ROOM                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  BASIC INFORMATION:                                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Room Type Name: [Single Room                    ]                 │   │
│  │  Room Code:      [SR-001                         ] (Auto-generated)│   │
│  │  Description:    [Cozy single room for solo travelers]              │   │
│  │  Total Rooms:    [5        ] (How many rooms of this type?)        │   │
│  │  Room Size:      [120     ] sq ft                                   │   │
│  │  Floor:          [1st, 2nd, 3rd                   ] (Select)       │   │
│  │  View:           [City View ▼]                                     │   │
│  │  Smoking:        [○ Yes  ● No]                                       │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ROOM PHOTOS:                                                               │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  [📤 Upload Photos]                                                  │   │
│  │                                                                       │   │
│  │  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐           │   │
│  │  │ [Photo]│ │ [Photo]│ │ [Photo]│ │ [Photo]│ │ [Photo]│           │   │
│  │  │  Main  │ │ Bed    │ │ Bath   │ │ View   │ │ Extra  │           │   │
│  │  │ [✓]    │ │ [✓]    │ │ [✓]    │ │ [✓]    │ │ [✓]    │           │   │
│  │  └────────┘ └────────┘ └────────┘ └────────┘ └────────┘           │   │
│  │                                                                       │   │
│  │  [🎥 Upload 360 Tour]  [🎬 Upload Video]                          │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  BED CONFIGURATION:                                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Bed Type: [Single Bed ▼]                                          │   │
│  │  Bed Size: [6ft x 3ft              ]                                │   │
│  │  Extra Bed: [○ Yes (₹500/night)  ● No]                            │   │
│  │  Mattress Type: [Spring ▼]                                         │   │
│  │  Pillow Count: [2        ]                                          │   │
│  │  Blanket: [● Yes  ○ No]                                            │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  AMENITIES (Single Room Specific):                                          │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  BATHROOM:                                                           │   │
│  │  ☑ Attached Bathroom              ☑ Hot Water (Geyser)            │   │
│  │  ☑ Western Toilet                 ☑ Towels (2)                    │   │
│  │  ☑ Toiletries (Soap, Shampoo)     ☑ Hair Dryer                    │   │
│  │  ☐ Bathtub                        ☐ Jacuzzi                       │   │
│  │                                                                       │   │
│  │  ENTERTAINMENT:                                                      │   │
│  │  ☑ LED TV (32 inch)               ☑ Cable/DTH Connection          │   │
│  │  ☐ Smart TV                       ☐ Netflix/Prime               │   │
│  │  ☐ Music System                   ☐ Gaming Console              │   │
│  │                                                                       │   │
│  │  COMFORT:                                                            │   │
│  │  ☑ Air Conditioner (AC)           ☑ Ceiling Fan                 │   │
│  │  ☑ Wardrobe/Closet                ☑ Dressing Table                │   │
│  │  ☑ Chair & Study Table            ☑ Luggage Rack                  │   │
│  │  ☐ Sofa                           ☐ Mini Fridge                 │   │
│  │                                                                       │   │
│  │  TECHNOLOGY:                                                         │   │
│  │  ☑ Free WiFi (High Speed)         ☑ Power Backup                │   │
│  │  ☑ Charging Points (2)            ☑ Intercom                    │   │
│  │  ☐ Work Desk with Lamp            ☐ Laptop Safe                 │   │
│  │                                                                       │   │
│  │  SAFETY:                                                             │   │
│  │  ☑ Room Lock (Digital)            ☑ Smoke Detector             │   │
│  │  ☑ First Aid Kit                  ☑ Emergency Exit Map           │   │
│  │  ☐ Fire Extinguisher (in room)    ☐ CCTV in Corridor           │   │
│  │                                                                       │   │
│  │  OTHER:                                                              │   │
│  │  ☑ Room Service                   ☑ Daily Housekeeping          │   │
│  │  ☑ Laundry Service (Paid)         ☑ Newspaper                   │   │
│  │  ☐ Balcony                        ☐ Kitchenette                 │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  PRICING CONFIGURATION:                                                     │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                                                                       │   │
│  │  BASE PRICING:                                                       │   │
│  │  ┌─────────────────┬───────────┬──────────────────────────────┐   │   │
│  │  │  Rate Type      │  Price    │  Description                 │   │   │
│  │  ├─────────────────┼───────────┼──────────────────────────────┤   │   │
│  │  │  Base Price     │ ₹999     │  Normal day rate             │   │   │
│  │  │  Weekend Price  │ ₹1,299   │  Friday-Sunday               │   │   │
│  │  │  Holiday Price  │ ₹1,499   │  Public holidays             │   │   │
│  │  │  Peak Season    │ ₹1,799   │  Nov-Feb, Oct               │   │   │
│  │  │  Off Season     │ ₹799     │  Apr-Jun (Summer)            │   │   │
│  │  └─────────────────┴───────────┴──────────────────────────────┘   │   │
│  │                                                                       │   │
│  │  DYNAMIC PRICING RULES:                                              │   │
│  │  ☑ Enable Dynamic Pricing                                           │   │
│  │  • 30+ days advance: -10% discount                                  │   │
│  │  • < 7 days booking: +15% premium                                   │   │
│  │  • Last minute (< 1 day): +25% premium                              │   │
│  │                                                                       │   │
│  │  EXTRA CHARGES:                                                      │   │
│  │  ┌─────────────────┬───────────┬──────────────────────────────┐   │   │
│  │  │  Service        │  Price    │  Mandatory/Optional          │   │   │
│  │  ├─────────────────┼───────────┼──────────────────────────────┤   │   │
│  │  │  Extra Bed      │ ₹500     │  Optional                    │   │   │
│  │  │  Breakfast      │ ₹200     │  Optional                    │   │   │
│  │  │  Airport Pickup │ ₹800     │  Optional                    │   │   │
│  │  │  Late Check-out │ ₹300     │  Optional (till 2 PM)      │   │   │
│  │  │  Early Check-in │ ₹300     │  Optional (from 10 AM)     │   │   │
│  │  └─────────────────┴───────────┴──────────────────────────────┘   │   │
│  │                                                                       │   │
│  │  TAXES:                                                              │   │
│  │  GST: [18% ▼] (Applied on total)                                    │   │
│  │                                                                       │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  OCCUPANCY RULES:                                                           │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Max Adults: [1        ]                                            │   │
│  │  Max Children: [1        ] (Free if < 5 years)                      │   │
│  │  Max Occupancy: [2        ] (Adults + Children)                    │   │
│  │                                                                       │   │
│  │  Check-in Time: [12:00 PM]                                          │   │
│  │  Check-out Time: [11:00 AM]                                         │   │
│  │  Early Check-in: [Available with charge ▼]                          │   │
│  │  Late Check-out: [Available with charge ▼]                          │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  CANCELLATION POLICY:                                                       │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Free Cancellation: [24 hours before check-in ▼]                    │   │
│  │                                                                       │   │
│  │  Refund Rules:                                                       │   │
│  │  • 48+ hours before: 100% refund                                    │   │
│  │  • 24-48 hours: 75% refund                                          │   │
│  │  • < 24 hours: 50% refund                                           │   │
│  │  • No-show: 0% refund                                               │   │
│  │                                                                       │   │
│  │  Non-Refundable: [○ Yes  ● No] (If yes, no refund at all)        │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  HOUSE RULES:                                                               │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  ☑ No Smoking inside room                                           │   │
│  │  ☑ No Pets allowed                                                  │   │
│  │  ☑ No Outside Food (Restaurant available)                           │   │
│  │  ☑ ID Proof mandatory at check-in                                   │   │
│  │  ☑ Local ID accepted                                                │   │
│  │  ☐ Couple Friendly (Need marriage proof)                            │   │
│  │  ☑ Unmarried couples allowed                                        │   │
│  │  ☑ Guest visitors allowed (till 8 PM)                               │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  [💾 Save Draft]  [👁️ Preview]  [✅ Publish Room Type]                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. DOUBLE ROOM DETAILS (Different from Single)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  ADD ROOM TYPE - DOUBLE ROOM                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  BASIC INFORMATION:                                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Room Type Name: [Double Room                    ]                 │   │
│  │  Room Code:      [DR-001                         ] (Auto-generated)│   │
│  │  Description:    [Spacious double room for couples or friends]      │   │
│  │  Total Rooms:    [8        ] (How many rooms of this type?)        │   │
│  │  Room Size:      [180     ] sq ft                                   │   │
│  │  Floor:          [1st, 2nd, 3rd, 4th              ] (Select)       │   │
│  │  View:           [Garden View ▼]                                   │   │
│  │  Smoking:        [○ Yes  ● No]                                       │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  BED CONFIGURATION:                                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Bed Type: [Queen Size Bed ▼]                                        │   │
│  │  Bed Size: [6.5ft x 5ft            ]                                │   │
│  │  Extra Bed: [● Yes (₹500/night)  ○ No]                            │   │
│  │  Mattress Type: [Memory Foam ▼]                                     │   │
│  │  Pillow Count: [4        ] (2 per person)                         │   │
│  │  Blanket: [● Yes  ○ No]                                            │   │
│  │                                                                       │   │
│  │  ☑ Two Side Tables (with lamp)                                    │   │
│  │  ☑ Two Chairs                                                       │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  AMENITIES (Double Room Specific - MORE than Single):                      │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  BATHROOM:                                                           │   │
│  │  ☑ Attached Bathroom                ☑ Hot Water (Geyser)          │   │
│  │  ☑ Western Toilet                   ☑ Towels (4)                    │   │
│  │  ☑ Toiletries (Soap, Shampoo, Conditioner)                         │   │
│  │  ☑ Hair Dryer                       ☑ Bathrobe (2)                │   │
│  │  ☑ Slippers (2 pairs)               ☐ Bathtub                   │   │
│  │                                                                       │   │
│  │  ENTERTAINMENT:                                                      │   │
│  │  ☑ LED TV (40 inch)                 ☑ Cable/DTH Connection        │   │
│  │  ☑ Smart TV (Netflix, Prime)        ☑ Music System              │   │
│  │  ☐ Gaming Console                   ☐ Projector                   │   │
│  │                                                                       │   │
│  │  COMFORT:                                                            │   │
│  │  ☑ Air Conditioner (AC)             ☑ Ceiling Fan                 │   │
│  │  ☑ Wardrobe/Closet (Large)          ☑ Dressing Table            │   │
│  │  ☑ Study Table (2)                  ☑ Luggage Rack (2)         │   │
│  │  ☑ Sofa (2-seater)                  ☑ Mini Fridge               │   │
│  │  ☑ Tea/Coffee Maker                 ☑ Electric Kettle           │   │
│  │                                                                       │   │
│  │  TECHNOLOGY:                                                         │   │
│  │  ☑ Free WiFi (High Speed)           ☑ Power Backup                │   │
│  │  ☑ Charging Points (4)              ☑ Intercom                    │   │
│  │  ☑ Work Desk with Lamp              ☑ Laptop Safe               │   │
│  │  ☑ Bluetooth Speaker                ☐ Smart Room Controls       │   │
│  │                                                                       │   │
│  │  SAFETY:                                                             │   │
│  │  ☑ Room Lock (Digital)              ☑ Smoke Detector             │   │
│  │  ☑ First Aid Kit                  ☑ Emergency Exit Map         │   │
│  │  ☑ Fire Extinguisher (in room)      ☑ CCTV in Corridor         │   │
│  │                                                                       │   │
│  │  OTHER:                                                              │   │
│  │  ☑ Room Service                   ☑ Daily Housekeeping        │   │
│  │  ☑ Laundry Service (Paid)         ☑ Newspaper                 │   │
│  │  ☑ Balcony                        ☐ Kitchenette               │   │
│  │  ☑ Welcome Drink (Complimentary)  ☑ Fruit Basket              │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  PRICING CONFIGURATION:                                                     │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                                                                       │   │
│  │  BASE PRICING:                                                       │   │
│  │  ┌─────────────────┬───────────┬──────────────────────────────┐   │   │
│  │  │  Rate Type      │  Price    │  Description                 │   │   │
│  │  ├─────────────────┼───────────┼──────────────────────────────┤   │   │
│  │  │  Base Price     │ ₹1,499   │  Normal day rate             │   │   │
│  │  │  Weekend Price  │ ₹1,899   │  Friday-Sunday               │   │   │
│  │  │  Holiday Price  │ ₹2,199   │  Public holidays             │   │   │
│  │  │  Peak Season    │ ₹2,499   │  Nov-Feb, Oct               │   │   │
│  │  │  Off Season     │ ₹1,199   │  Apr-Jun (Summer)            │   │   │
│  │  └─────────────────┴───────────┴──────────────────────────────┘   │   │
│  │                                                                       │   │
│  │  EXTRA CHARGES:                                                      │   │
│  │  ┌─────────────────┬───────────┬──────────────────────────────┐   │   │
│  │  │  Service        │  Price    │  Mandatory/Optional          │   │   │
│  │  ├─────────────────┼───────────┼──────────────────────────────┤   │   │
│  │  │  Extra Bed      │ ₹500     │  Optional                    │   │   │
│  │  │  Breakfast      │ ₹400     │  Optional (for 2)            │   │   │
│  │  │  Airport Pickup │ ₹800     │  Optional                    │   │   │
│  │  │  Late Check-out │ ₹400     │  Optional (till 2 PM)      │   │   │
│  │  │  Early Check-in │ ₹400     │  Optional (from 10 AM)     │   │   │
│  │  │  Candlelight Dinner│ ₹1,500  │  Optional (in room)        │   │   │
│  │  └─────────────────┴───────────┴──────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  OCCUPANCY RULES:                                                           │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Max Adults: [2        ]                                            │   │
│  │  Max Children: [2        ] (Free if < 5 years)                      │   │
│  │  Max Occupancy: [4        ] (Adults + Children)                    │   │
│  │                                                                       │   │
│  │  ☑ Couple Friendly (No extra questions)                             │   │
│  │  ☑ Honeymoon Package Available (₹2,999 with decoration)            │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  [💾 Save Draft]  [👁️ Preview]  [✅ Publish Room Type]                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. DELUXE ROOM DETAILS (Premium - More Amenities)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  ADD ROOM TYPE - DELUXE ROOM                                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  BASIC INFORMATION:                                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Room Type Name: [Deluxe Room                      ]                 │   │
│  │  Room Code:      [DLX-001                        ] (Auto-generated)│   │
│  │  Description:    [Premium deluxe room with luxury amenities]        │   │
│  │  Total Rooms:    [4        ] (How many rooms of this type?)        │   │
│  │  Room Size:      [250     ] sq ft                                   │   │
│  │  Floor:          [3rd, 4th                        ] (Select)       │   │
│  │  View:           [Pool View ▼]                                     │   │
│  │  Smoking:        [○ Yes  ● No]                                       │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  BED CONFIGURATION:                                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Bed Type: [King Size Bed ▼]                                         │   │
│  │  Bed Size: [7ft x 6ft              ]                                │   │
│  │  Extra Bed: [● Yes (₹700/night)  ○ No]                            │   │
│  │  Mattress Type: [Orthopedic Memory Foam ▼]                        │   │
│  │  Pillow Count: [6        ] (Premium goose down)                   │   │
│  │  Blanket: [● Yes  ○ No] (Premium duvet)                            │   │
│  │                                                                       │   │
│  │  ☑ Two Side Tables (with designer lamp)                           │   │
│  │  ☑ Two Armchairs                                                    │   │
│  │  ☑ Coffee Table                                                     │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  AMENITIES (Deluxe Room - LUXURY):                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  BATHROOM:                                                           │   │
│  │  ☑ Attached Bathroom (Marble finish)  ☑ Hot Water (Instant)         │   │
│  │  ☑ Western Toilet (Premium)           ☑ Towels (6 - Premium)      │   │
│  │  ☑ Toiletries (Luxury brands)         ☑ Hair Dryer (Professional)│   │
│  │  ☑ Bathrobe (2 - Premium)             ☑ Slippers (2 - Premium)   │   │
│  │  ☑ Bathtub                            ☑ Jacuzzi Shower           │   │
│  │  ☑ Premium Shampoo, Conditioner, Body Wash                        │   │
│  │                                                                       │   │
│  │  ENTERTAINMENT:                                                      │   │
│  │  ☑ LED TV (50 inch - 4K)            ☑ Cable/DTH (HD)            │   │
│  │  ☑ Smart TV (Netflix, Prime, Hotstar) ☑ Music System (Bose)    │   │
│  │  ☐ Gaming Console                   ☐ Projector                   │   │
│  │                                                                       │   │
│  │  COMFORT:                                                            │   │
│  │  ☑ Air Conditioner (Split - Silent) ☑ Ceiling Fan                 │   │
│  │  ☑ Wardrobe/Closet (Walk-in)        ☑ Dressing Table (Large)   │   │
│  │  ☑ Study Table (Executive)          ☑ Luggage Rack (2)         │   │
│  │  ☑ Recliner Chair                     ☑ Ottoman                 │   │
│  │                                                                       │   │
│  │  TECHNOLOGY:                                                         │   │
│  │  ☑ Free WiFi (Ultra High Speed)     ☑ Power Backup                │   │
│  │  ☑ Charging Points (6)                ☑ Intercom                    │   │
│  │  ☑ Work Desk with Lamp              ☑ Laptop Safe               │   │
│  │  ☑ Wireless Charging Pad             ☑ Smart Mirror            │   │
│  │  ☑ Voice Assistant (Alexa/Google)     ☑ Robot Vacuum           │   │
│  │                                                                       │   │
│  │  SAFETY:                                                             │   │
│  │  ☑ Room Lock (Biometric)              ☑ Smoke Detector         │   │
│  │  ☑ First Aid Kit (Premium)            ☑ Emergency Exit Map      │   │
│  │  ☑ Fire Extinguisher                  ☑ CCTV in Corridor        │   │
│  │  ☑ Safe Deposit Box (Large)           ☑ Panic Button           │   │
│  │                                                                       │   │
│  │  OTHER:                                                              │   │
│  │  ☑ Butler Service (24/7)              ☑ Daily Housekeeping      │   │
│  │  ☑ Laundry (Complimentary)            ☑ Newspaper + Magazine    │   │
│  │  ☑ Balcony (Private)                  ☑ Private Dining Setup   │   │
│  │  ☑ Welcome Champagne                  ☑ Gourmet Fruit Basket  │   │
│  │  ☑ Complimentary Breakfast (Room)     ☑ Evening Cocktails     │   │
│  │  ☑ Complimentary Airport Transfer     ☑ Spa Access (Free)    │   │
│  │  ☑ Gym Access (Personal Trainer)      ☑ Pool Access (Private)  │   │
│  │  ☑ Late Check-out (4 PM)              ☑ Early Check-in (8 AM) │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  PRICING CONFIGURATION:                                                     │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                                                                       │   │
│  │  BASE PRICING:                                                       │   │
│  │  ┌─────────────────┬───────────┬──────────────────────────────┐   │   │
│  │  │  Rate Type      │  Price    │  Description                 │   │   │
│  │  ├─────────────────┼───────────┼──────────────────────────────┤   │   │
│  │  │  Base Price     │ ₹2,499   │  Normal day rate             │   │   │
│  │  │  Weekend Price  │ ₹3,199   │  Friday-Sunday               │   │   │
│  │  │  Holiday Price  │ ₹3,499   │  Public holidays             │   │   │
│  │  │  Peak Season    │ ₹3,999   │  Nov-Feb, Oct               │   │   │
│  │  │  Off Season     │ ₹1,999   │  Apr-Jun (Summer)            │   │   │
│  │  └─────────────────┴───────────┴──────────────────────────────┘   │   │
│  │                                                                       │   │
│  │  ALL INCLUSIVE: Everything included in price!                        │   │
│  │  No extra charges for any service!                                   │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  OCCUPANCY RULES:                                                           │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Max Adults: [2        ]                                            │   │
│  │  Max Children: [2        ] (Free if < 12 years)                     │   │
│  │  Max Occupancy: [4        ] (Adults + Children)                    │   │
│  │                                                                       │   │
│  │  ☑ VIP Guest Services                                               │   │
│  │  ☑ Personal Concierge                                               │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  [💾 Save Draft]  [👁️ Preview]  [✅ Publish Room Type]                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 5. COMPARISON: SINGLE vs DOUBLE vs DELUXE vs SUITE

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  ROOM TYPE COMPARISON TABLE                                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┬───────────┬───────────┬───────────┬──────────────────┐  │
│  │  FEATURE     │  SINGLE   │  DOUBLE   │  DELUXE   │  SUITE           │  │
│  ├──────────────┼───────────┼───────────┼───────────┼──────────────────┤  │
│  │  Room Size   │ 120 sq ft │ 180 sq ft │ 250 sq ft │ 500 sq ft        │  │
│  │  Bed         │ Single    │ Queen     │ King      │ King + Extra   │  │
│  │  Bed Size    │ 6x3 ft    │ 6.5x5 ft  │ 7x6 ft    │ 7x6 ft         │  │
│  │  Total Rooms │ 5         │ 8         │ 4         │ 2                │  │
│  │  Max Adults  │ 1         │ 2         │ 2         │ 4                │  │
│  │  Max Children│ 1         │ 2         │ 2         │ 2                │  │
│  │  Base Price  │ ₹999      │ ₹1,499    │ ₹2,499    │ ₹4,999           │  │
│  │  Weekend     │ ₹1,299    │ ₹1,899    │ ₹3,199    │ ₹6,499           │  │
│  │  TV          │ 32" LED   │ 40" LED   │ 50" 4K    │ 65" 4K Smart   │  │
│  │  AC          │ ☑         │ ☑         │ ☑         │ ☑ (Central)    │  │
│  │  WiFi        │ ☑         │ ☑         │ ☑ (Ultra) │ ☑ (Gigabit)    │  │
│  │  Mini Fridge │ ☐         │ ☑         │ ☑         │ ☑ (Full)       │  │
│  │  Bathtub     │ ☐         │ ☐         │ ☑         │ ☑ (Jacuzzi)    │  │
│  │  Balcony     │ ☐         │ ☐         │ ☑         │ ☑ (Private)    │  │
│  │  Breakfast   │ Optional  │ Optional  │ FREE      │ FREE (Room)    │  │
│  │  Airport     │ Optional  │ Optional  │ FREE      │ FREE           │  │
│  │  Room Service│ ☑         │ ☑         │ ☑ (24/7)  │ ☑ (Butler)     │  │
│  │  Spa Access  │ ☐         │ ☐         │ Discount  │ FREE           │  │
│  │  Gym Access  │ ☐         │ ☐         │ ☑         │ ☑ (Trainer)    │  │
│  │  Pool Access │ ☐         │ ☐         │ ☑         │ ☑ (Private)    │  │
│  │  Smart Room  │ ☐         │ ☐         │ ☑         │ ☑ (Voice)      │  │
│  │  Safe        │ ☐         │ ☑         │ ☑         │ ☑ (Large)      │  │
│  │  Extra Bed   │ ₹500      │ ₹500      │ ₹700      │ ₹1,000         │  │
│  │  Towels      │ 2         │ 4         │ 6         │ 8                │  │
│  │  Toiletries  │ Basic     │ Standard  │ Premium   │ Luxury (L'Occ) │  │
│  │  Pillow      │ 2         │ 4         │ 6         │ 8                │  │
│  │  Housekeeping│ Daily     │ Daily     │ Daily     │ Twice Daily    │  │
│  │  Newspaper   │ ☑         │ ☑         │ ☑         │ ☑ + Magazine   │  │
│  │  Late Check  │ ₹300      │ ₹400      │ FREE      │ FREE (4 PM)    │  │
│  │  Early Check │ ₹300      │ ₹400      │ FREE      │ FREE (8 AM)    │  │
│  │  Honeymoon   │ ☐         │ ☑         │ ☑         │ ☑ (Premium)    │  │
│  │  Couple      │ ☑         │ ☑         │ ☑         │ ☑              │  │
│  │  Local ID    │ ☑         │ ☑         │ ☑         │ ☑              │  │
│  │  Smoking     │ ☐         │ ☐         │ ☐         │ ☐              │  │
│  │  Pets        │ ☐         │ ☐         │ ☐         │ ☐              │  │
│  └──────────────┴───────────┴───────────┴───────────┴──────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 6. USER SEARCH & SELECTION FLOW

### 6.1 User Search Interface

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  USER APP - SEARCH ROOMS                                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  📍 Location: [Patna, Bihar                    ] [📍 Current Location]       │
│  📅 Check-in: [24 Jun 2026        ]  ⏰ Time: [12:00 PM ▼]                │
│  📅 Check-out: [25 Jun 2026       ]  ⏰ Time: [11:00 AM ▼]                │
│  👥 Guests: [2 Adults    ] [1 Child    ] [1 Room    ]                     │
│                                                                             │
│  [🔍 Search Rooms]                                                          │
│                                                                             │
│  ───────────────────────────────────────────────────────────────────────    │
│                                                                             │
│  FILTERS:                                                                   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Price: [₹500 ———●———— ₹5,000+]                                    │   │
│  │  Room Type: [☑ Single  ☑ Double  ☑ Deluxe  ☑ Suite  ☑ Family]   │   │
│  │  Star Rating: [☑ 3★  ☑ 4★  ☑ 5★]                                  │   │
│  │  Amenities: [☑ AC  ☑ WiFi  ☑ TV  ☑ Breakfast  ☑ Parking]          │   │
│  │  Property Type: [☑ Hotel  ☑ Resort  ☑ Guest House  ☑ PG]        │   │
│  │  More Filters: [Couple Friendly ▼] [Local ID ▼] [Payment ▼]      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  SORT BY: [Recommended ▼] [Price Low-High] [Rating] [Distance]            │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Search Results - Room Type Cards

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  SEARCH RESULTS - 15 Properties Found                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  🏨 SUNSHINE RESIDENCY - Patna ⭐ 4.5 (234 reviews)                        │
│  📍 Boring Road, Patna (2.5 km from center)                                  │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  AVAILABLE ROOM TYPES (for 2 Adults, 1 Child, 24-25 Jun):         │   │
│  │                                                                       │   │
│  │  ┌─────────────────────────────────────────────────────────────┐   │   │
│  │  │ 🛏️ SINGLE ROOM                                            │   │   │
│  │  │ ┌────────┐                                                │   │   │
│  │  │ │ [Photo]│  Room Size: 120 sq ft                          │   │   │
│  │  │ │        │  Bed: Single Bed (6x3 ft)                       │   │   │
│  │  │ │        │  Max: 1 Adult + 1 Child                         │   │   │
│  │  │ └────────┘                                                │   │   │
│  │  │  Amenities: AC ✅ | WiFi ✅ | TV ✅ | Breakfast ☐         │   │   │
│  │  │  ⚠️ NOT AVAILABLE for 2 Adults (Max 1 Adult)              │   │   │
│  │  │  [❌ Cannot Select]                                       │   │   │
│  │  └─────────────────────────────────────────────────────────────┘   │   │
│  │                                                                       │   │
│  │  ┌─────────────────────────────────────────────────────────────┐   │   │
│  │  │ 🛏️🛏️ DOUBLE ROOM                                           │   │   │
│  │  │ ┌────────┐                                                │   │   │
│  │  │ │ [Photo]│  Room Size: 180 sq ft                          │   │   │
│  │  │ │        │  Bed: Queen Bed (6.5x5 ft)                      │   │   │
│  │  │ │        │  Max: 2 Adults + 2 Children                     │   │   │
│  │  │ └────────┘                                                │   │   │
│  │  │  Amenities: AC ✅ | WiFi ✅ | TV ✅ | Mini Fridge ✅      │   │   │
│  │  │  Breakfast: Optional (+₹400)                              │   │   │
│  │  │  💰 ₹1,499/night (Base) | ₹1,899/night (Weekend)          │   │   │
│  │  │  [✅ SELECT THIS ROOM]                                    │   │   │
│  │  └─────────────────────────────────────────────────────────────┘   │   │
│  │                                                                       │   │
│  │  ┌─────────────────────────────────────────────────────────────┐   │   │
│  │  │ ⭐ DELUXE ROOM                                              │   │   │
│  │  │ ┌────────┐                                                │   │   │
│  │  │ │ [Photo]│  Room Size: 250 sq ft                          │   │   │
│  │  │ │        │  Bed: King Bed (7x6 ft)                         │   │   │
│  │  │ │        │  Max: 2 Adults + 2 Children                     │   │   │
│  │  │ └────────┘                                                │   │   │
│  │  │  Amenities: AC ✅ | WiFi ✅ | Smart TV ✅ | Mini Fridge ✅│   │   │
│  │  │  Bathtub ✅ | Balcony ✅ | Breakfast FREE                 │   │   │
│  │  │  💰 ₹2,499/night (Base) | ₹3,199/night (Weekend)        │   │   │
│  │  │  [✅ SELECT THIS ROOM]                                    │   │   │
│  │  └─────────────────────────────────────────────────────────────┘   │   │
│  │                                                                       │   │
│  │  ┌─────────────────────────────────────────────────────────────┐   │   │
│  │  │ 👑 PRESIDENTIAL SUITE                                       │   │   │
│  │  │ ┌────────┐                                                │   │   │
│  │  │ │ [Photo]│  Room Size: 500 sq ft                          │   │   │
│  │  │ │        │  Bed: King Bed + Living Room + Kitchenette      │   │   │
│  │  │ │        │  Max: 4 Adults + 2 Children                     │   │   │
│  │  │ └────────┘                                                │   │   │
│  │  │  Amenities: ALL INCLUDED ✅                               │   │   │
│  │  │  Butler Service | Spa FREE | Pool Private | Airport FREE  │   │   │
│  │  │  💰 ₹4,999/night (Base) | ₹6,499/night (Weekend)        │   │   │
│  │  │  [✅ SELECT THIS ROOM]                                    │   │   │
│  │  └─────────────────────────────────────────────────────────────┘   │   │
│  │                                                                       │   │
│  │  [👁️ View All Photos]  [📋 View Full Amenities]  [💬 Chat]        │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 6.3 User Selects Double Room - Detail View

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  DOUBLE ROOM DETAIL - SUNSHINE RESIDENCY                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  📸 PHOTO GALLERY                                                           │
│  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐          │
│  │ [Main] │ │ [Bed]  │ │ [Bath] │ │ [View] │ │ [TV]   │ │ [Extra]│          │
│  │  📷    │ │  📷    │ │  📷    │ │  📷    │ │  📷    │ │  📷    │          │
│  └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘          │
│                                                                             │
│  🛏️ DOUBLE ROOM                                                             │
│  ⭐ 4.5 (89 reviews for this room type)                                     │
│  📍 Boring Road, Patna                                                      │
│                                                                             │
│  📋 ROOM DETAILS                                                            │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Room Size: 180 sq ft                                               │   │
│  │  Bed: Queen Size Bed (6.5ft x 5ft)                                  │   │
│  │  Mattress: Memory Foam                                              │   │
│  │  Pillows: 4 (Premium)                                               │   │
│  │  Floor: 1st, 2nd, 3rd, 4th                                          │   │
│  │  View: Garden View                                                  │   │
│  │  Total Available: 8 rooms (3 available for your dates)            │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  👥 OCCUPANCY                                                               │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Adults:   [2    ]  (Max 2)                                         │   │
│  │  Children: [1    ]  (Max 2, Free if < 5 years)                      │   │
│  │  Rooms:    [1    ]  (Max 3 can be booked)                          │   │
│  │                                                                       │   │
│  │  ✅ Perfect for your group!                                         │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ✅ AMENITIES INCLUDED                                                      │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  BATHROOM                    │  ENTERTAINMENT                      │   │
│  │  ☑ Attached Bathroom         │  ☑ LED TV (40 inch)               │   │
│  │  ☑ Hot Water (Geyser)        │  ☑ Cable/DTH Connection           │   │
│  │  ☑ Western Toilet            │  ☑ Smart TV (Netflix, Prime)      │   │
│  │  ☑ Towels (4)                │  ☑ Music System                   │   │
│  │  ☑ Toiletries                │                                       │   │
│  │  ☑ Hair Dryer                │  COMFORT                            │   │
│  │  ☑ Bathrobe (2)              │  ☑ Air Conditioner (AC)           │   │
│  │  ☑ Slippers (2)              │  ☑ Ceiling Fan                     │   │
│  │                              │  ☑ Wardrobe/Closet (Large)        │   │
│  │  TECHNOLOGY                  │  ☑ Dressing Table                 │   │
│  │  ☑ Free WiFi (High Speed)    │  ☑ Study Table (2)               │   │
│  │  ☑ Power Backup              │  ☑ Luggage Rack (2)              │   │
│  │  ☑ Charging Points (4)       │  ☑ Sofa (2-seater)               │   │
│  │  ☑ Intercom                  │  ☑ Mini Fridge                   │   │
│  │  ☑ Work Desk with Lamp       │  ☑ Tea/Coffee Maker              │   │
│  │  ☑ Laptop Safe               │  ☑ Electric Kettle               │   │
│  │                              │                                       │   │
│  │  SAFETY                      │  OTHER                              │   │
│  │  ☑ Room Lock (Digital)       │  ☑ Room Service                   │   │
│  │  ☑ Smoke Detector            │  ☑ Daily Housekeeping             │   │
│  │  ☑ First Aid Kit             │  ☑ Laundry Service (Paid)         │   │
│  │  ☑ Emergency Exit Map        │  ☑ Newspaper                      │   │
│  │  ☑ Fire Extinguisher         │                                       │   │
│  │  ☑ CCTV in Corridor          │                                       │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  💰 PRICING FOR YOUR DATES (24-25 Jun 2026, Saturday)                       │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                                                                       │   │
│  │  Room Charges:                                                       │   │
│  │  1 Room × ₹1,899 (Weekend Rate) = ₹1,899                            │   │
│  │                                                                       │   │
│  │  Extra Services:                                                     │   │
│  │  ☑ Breakfast (for 2)          ₹400                                  │   │
│  │  ☐ Extra Bed                  ₹0                                    │   │
│  │  ☐ Airport Pickup             ₹0                                    │   │
│  │  ☐ Late Check-out             ₹0                                    │   │
│  │                                                                       │   │
│  │  Taxes:                                                              │   │
│  │  GST (18%):                   ₹414                                  │   │
│  │                                                                       │   │
│  │  ─────────────────────────────────────────────                       │   │
│  │  TOTAL:                       ₹2,713                                │   │
│  │                                                                       │   │
│  │  💡 You saved ₹200 with weekend package!                            │   │
│  │                                                                       │   │
│  │  [🎟️ Apply Coupon]  [💳 Pay Now]                                    │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  📋 HOUSE RULES                                                             │
│  ☑ Check-in: 12:00 PM  |  Check-out: 11:00 AM                              │
│  ☑ No Smoking  |  ☑ No Pets  |  ☑ ID Proof Mandatory                        │
│  ☑ Local ID Accepted  |  ☑ Couple Friendly                                 │
│  ☑ Guest Visitors Allowed (till 8 PM)                                        │
│                                                                             │
│  🔄 CANCELLATION POLICY                                                     │
│  • 48+ hours before: 100% refund                                            │
│  • 24-48 hours: 75% refund                                                  │
│  • < 24 hours: 50% refund                                                   │
│                                                                             │
│  💬 REVIEWS (89 reviews for Double Room)                                    │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  ⭐⭐⭐⭐⭐ "Best value for money! Room was clean and spacious."    │   │
│  │  ⭐⭐⭐⭐ "Good room but WiFi was slow sometimes."                   │   │
│  │  ⭐⭐⭐⭐⭐ "Perfect for couples. Mini fridge was very useful."     │   │
│  │  [View All 89 Reviews]                                               │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  [🛒 BOOK THIS ROOM]                                                        │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 7. USER SELECTS DIFFERENT ROOM - COMPARISON

### 7.1 If User Selects Single Room (Not Available for 2 Adults)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  ⚠️ SINGLE ROOM NOT AVAILABLE FOR YOUR GROUP                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  You selected: Single Room                                                  │
│  Your group: 2 Adults, 1 Child                                              │
│                                                                             │
│  ❌ PROBLEM:                                                                │
│  Single Room allows maximum 1 Adult + 1 Child                             │
│  Your group has 2 Adults                                                    │
│                                                                             │
│  💡 SUGGESTED ALTERNATIVES:                                                 │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  🛏️🛏️ DOUBLE ROOM - ₹1,899/night                                   │   │
│  │  Perfect for 2 Adults + 1 Child                                       │   │
│  │  [✅ Select Double Room]                                             │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  ⭐ DELUXE ROOM - ₹2,499/night                                      │   │
│  │  More space + FREE Breakfast + Balcony                              │   │
│  │  [✅ Select Deluxe Room]                                             │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  [🔙 Go Back to Search]                                                     │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 7.2 If User Selects Deluxe Room

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  ⭐ DELUXE ROOM SELECTED - SUNSHINE RESIDENCY                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ✅ ROOM AVAILABLE for your dates (24-25 Jun 2026)                        │
│                                                                             │
│  📋 YOUR SELECTION SUMMARY                                                │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  Room Type: Deluxe Room                                             │   │
│  │  Room Size: 250 sq ft                                               │   │
│  │  Bed: King Size Bed (7ft x 6ft)                                     │   │
│  │  View: Pool View                                                    │   │
│  │                                                                       │   │
│  │  Guests: 2 Adults, 1 Child                                          │   │
│  │  Nights: 1                                                          │   │
│  │                                                                       │   │
│  │  INCLUDED FREE:                                                     │   │
│  │  ☑ Breakfast (for 2)                                                │   │
│  │  ☑ Airport Pickup                                                   │   │
│  │  ☑ Late Check-out (till 2 PM)                                       │   │
│  │  ☑ Early Check-in (from 10 AM)                                      │   │
│  │  ☑ Spa Discount (20%)                                               │   │
│  │                                                                       │   │
│  │  EXTRA SERVICES (Optional):                                         │   │
│  │  ☐ Extra Bed              ₹700/night                                │   │
│  │  ☐ Spa Access             ₹1,000                                    │   │
│  │  ☐ Candlelight Dinner     ₹2,000                                    │   │
│  │                                                                       │   │
│  │  PRICING:                                                           │   │
│  │  1 Room × ₹3,199 (Weekend Rate) = ₹3,199                            │   │
│  │  GST (18%): ₹576                                                    │   │
│  │  ─────────────────────────────────────────────                       │   │
│  │  TOTAL: ₹3,775                                                      │   │
│  │                                                                       │   │
│  │  💡 You get ₹1,200 worth of FREE services!                          │   │
│  │                                                                       │   │
│  │  [🛒 PROCEED TO BOOKING]  [🔙 Change Room Type]                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 8. VENDOR SIDE - MANAGE ALL ROOM TYPES

### 8.1 Vendor Room Management Dashboard

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  VENDOR DASHBOARD - ALL ROOM TYPES                                        │
│  Hotel: Sunshine Residency, Patna                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  📊 ROOM TYPE OVERVIEW                                                      │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                                                                       │   │
│  │  ┌──────────┬──────────┬──────────┬──────────┬──────────┐         │   │
│  │  │  SINGLE  │  DOUBLE  │  DELUXE  │  SUITE   │  FAMILY  │         │   │
│  │  ├──────────┼──────────┼──────────┼──────────┼──────────┤         │   │
│  │  │  5 rooms │  8 rooms │  4 rooms │  2 rooms │  3 rooms │         │   │
│  │  │  ₹999    │  ₹1,499  │  ₹2,499  │  ₹4,999  │  ₹3,499  │         │   │
│  │  │  3 booked│  5 booked│  2 booked│  1 booked│  1 booked│         │   │
│  │  │  2 free  │  3 free  │  2 free  │  1 free  │  2 free  │         │   │
│  │  └──────────┴──────────┴──────────┴──────────┴──────────┘         │   │
│  │                                                                       │   │
│  │  TOTAL: 22 rooms | 12 booked | 10 available today                     │   │
│  │  Occupancy Rate: 54%                                                  │   │
│  │                                                                       │   │
│  │  [📊 View Detailed Report]  [📅 View Calendar]                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  📋 MANAGE EACH ROOM TYPE                                                   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                                                                       │   │
│  │  SINGLE ROOM (5 rooms)                                                │   │
│  │  ┌────────┬────────┬────────┬────────┬────────┐                     │   │
│  │  │ Room 101│ Room 102│ Room 103│ Room 104│ Room 105│                 │   │
│  │  │ ✅ Free │ ❌ Booked│ ✅ Free │ ✅ Free │ ❌ Booked│                 │   │
│  │  │ [Details]│ [Details]│ [Details]│ [Details]│ [Details]│                 │   │
│  │  └────────┴────────┴────────┴────────┴────────┘                     │   │
│  │                                                                       │   │
│  │  DOUBLE ROOM (8 rooms)                                                │   │
│  │  ┌────────┬────────┬────────┬────────┬────────┬────────┐     │   │
│  │  │ Room 201│ Room 202│ Room 203│ Room 204│ Room 205│ Room 206│     │   │
│  │  │ ❌ Booked│ ❌ Booked│ ✅ Free │ ❌ Booked│ ✅ Free │ ✅ Free │     │   │
│  │  │ [Details]│ [Details]│ [Details]│ [Details]│ [Details]│ [Details]│     │   │
│  │  └────────┴────────┴────────┴────────┴────────┴────────┘             │   │
│  │  ┌────────┬────────┐                                               │   │
│  │  │ Room 207│ Room 208│                                               │   │
│  │  │ ❌ Booked│ ✅ Free │                                               │   │
│  │  │ [Details]│ [Details]│                                               │   │
│  │  └────────┴────────┘                                               │   │
│  │                                                                       │   │
│  │  [✏ Edit Room Type]  [➕ Add More Rooms]  [📸 Update Photos]        │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  [➕ ADD NEW ROOM TYPE]                                                     │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 9. HOW IT WORKS - COMPLETE FLOW

### 9.1 Vendor Adds Room Type

```
STEP 1: Vendor Login → Dashboard → "Add Room Type"
STEP 2: Select Room Type Category (Single/Double/Deluxe/Suite/Family)
STEP 3: Fill Basic Info (Name, Description, Size, Total Rooms)
STEP 4: Upload Photos (Main, Bed, Bathroom, View, Extra)
STEP 5: Configure Bed (Type, Size, Mattress, Pillows)
STEP 6: Select Amenities (Bathroom, Entertainment, Comfort, Technology, Safety, Other)
STEP 7: Set Pricing (Base, Weekend, Holiday, Peak, Off-Season)
STEP 8: Set Occupancy Rules (Max Adults, Max Children, Check-in/out)
STEP 9: Set Cancellation Policy
STEP 10: Set House Rules
STEP 11: Save & Publish
```

### 9.2 User Searches & Selects

```
STEP 1: User opens app → Enters location, dates, guests
STEP 2: System shows all properties with available room types
STEP 3: User sees room type cards (Single, Double, Deluxe, Suite)
STEP 4: System checks: "Can this room type accommodate user's group?"
   - If NO (e.g., Single for 2 Adults) → Show "Not Available" + Suggest alternatives
   - If YES → Show "Select This Room" button
STEP 5: User clicks "Select" → Sees full room details
STEP 6: User sees: Room info, Amenities, Pricing, Reviews
STEP 7: User adjusts: Adults, Children, Rooms, Extra services
STEP 8: System calculates: Total price with GST
STEP 9: User clicks "Book" → Payment → Confirmation
```

### 9.3 System Logic

```
WHEN user searches:
  FOR each property:
    FOR each room type:
      CHECK if room type max_adults >= user_adults
      CHECK if room type max_children >= user_children
      CHECK if available_rooms >= user_rooms_requested
      CHECK if dates are available (not blocked)

      IF all checks PASS:
        SHOW room type card with "SELECT" button
        SHOW price for user's dates
      ELSE:
        SHOW room type card with "NOT AVAILABLE" 
        SHOW reason (e.g., "Max 1 Adult, you have 2")
        SHOW alternative room types
```

---

## 10. KEY FEATURES SUMMARY

```
✅ Vendor can add UNLIMITED room types
✅ Each room type has UNIQUE amenities, pricing, occupancy
✅ System auto-checks availability based on guest count
✅ System auto-suggests alternatives if room not suitable
✅ Dynamic pricing per room type (seasonal, weekend)
✅ Individual room tracking (Room 101, 102, etc.)
✅ Real-time availability calendar per room type
✅ Photo gallery per room type
✅ Reviews & ratings per room type
✅ Extra services configurable per room type
✅ House rules per room type
✅ Cancellation policy per room type
```

---

**Document Prepared By:** Technical Team
**Date:** June 2026
**Version:** 1.0
