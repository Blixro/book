import { PrismaClient, Prisma, VendorType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedTemplates } from "./templates";
import { TEMPLATE_GROUPS } from "./templates.data";
import { seedDemoVendors } from "./demoVendors";

const prisma = new PrismaClient();

/**
 * Seed configuration.
 *
 * Admin credentials are read from environment variables so production
 * deployments never rely on the committed defaults. The defaults below are
 * intended for local development only and MUST be overridden in any shared or
 * production environment.
 */
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@apnademand.com";
const ADMIN_PHONE = process.env.SEED_ADMIN_PHONE || "+919999999999";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "Admin@123";
const ADMIN_NAME = process.env.SEED_ADMIN_NAME || "Super Admin";

// Commission rules become effective from the start of the current year.
const COMMISSION_EFFECTIVE_FROM = new Date(`${new Date().getFullYear()}-01-01T00:00:00.000Z`);

interface CategorySeed {
  name: string;
  slug: string;
  description: string;
  icon: string;
  displayOrder: number;
  status: string;
}

interface SubCategorySeed {
  categorySlug: string;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  status: string;
}

interface CommissionRuleSeed {
  categorySlug: string;
  serviceType: VendorType;
  commissionPercentage: number;
}

// ----------------------------------------------------------------------------
// Seed data definitions
// ----------------------------------------------------------------------------

const CATEGORIES: CategorySeed[] = [
  {
    name: "Hotel Rooms",
    slug: "hotel-rooms",
    description: "Book hotel rooms for your guests and events",
    icon: "🏨",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    name: "Banquet Halls",
    slug: "banquet-halls",
    description: "Premium banquet halls for weddings and events",
    icon: "🏛️",
    displayOrder: 2,
    status: "ACTIVE",
  },
  {
    name: "Salon & Beauty",
    slug: "salon-beauty",
    description: "Professional salon and beauty services",
    icon: "💄",
    displayOrder: 3,
    status: "ACTIVE",
  },
  {
    name: "Tent House",
    slug: "tent-house",
    description: "Tents, furniture, and event equipment rental",
    icon: "⛺",
    displayOrder: 4,
    status: "ACTIVE",
  },
  {
    name: "Photography & Videography",
    slug: "photography-videography",
    description: "Capture your special moments professionally",
    icon: "📸",
    displayOrder: 5,
    status: "ACTIVE",
  },
  {
    name: "Catering Services",
    slug: "catering-services",
    description: "Delicious food catering for all occasions",
    icon: "🍽️",
    displayOrder: 6,
    status: "ACTIVE",
  },
  {
    name: "DJ & Music",
    slug: "dj-music",
    description: "Professional DJ and music entertainment",
    icon: "🎵",
    displayOrder: 7,
    status: "ACTIVE",
  },
  {
    name: "Farm House",
    slug: "farm-house",
    description: "Farm houses and open estates for events and stays",
    icon: "🌳",
    displayOrder: 8,
    status: "ACTIVE",
  },
  {
    name: "Pandit & Priest",
    slug: "pandit-priest",
    description: "Pandits and priests for poojas and wedding ceremonies",
    icon: "🕉️",
    displayOrder: 9,
    status: "ACTIVE",
  },
  {
    name: "Transport & Baraat",
    slug: "transport-baraat",
    description: "Guest transport, luxury cars and grand baraat fleets",
    icon: "🚗",
    displayOrder: 10,
    status: "ACTIVE",
  },
  {
    name: "Bar & Bartending",
    slug: "bar-bartending",
    description: "Bar setup, bartenders and signature cocktail service",
    icon: "🍸",
    displayOrder: 11,
    status: "ACTIVE",
  },
  {
    name: "Live Streaming",
    slug: "live-streaming",
    description: "Live streaming of weddings and events on any platform",
    icon: "📹",
    displayOrder: 12,
    status: "ACTIVE",
  },
  {
    name: "Wedding Cake & Dessert",
    slug: "cake-dessert",
    description: "Designer wedding cakes and live dessert counters",
    icon: "🎂",
    displayOrder: 13,
    status: "ACTIVE",
  },
  {
    name: "Sangeet Choreography",
    slug: "sangeet-choreography",
    description: "Sangeet dance choreography and full performance production",
    icon: "💃",
    displayOrder: 14,
    status: "ACTIVE",
  },
];

