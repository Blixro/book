import { PrismaClient, Prisma, VendorType } from "@prisma/client";

/**
 * ============================================================================
 * SERVICE TEMPLATE + PACKAGE TEMPLATE SEED DATA
 * ----------------------------------------------------------------------------
 * Derived from the published "FINAL COMPLETE WEDDING & EVENT PACKAGES" catalogue.
 * For every event category we seed:
 *   - the Category (idempotent upsert),
 *   - one ServiceTemplate (the blueprint a vendor pre-fills their service from),
 *   - the tier PackageTemplates (Basic → Royal) linked to that ServiceTemplate.
 *
 * All routines are idempotent (safe to re-run): categories upsert on slug,
 * service templates match on category + name, package templates match on
 * service template + tier + name.
 * ============================================================================
 */

type Tier = "BASIC" | "STANDARD" | "PREMIUM" | "GRAND" | "ROYAL";
type PriceUnit =
  | "FIXED"
  | "PER_DAY"
  | "PER_NIGHT"
  | "PER_PLATE"
  | "PER_EVENT"
  | "PER_PERSON";

interface Inclusion {
  item: string;
  detail: string;
}

interface TierSeed {
  tier: Tier;
  name: string;
  price: number;
  priceUnit?: PriceUnit;
  altPrice?: number;
  altPriceLabel?: string;
  capacity?: string;
  duration?: string;
  highlights?: string[];
  inclusions: Inclusion[];
}

export interface TemplateGroup {
  categorySlug: string;
  categoryName: string;
  categoryIcon: string;
  categoryDescription: string;
  displayOrder: number;
  serviceType: VendorType;
  serviceTemplateName: string;
  serviceDescription: string;
  amenities?: string[];
  pricing?: Record<string, unknown>;
  policies?: Record<string, unknown>;
  highlights?: string[];
  subCategories?: { name: string; slug: string; description: string }[];
  tiers: TierSeed[];
}

const inc = (item: string, detail: string): Inclusion => ({ item, detail });

// Standard advance policy applied to most categories (from T&C section).
const STANDARD_POLICY = {
  advancePercent: 50,
  balanceDueDaysBeforeEvent: 3,
  gstPercent: 18,
  cancellation: [
    { window: "30+ days", refundPercent: 80 },
    { window: "15-30 days", refundPercent: 50 },
    { window: "7-14 days", refundPercent: 25 },
    { window: "<7 days", refundPercent: 0 },
  ],
};

// 100%-advance policy used for cake / dessert bookings.
const FULL_ADVANCE_POLICY = { ...STANDARD_POLICY, advancePercent: 100 };

// ----------------------------------------------------------------------------
// Seed routine
// ----------------------------------------------------------------------------

export async function seedTemplates(
  prisma: PrismaClient,
  groups: TemplateGroup[]
): Promise<{ categories: number; serviceTemplates: number; packageTemplates: number }> {
  let categories = 0;
  let serviceTemplates = 0;
  let packageTemplates = 0;

  for (const g of groups) {
    // 1. Category (idempotent on slug).
    const category = await prisma.category.upsert({
      where: { slug: g.categorySlug },
      update: {
        name: g.categoryName,
        description: g.categoryDescription,
        icon: g.categoryIcon,
        displayOrder: g.displayOrder,
        status: "ACTIVE",
      },
      create: {
        name: g.categoryName,
        slug: g.categorySlug,
        description: g.categoryDescription,
        icon: g.categoryIcon,
        displayOrder: g.displayOrder,
        status: "ACTIVE",
      },
    });
    categories++;

    // 1b. Sub-categories for this category (idempotent on categoryId + slug).
    if (g.subCategories?.length) {
      let subOrder = 1;
      for (const sub of g.subCategories) {
        await prisma.subCategory.upsert({
          where: { categoryId_slug: { categoryId: category.id, slug: sub.slug } },
          update: {
            name: sub.name,
            description: sub.description,
            displayOrder: subOrder,
            status: "ACTIVE",
          },
          create: {
            categoryId: category.id,
            name: sub.name,
            slug: sub.slug,
            description: sub.description,
            displayOrder: subOrder,
            status: "ACTIVE",
          },
        });
        subOrder++;
      }
    }

    // 2. Service template (match on category + name for idempotency).
    const existingTemplate = await prisma.serviceTemplate.findFirst({
      where: { categoryId: category.id, name: g.serviceTemplateName },
    });

    const serviceTemplateData = {
      categoryId: category.id,
      serviceType: g.serviceType,
      name: g.serviceTemplateName,
      description: g.serviceDescription,
      icon: g.categoryIcon,
      amenities: (g.amenities ?? []) as Prisma.InputJsonValue,
      pricing: (g.pricing ?? {}) as Prisma.InputJsonValue,
      policies: (g.policies ?? STANDARD_POLICY) as Prisma.InputJsonValue,
      highlights: g.highlights ?? [],
      status: "ACTIVE",
    };

    const serviceTemplate = existingTemplate
      ? await prisma.serviceTemplate.update({
          where: { id: existingTemplate.id },
          data: serviceTemplateData,
        })
      : await prisma.serviceTemplate.create({ data: serviceTemplateData });
    serviceTemplates++;

    // 3. Package tiers linked to the service template.
    let order = 1;
    for (const t of g.tiers) {
      const existingPkg = await prisma.packageTemplate.findFirst({
        where: {
          serviceTemplateId: serviceTemplate.id,
          tier: t.tier,
          name: t.name,
        },
      });

      const pkgData = {
        categoryId: category.id,
        serviceTemplateId: serviceTemplate.id,
        serviceType: g.serviceType,
        name: t.name,
        tier: t.tier as never,
        description: `${g.categoryName} — ${t.name}`,
        suggestedPrice: new Prisma.Decimal(t.price),
        priceUnit: (t.priceUnit ?? "FIXED") as never,
        altPrice: t.altPrice != null ? new Prisma.Decimal(t.altPrice) : null,
        altPriceLabel: t.altPriceLabel ?? null,
        capacity: t.capacity ?? null,
        duration: t.duration ?? null,
        inclusions: t.inclusions as Prisma.InputJsonValue,
        highlights: t.highlights ?? [],
        displayOrder: order++,
        status: "ACTIVE",
      };

      if (existingPkg) {
        await prisma.packageTemplate.update({ where: { id: existingPkg.id }, data: pkgData });
      } else {
        await prisma.packageTemplate.create({ data: pkgData });
      }
      packageTemplates++;
    }
  }

  return { categories, serviceTemplates, packageTemplates };
}

// Re-exported policy objects for the data module.
export { STANDARD_POLICY, FULL_ADVANCE_POLICY, inc };
