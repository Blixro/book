import { PrismaClient, Prisma, VendorType } from "@prisma/client";
import bcrypt from "bcryptjs";

/**
 * ============================================================================
 * DEMO VENDOR / SERVICE / PACKAGE SEED
 * ----------------------------------------------------------------------------
 * Populates the marketplace with realistic demo data so every category has
 * something to show:
 *
 *   - 3 approved vendors per category (each with its own login + escrow wallet)
 *   - 1 published Service per vendor (pre-filled from the category's
 *     ServiceTemplate: serviceType, description, pricing skeleton, amenities)
 *   - Multiple VendorPackages per service (Basic → Royal), copied from the
 *     category's PackageTemplates with a small per-vendor price variation.
 *
 * The routine is data-driven: it reads whatever ServiceTemplate /
 * PackageTemplate rows exist (seeded by templates.ts) so it always stays in
 * sync with the catalogue. All writes are idempotent (safe to re-run).
 * ============================================================================
 */

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || "Vendor@123";

// Three believable business names per category slug. Falls back to a generic
// set for any category not listed here.
const VENDOR_NAMES: Record<string, string[]> = {
  "hotel-rooms": ["Grand Orchid Hotel", "The Royal Stay Inn", "Comfort Crown Suites"],
  "banquet-halls": ["Royal Orchid Banquets", "Grand Celebration Hall", "Imperial Palace Banquet"],
  "salon-beauty": ["Glamour Studio", "Blush Bridal Salon", "Elegance Beauty Lounge"],
  "tent-house": ["Shaan Tent House", "Royal Decor Tents", "Maharaja Tent & Event"],
  "photography-videography": ["Candid Frames Studio", "Pixel Perfect Films", "Eternal Moments Photography"],
  "catering-services": ["Annapurna Caterers", "Spice Route Catering", "Royal Feast Caterers"],
  "dj-music": ["BeatBox DJ", "SoundWave Entertainment", "Dhol & Bass Productions"],
  "farm-house": ["Green Valley Farm", "Sunrise Estate", "Palm County Farmhouse"],
  "pandit-priest": ["Shri Vedic Pandit Seva", "Sanatan Purohit Services", "Aastha Pandit Ji"],
  "transport-baraat": ["Royal Ride Travels", "Shaan-e-Baraat Transport", "Luxury Wheels Fleet"],
  "bar-bartending": ["MixMaster Bars", "The Cocktail Co.", "Flair Bartending Services"],
  "live-streaming": ["LiveCast Studios", "StreamWedding Media", "OnAir Event Streaming"],
  "cake-dessert": ["Sweet Symphony Bakery", "The Cake Atelier", "Sugar Bliss Desserts"],
  "sangeet-choreography": ["Naach Dance Academy", "Rhythm Sangeet Crew", "StepUp Choreography"],
};

// Per-vendor price multiplier so the three vendors in a category differ a bit.
const PRICE_FACTORS = [0.9, 1.0, 1.18];

const CITIES = [
  { city: "New Delhi", state: "Delhi", pincode: "110001" },
  { city: "Gurgaon", state: "Haryana", pincode: "122001" },
  { city: "Noida", state: "Uttar Pradesh", pincode: "201301" },
];

// Human-readable price unit shown next to the starting price.
const PRICE_UNIT_LABEL: Record<string, string> = {
  FIXED: "per event",
  PER_DAY: "per day",
  PER_NIGHT: "per night",
  PER_PLATE: "per plate",
  PER_EVENT: "per event",
  PER_PERSON: "per person",
};

