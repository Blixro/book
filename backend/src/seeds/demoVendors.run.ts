import { PrismaClient } from "@prisma/client";
import { seedDemoVendors } from "./demoVendors";

/**
 * Standalone runner for the demo vendor / service / package seed.
 * Lets us (re-)populate demo listings without re-running the slower template
 * seed. Idempotent — safe to run repeatedly.
 *
 *   npx tsx src/seeds/demoVendors.run.ts
 */
const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log("🌱 Seeding demo vendors / services / packages only...");
  const stats = await seedDemoVendors(prisma);
  console.log("\n📊 Demo seed summary:");
  console.log(`   - Vendors:  ${stats.vendors}`);
  console.log(`   - Services: ${stats.services}`);
  console.log(`   - Packages: ${stats.packages}`);
}

main()
  .catch((e) => {
    console.error("❌ Error during demo seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