const SUB_CATEGORIES: SubCategorySeed[] = [
  // Hotel Rooms
  {
    categorySlug: "hotel-rooms",
    name: "Deluxe Rooms",
    slug: "deluxe-rooms",
    description: "Comfortable deluxe category rooms",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    categorySlug: "hotel-rooms",
    name: "Suites",
    slug: "suites",
    description: "Premium suites and luxury rooms",
    displayOrder: 2,
    status: "ACTIVE",
  },
  // Banquet Halls
  {
    categorySlug: "banquet-halls",
    name: "AC Banquet Hall",
    slug: "ac-banquet-hall",
    description: "Air-conditioned banquet halls",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    categorySlug: "banquet-halls",
    name: "Lawn & Garden",
    slug: "lawn-garden",
    description: "Open lawn and garden venues",
    displayOrder: 2,
    status: "ACTIVE",
  },
  {
    categorySlug: "banquet-halls",
    name: "Rooftop Venue",
    slug: "rooftop-venue",
    description: "Rooftop event venues",
    displayOrder: 3,
    status: "ACTIVE",
  },
  // Salon & Beauty
  {
    categorySlug: "salon-beauty",
    name: "Bridal Makeup",
    slug: "bridal-makeup",
    description: "Bridal and party makeup services",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    categorySlug: "salon-beauty",
    name: "Mehendi",
    slug: "mehendi",
    description: "Mehendi and henna artists",
    displayOrder: 2,
    status: "ACTIVE",
  },
  // Photography
  {
    categorySlug: "photography-videography",
    name: "Wedding Photography",
    slug: "wedding-photography",
    description: "Wedding and pre-wedding shoots",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    categorySlug: "photography-videography",
    name: "Event Videography",
    slug: "event-videography",
    description: "Cinematic event videography",
    displayOrder: 2,
    status: "ACTIVE",
  },
  // Catering
  {
    categorySlug: "catering-services",
    name: "Veg Catering",
    slug: "veg-catering",
    description: "Pure vegetarian catering",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    categorySlug: "catering-services",
    name: "Multi-Cuisine Catering",
    slug: "multi-cuisine-catering",
    description: "Veg and non-veg multi-cuisine catering",
    displayOrder: 2,
    status: "ACTIVE",
  },
  // Salon & Beauty (additional)
  {
    categorySlug: "salon-beauty",
    name: "Groom & Family Grooming",
    slug: "groom-family-grooming",
    description: "Grooming packages for groom and family members",
    displayOrder: 3,
    status: "ACTIVE",
  },
  // Tent House
  {
    categorySlug: "tent-house",
    name: "Shamiana Tent",
    slug: "shamiana-tent",
    description: "Traditional shamiana tents for functions",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    categorySlug: "tent-house",
    name: "European Marquee",
    slug: "european-marquee",
    description: "Premium European marquee and luxury tents",
    displayOrder: 2,
    status: "ACTIVE",
  },
  // DJ & Music
  {
    categorySlug: "dj-music",
    name: "DJ & Sound Setup",
    slug: "dj-sound-setup",
    description: "DJ consoles, sound systems and lighting",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    categorySlug: "dj-music",
    name: "Live Band & Dhol",
    slug: "live-band-dhol",
    description: "Live bands, singers and dhol players",
    displayOrder: 2,
    status: "ACTIVE",
  },
  // Farm House
  {
    categorySlug: "farm-house",
    name: "Day Event Farm",
    slug: "day-event-farm",
    description: "Farm houses for day events and gatherings",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    categorySlug: "farm-house",
    name: "Destination Estate",
    slug: "destination-estate",
    description: "Large estates for destination weddings and stays",
    displayOrder: 2,
    status: "ACTIVE",
  },
  // Transport & Baraat
  {
    categorySlug: "transport-baraat",
    name: "Guest Transport",
    slug: "guest-transport",
    description: "Buses and tempo travellers for guest transport",
    displayOrder: 1,
    status: "ACTIVE",
  },
  {
    categorySlug: "transport-baraat",
    name: "Baraat Fleet",
    slug: "baraat-fleet",
    description: "Decorated cars, horses, band and dhol for baraat",
    displayOrder: 2,
    status: "ACTIVE",
  },
];