// Category-appropriate amenity/feature lists shown on listing & detail pages.
const CATEGORY_AMENITIES: Record<string, string[]> = {
  "banquet-halls": ["AC Hall", "Car Parking", "Decorated Stage", "Bridal Room", "In-house Catering", "DJ Allowed", "Power Backup", "CCTV Security"],
  "hotel-rooms": ["Air Conditioning", "Free WiFi", "Smart TV", "Breakfast Included", "24x7 Room Service", "Parking", "Hot Water", "Mini Fridge"],
  "salon-beauty": ["Home Service Available", "Premium Products", "Certified Artists", "Bridal Trial", "HD/Airbrush Makeup", "Hygienic Tools"],
  "tent-house": ["Setup & Removal Included", "LED Lighting", "Cushioned Seating", "Stage & Backdrop", "Generator Backup", "Flower Decoration"],
  "photography-videography": ["Candid Photography", "Cinematic Video", "Drone Shots", "Pre-Wedding Shoot", "Premium Album", "Same-Day Edit"],
  "catering-services": ["Veg & Non-Veg", "Live Counters", "Trained Waiters", "Premium Crockery", "Jain Food Available", "Welcome Drinks"],
  "dj-music": ["Pro Sound System", "Moving Lights", "Fog Machine", "MC / Anchor", "Wireless Mics", "Generator Backup"],
  "farm-house": ["Open Lawn", "Swimming Pool", "AC Rooms", "Car Parking", "Bonfire Area", "BBQ Grill", "Indoor Games"],
  "pandit-priest": ["Samagri Included", "Multi-lingual Pandit", "Pre-event Consultation", "All Rituals Covered"],
  "transport-baraat": ["Fuel Included", "Professional Chauffeur", "Flower Decoration", "AC Vehicles", "On-time Pickup"],
  "bar-bartending": ["Signature Cocktails", "Mocktails", "Professional Bartenders", "Premium Glassware", "Bar Setup"],
  "live-streaming": ["4K Streaming", "Multi-camera Setup", "Private Link", "Full Recording", "Pro Audio"],
  "cake-dessert": ["Custom Design", "Eggless Option", "Multi-tier", "Free Delivery", "Dessert Counter"],
  "sangeet-choreography": ["Group Choreography", "Props Included", "Multiple Rehearsals", "Costume Guidance", "Stage Coordination"],
};

const inr = (n: number): string => "₹" + n.toLocaleString("en-IN");

function slugifyEmail(slug: string, index: number): string {
  return `vendor${index + 1}.${slug}@demo.apnademand.com`;
}

/** Deterministic, unique 10-digit phone per (categoryIndex, vendorIndex). */
function demoPhone(categoryIndex: number, vendorIndex: number): string {
  const n = 9100000000 + categoryIndex * 100 + vendorIndex;
  return `+${n}`;
}

function round(n: number): number {
  // Round to nearest 100 for tidy demo prices.
  return Math.round(n / 100) * 100;
}

interface DemoStats {
  vendors: number;
  services: number;
  packages: number;
}