const COMMISSION_RULES: CommissionRuleSeed[] = [
  { categorySlug: "hotel-rooms", serviceType: VendorType.HOTEL, commissionPercentage: 10.0 },
  { categorySlug: "banquet-halls", serviceType: VendorType.BANQUET_HALL, commissionPercentage: 8.0 },
  { categorySlug: "salon-beauty", serviceType: VendorType.SALON, commissionPercentage: 12.0 },
  { categorySlug: "tent-house", serviceType: VendorType.TENT_HOUSE, commissionPercentage: 15.0 },
  {
    categorySlug: "photography-videography",
    serviceType: VendorType.PHOTOGRAPHY,
    commissionPercentage: 10.0,
  },
  { categorySlug: "catering-services", serviceType: VendorType.CATERING, commissionPercentage: 8.0 },
  { categorySlug: "dj-music", serviceType: VendorType.DJ_MUSIC, commissionPercentage: 12.0 },
];

// ----------------------------------------------------------------------------
// Seed routines (all idempotent — safe to run multiple times)
// ----------------------------------------------------------------------------

async function seedAdminUser(): Promise<string> {
  console.log("\n📝 Creating admin user...");
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

  const adminUser = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: {
      // Keep core admin attributes in sync without clobbering an existing
      // password that an operator may have rotated in a real environment.
      name: ADMIN_NAME,
      role: "ADMIN",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    },
    create: {
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      phone: ADMIN_PHONE,
      passwordHash,
      role: "ADMIN",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    },
  });

  // Ensure the admin has an escrow wallet (platform commission account).
  await prisma.escrowWallet.upsert({
    where: { userId: adminUser.id },
    update: {},
    create: { userId: adminUser.id, currency: "INR" },
  });

  console.log(`✅ Admin user ready: ${adminUser.email}`);
  return adminUser.id;
}

async function seedCategories(): Promise<Map<string, string>> {
  console.log("\n📂 Creating service categories...");
  const slugToId = new Map<string, string>();

  for (const cat of CATEGORIES) {
    const category = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        icon: cat.icon,
        displayOrder: cat.displayOrder,
        status: cat.status,
      },
      create: cat,
    });
    slugToId.set(cat.slug, category.id);
  }

  console.log(`✅ Created/updated ${slugToId.size} categories`);
  return slugToId;
}

async function seedSubCategories(categoryIds: Map<string, string>): Promise<void> {
  console.log("\n📑 Creating sub-categories...");
  let count = 0;

  for (const subCat of SUB_CATEGORIES) {
    const categoryId = categoryIds.get(subCat.categorySlug);
    if (!categoryId) {
      console.warn(`   ⚠️  Skipping sub-category '${subCat.slug}' (parent category not found)`);
      continue;
    }

    await prisma.subCategory.upsert({
      where: {
        categoryId_slug: { categoryId, slug: subCat.slug },
      },
      update: {
        name: subCat.name,
        description: subCat.description,
        displayOrder: subCat.displayOrder,
        status: subCat.status,
      },
      create: {
        categoryId,
        name: subCat.name,
        slug: subCat.slug,
        description: subCat.description,
        displayOrder: subCat.displayOrder,
        status: subCat.status,
      },
    });
    count++;
  }

  console.log(`✅ Created/updated ${count} sub-categories`);
}