export async function seedDemoVendors(prisma: PrismaClient): Promise<DemoStats> {
  console.log("\n🏪 Creating demo vendors, services & packages...");

  const categories = await prisma.category.findMany({
    where: { status: "ACTIVE" },
    include: {
      subCategories: { where: { status: "ACTIVE" }, orderBy: { displayOrder: "asc" } },
      serviceTemplates: {
        where: { status: "ACTIVE" },
        orderBy: { displayOrder: "asc" },
        include: {
          packageTemplates: {
            where: { status: "ACTIVE" },
            orderBy: { displayOrder: "asc" },
          },
        },
      },
    },
    orderBy: { displayOrder: "asc" },
  });

  const stats: DemoStats = { vendors: 0, services: 0, packages: 0 };
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  for (let c = 0; c < categories.length; c++) {
    const cat = categories[c];
    const template = cat.serviceTemplates[0];
    if (!template) {
      console.warn(`   ⚠️  Skipping '${cat.slug}' (no service template)`);
      continue;
    }

    const serviceType = template.serviceType as VendorType;
    const packageTemplates = template.packageTemplates;
    const names = VENDOR_NAMES[cat.slug] ?? [
      `${cat.name} Pro`,
      `${cat.name} Hub`,
      `${cat.name} Experts`,
    ];
    const subCategoryId = cat.subCategories[0]?.id ?? null;

    for (let v = 0; v < names.length; v++) {
      const businessName = names[v];
      const email = slugifyEmail(cat.slug, v);
      const phone = demoPhone(c, v);
      const loc = CITIES[v % CITIES.length];
      const factor = PRICE_FACTORS[v % PRICE_FACTORS.length];

      // 1) Vendor user ----------------------------------------------------
      const user = await prisma.user.upsert({
        where: { email },
        update: { name: businessName, role: "VENDOR", status: "ACTIVE" },
        create: {
          name: businessName,
          email,
          phone,
          passwordHash,
          role: "VENDOR",
          status: "ACTIVE",
          emailVerified: true,
          phoneVerified: true,
        },
      });

      // 2) Vendor profile (APPROVED so listings are live) -----------------
      const vendor = await prisma.vendor.upsert({
        where: { userId: user.id },
        update: {
          businessName,
          businessTypes: [serviceType],
          status: "APPROVED",
        },
        create: {
          userId: user.id,
          businessName,
          businessTypes: [serviceType],
          panNumber: `DEMO${String(c).padStart(2, "0")}${v}PAN`,
          businessAddress: {
            line1: `${10 + v} ${businessName} Road`,
            city: loc.city,
            state: loc.state,
            pincode: loc.pincode,
            country: "India",
          } as Prisma.InputJsonValue,
          serviceAreas: [loc.city, "Delhi NCR"] as Prisma.InputJsonValue,
          bankDetails: {
            accountName: businessName,
            accountNumber: `00112233${c}${v}`,
            ifsc: "HDFC0001234",
            bankName: "HDFC Bank",
          } as Prisma.InputJsonValue,
          status: "APPROVED",
          approvalDate: new Date(),
          rating: new Prisma.Decimal((4 + (v % 2) * 0.5).toFixed(2)),
        },
      });

      // 3) Vendor escrow wallet ------------------------------------------
      await prisma.escrowWallet.upsert({
        where: { vendorId: vendor.id },
        update: {},
        create: { vendorId: vendor.id, currency: "INR" },
      });

      stats.vendors++;

      // 4) Service (rich, frontend-ready detail) --------------------------
      const serviceName = businessName;
      const cheapest = packageTemplates.length
        ? round(Number(packageTemplates[0].suggestedPrice) * factor)
        : 10000;
      const priciest = packageTemplates.length
        ? round(Number(packageTemplates[packageTemplates.length - 1].suggestedPrice) * factor)
        : cheapest;
      const unitLabel = PRICE_UNIT_LABEL[packageTemplates[0]?.priceUnit ?? "FIXED"] ?? "per event";
      const ratingVal = (4.3 + (v % 3) * 0.2).toFixed(2);
      const reviewCount = 40 + ((c * 7 + v * 13) % 260);

      const amenityNames =
        CATEGORY_AMENITIES[cat.slug] ?? ["Professional Service", "On-time Delivery", "Verified Vendor"];
      const amenities = amenityNames.map((name) => ({ name, available: true }));

      const photos = [0, 1, 2, 3].map((i) => ({
        id: `${cat.slug}-${v}-${i}`,
        url: `https://picsum.photos/seed/${cat.slug}-${v}-${i}/900/600`,
        thumbnail: `https://picsum.photos/seed/${cat.slug}-${v}-${i}/400/300`,
        category: i === 0 ? "MAIN" : "GALLERY",
      }));

      // Category flags + per-plate rates used to enrich pricing and to seed
      // food menus / decoration packages so the detail page renders the full
      // veg/non-veg pricing, menu and decoration sections.
      const isBanquet = cat.slug === "banquet-halls";
      const isCatering = cat.slug === "catering-services";
      const isVenue = isBanquet || cat.slug === "tent-house" || cat.slug === "farm-house";
      const perPlateVeg = round(550 + (v % 3) * 100 + (c % 2) * 50);
      const perPlateNonVeg = perPlateVeg + 300;

      const pricing = {
        model: packageTemplates[0]?.priceUnit ?? "FIXED",
        basePrice: cheapest,
        startingPrice: cheapest,
        maxPrice: priciest,
        currency: "INR",
        unit: unitLabel,
        ...((isBanquet || isCatering) && { perPlateVeg, perPlateNonVeg }),
        ...(isBanquet && { hallRent: round(cheapest * 0.25), packagePrice: priciest }),
      };

      const description =
        `${businessName} is a top-rated ${cat.name.toLowerCase()} provider in ${loc.city}. ` +
        `${template.description ? template.description + " " : ""}` +
        `Packages range from ${inr(cheapest)} to ${inr(priciest)} ${unitLabel}. ` +
        `Highlights: ${amenityNames.slice(0, 4).join(", ")} and more — backed by a ${ratingVal}★ rating from ${reviewCount}+ happy customers.`;

      const policies = {
        cancellation: "48+ hrs: 100% refund • 24-48 hrs: 50% refund • under 24 hrs: no refund",
        advance: "50% advance required to confirm the booking",
        balance: "Balance payable as per the milestone schedule before the event",
        gst: "18% GST applicable on all bookings",
      };

      const existingService = await prisma.service.findFirst({
        where: { vendorId: vendor.id, categoryId: cat.id, name: serviceName },
      });

      const serviceData = {
        vendorId: vendor.id,
        serviceType,
        name: serviceName,
        description,
        categoryId: cat.id,
        subCategoryId,
        status: "ACTIVE" as const,
        featured: v === 0, // first vendor in each category is featured
        rating: new Prisma.Decimal(ratingVal),
        reviewCount,
        media: { photos } as Prisma.InputJsonValue,
        amenities: amenities as Prisma.InputJsonValue,
        pricing: pricing as Prisma.InputJsonValue,
        availability: {
          weeklyOff: [],
          leadTimeDays: 1,
          slots: "FULL_DAY",
        } as Prisma.InputJsonValue,
        policies: policies as Prisma.InputJsonValue,
      };

      let serviceId: string;
      if (existingService) {
        const updated = await prisma.service.update({
          where: { id: existingService.id },
          data: serviceData,
        });
        serviceId = updated.id;
      } else {
        const created = await prisma.service.create({ data: serviceData });
        serviceId = created.id;
      }
      stats.services++;

      // 4b) Food menus (Veg / Non-Veg / Jain) for banquet & catering ------
      if (isBanquet || isCatering) {
        const menus = [
          {
            name: "Veg Deluxe Menu",
            menuType: "VEG",
            perPlatePrice: perPlateVeg,
            categories: [
              { name: "Starters", items: ["Paneer Tikka", "Veg Spring Roll", "Hara Bhara Kabab"] },
              { name: "Main Course", items: ["Shahi Paneer", "Dal Makhani", "Veg Biryani", "Mix Veg"] },
              { name: "Breads", items: ["Butter Naan", "Tandoori Roti", "Laccha Paratha"] },
              { name: "Desserts", items: ["Gulab Jamun", "Ice Cream", "Gajar Halwa"] },
            ],
          },
          {
            name: "Non-Veg Royal Menu",
            menuType: "NON_VEG",
            perPlatePrice: perPlateNonVeg,
            categories: [
              { name: "Starters", items: ["Chicken Tikka", "Fish Amritsari", "Mutton Seekh"] },
              { name: "Main Course", items: ["Butter Chicken", "Mutton Rogan Josh", "Chicken Biryani"] },
              { name: "Breads", items: ["Butter Naan", "Rumali Roti"] },
              { name: "Desserts", items: ["Phirni", "Ice Cream", "Gulab Jamun"] },
            ],
          },
          {
            name: "Jain Special Menu",
            menuType: "JAIN",
            perPlatePrice: perPlateVeg + 100,
            categories: [
              { name: "Starters", items: ["Jain Paneer Tikka", "Corn Cigar Roll"] },
              { name: "Main Course", items: ["Jain Kofta", "Dal Fry (Jain)", "Veg Pulao"] },
              { name: "Desserts", items: ["Rasmalai", "Fruit Custard"] },
            ],
          },
        ];
        for (const m of menus) {
          const data = {
            serviceId,
            name: m.name,
            menuType: m.menuType,
            categories: m.categories as Prisma.InputJsonValue,
            liveCounters: [
              { name: "Chaat Counter", price: 80 },
              { name: "Live Dosa", price: 100 },
            ] as Prisma.InputJsonValue,
            perPlatePrice: new Prisma.Decimal(m.perPlatePrice),
            minimumOrder: 50,
          };
          const exists = await prisma.foodMenu.findFirst({ where: { serviceId, name: m.name } });
          if (exists) await prisma.foodMenu.update({ where: { id: exists.id }, data });
          else await prisma.foodMenu.create({ data });
        }
      }

      // 4c) Decoration packages (Basic / Premium / Luxury) for venues ------
      if (isVenue) {
        const decos = [
          {
            name: "Basic Decoration",
            tier: "BASIC",
            price: 15000,
            description: "Fresh flowers, drapes and basic stage lighting.",
            inclusions: ["Flower garlands", "Entrance drapes", "Stage backdrop", "Basic lighting"],
          },
          {
            name: "Premium Decoration",
            tier: "PREMIUM",
            price: 35000,
            description: "Theme-based decor with advanced lighting and a designer stage.",
            inclusions: ["Theme decor", "LED uplighting", "Designer stage", "Walkway decor", "Table centerpieces"],
          },
          {
            name: "Luxury Decoration",
            tier: "LUXURY",
            price: 75000,
            description: "Imported flowers, LED walls and a grand stage with effects.",
            inclusions: ["Imported flowers", "LED video wall", "Grand stage", "Ceiling drapes", "Fog & lighting effects", "Dedicated decor team"],
          },
        ];
        for (const d of decos) {
          const data = {
            serviceId,
            name: d.name,
            tier: d.tier,
            description: d.description,
            inclusions: d.inclusions,
            price: new Prisma.Decimal(d.price),
            setupTime: 4,
          };
          const exists = await prisma.decorationPackage.findFirst({ where: { serviceId, name: d.name } });
          if (exists) await prisma.decorationPackage.update({ where: { id: exists.id }, data });
          else await prisma.decorationPackage.create({ data });
        }
      }

      // 5) Vendor packages (copied from the category's tier templates) ----
      for (const pt of packageTemplates) {
        const price = round(Number(pt.suggestedPrice) * factor);
        const existingPkg = await prisma.vendorPackage.findFirst({
          where: { vendorId: vendor.id, serviceId, name: pt.name },
        });

        const pkgData = {
          vendorId: vendor.id,
          serviceId,
          templateId: pt.id,
          name: pt.name,
          tier: pt.tier,
          description: pt.description,
          price: new Prisma.Decimal(price),
          priceUnit: pt.priceUnit,
          inclusions: pt.inclusions as Prisma.InputJsonValue,
          isCustom: false,
          status: "ACTIVE",
        };

        if (existingPkg) {
          await prisma.vendorPackage.update({ where: { id: existingPkg.id }, data: pkgData });
        } else {
          await prisma.vendorPackage.create({ data: pkgData });
        }
        stats.packages++;
      }
    }
  }

  console.log(
    `✅ Demo data ready: ${stats.vendors} vendors, ${stats.services} services, ${stats.packages} packages`
  );
  return stats;
}