async function seedCommissionRules(categoryIds: Map<string, string>): Promise<void> {
  console.log("\n💰 Creating commission rules...");
  let count = 0;

  for (const rule of COMMISSION_RULES) {
    const categoryId = categoryIds.get(rule.categorySlug);
    if (!categoryId) {
      console.warn(
        `   ⚠️  Skipping commission rule for '${rule.categorySlug}' (category not found)`
      );
      continue;
    }

    // The commission_rules table has no natural unique key, so we emulate an
    // idempotent upsert by matching on the active rule for this
    // category + serviceType combination.
    const existing = await prisma.commissionRule.findFirst({
      where: {
        categoryId,
        serviceType: rule.serviceType,
        status: "ACTIVE",
      },
    });

    const data = {
      categoryId,
      serviceType: rule.serviceType,
      commissionPercentage: new Prisma.Decimal(rule.commissionPercentage),
      minAmount: null,
      maxAmount: null,
      effectiveFrom: COMMISSION_EFFECTIVE_FROM,
      effectiveUntil: null,
      status: "ACTIVE",
    };

    if (existing) {
      await prisma.commissionRule.update({ where: { id: existing.id }, data });
    } else {
      await prisma.commissionRule.create({ data });
    }
    count++;
  }

  console.log(`✅ Created/updated ${count} commission rules`);
}

async function main(): Promise<void> {
  console.log("🌱 Starting database seeding...");

  const adminId = await seedAdminUser();
  const categoryIds = await seedCategories();
  await seedSubCategories(categoryIds);
  await seedCommissionRules(categoryIds);

  // Service templates + package templates (the admin blueprint catalogue that
  // vendors pre-fill their services from). This also creates any new event
  // categories / sub-categories referenced by the catalogue (Farm House,
  // Mehndi, Pandit, Transport, Bar, Live Streaming, Cake, Choreography).
  void adminId; // template creators are recorded as system (createdBy null)
  console.log("\n🧩 Creating service & package templates...");
  const templateStats = await seedTemplates(prisma, TEMPLATE_GROUPS);
  console.log(
    `✅ Templates ready: ${templateStats.serviceTemplates} service templates, ` +
      `${templateStats.packageTemplates} package templates across ${templateStats.categories} categories`
  );

  // Demo vendors + their services + multiple packages per service so every
  // category has live, browsable listings out of the box.
  const demoStats = await seedDemoVendors(prisma);

  console.log("\n🎉 Database seeding completed successfully!");
  console.log("\n📊 Summary:");
  console.log(`   - Admin Users: 1`);
  console.log(`   - Categories: ${CATEGORIES.length}`);
  console.log(`   - Sub-Categories: ${SUB_CATEGORIES.length}`);
  console.log(`   - Commission Rules: ${COMMISSION_RULES.length}`);
  console.log(`   - Service Templates: ${templateStats.serviceTemplates}`);
  console.log(`   - Package Templates: ${templateStats.packageTemplates}`);
  console.log(`   - Demo Vendors: ${demoStats.vendors}`);
  console.log(`   - Demo Services: ${demoStats.services}`);
  console.log(`   - Demo Vendor Packages: ${demoStats.packages}`);
  console.log("\n💡 Admin Login Credentials:");
  console.log(`   Email: ${ADMIN_EMAIL}`);
  if (!process.env.SEED_ADMIN_PASSWORD) {
    console.log(`   Password: ${ADMIN_PASSWORD} (default — override with SEED_ADMIN_PASSWORD)`);
  } else {
    console.log(`   Password: (set via SEED_ADMIN_PASSWORD)`);
  }
}

main()
  .catch((e) => {
    console.error("❌ Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
