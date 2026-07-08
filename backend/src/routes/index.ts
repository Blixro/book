import { Router } from "express";
import authRoutes from "./auth";
import categoryRoutes from "./categories";
import vendorRoutes from "./vendors";
import serviceRoutes from "./services";
import bookingRoutes from "./bookings";
import adminRoutes from "./admin";
import userRoutes from "./users";
import paymentRoutes from "./payments";
import reviewRoutes, {
  vendorReviews,
  serviceReviews,
  adminReviews,
} from "./reviews";
import notificationRoutes from "./notifications";
import quoteRoutes from "./quotes";
import siteVisitRoutes from "./siteVisits";
import searchRoutes from "./search";
import uploadRoutes from "./upload";
import escrowRoutes from "./escrow";
import settlementRoutes, { adminSettlements } from "./settlements";
import cancellationRoutes, { adminCancellations } from "./cancellations";
import packageRoutes, { adminPackages } from "./packages";
import packageTemplateRoutes, {
  adminPackageTemplates,
  vendorPackages,
} from "./packageTemplates";
import serviceTemplateRoutes, {
  adminServiceTemplates,
} from "./serviceTemplates";
import promotionRoutes from "./promotions";
import referralRoutes from "./referrals";
import availabilityRoutes from "./availability";
import supportRoutes from "./support";
import monitoringRoutes from "./monitoring";
import privacyRoutes from "./privacy";
import dataExportRoutes from "./dataExport";
import chatRoutes from "./chat";

const router = Router();

// API v1 routes
router.use("/auth", authRoutes);
router.use("/categories", categoryRoutes);
router.use("/vendors", vendorRoutes);
router.use("/services", serviceRoutes);
router.use("/bookings", bookingRoutes);
// Mount admin sub-routers BEFORE the general /admin router so their specific
// paths (e.g. PUT /admin/settlements/:id/process) match first.
router.use("/admin/settlements", adminSettlements);
router.use("/admin/cancellations", adminCancellations);
router.use("/admin/reviews", adminReviews);
router.use("/admin/packages", adminPackages);
router.use("/admin/package-templates", adminPackageTemplates);
router.use("/admin/service-templates", adminServiceTemplates);
router.use("/admin/exports", dataExportRoutes);
router.use("/admin", adminRoutes);
router.use("/users", userRoutes);
router.use("/payments", paymentRoutes);
// Mount the review listing sub-routers (GET /vendors/:id/reviews and
// /services/:id/reviews) alongside the main vendor/service routers.
router.use("/vendors", vendorReviews);
router.use("/services", serviceReviews);
router.use("/reviews", reviewRoutes);
router.use("/notifications", notificationRoutes);
router.use("/quotes", quoteRoutes);
router.use("/site-visits", siteVisitRoutes);
router.use("/search", searchRoutes);
router.use("/upload", uploadRoutes);
router.use("/escrow", escrowRoutes);
router.use("/settlements", settlementRoutes);
router.use("/cancellations", cancellationRoutes);
router.use("/packages", packageRoutes);
router.use("/package-templates", packageTemplateRoutes);
router.use("/service-templates", serviceTemplateRoutes);
router.use("/vendor/packages", vendorPackages);
router.use("/promotions", promotionRoutes);
router.use("/referrals", referralRoutes);
router.use("/availability", availabilityRoutes);
router.use("/support", supportRoutes);
router.use("/monitoring", monitoringRoutes);
router.use("/privacy", privacyRoutes);
router.use("/chat", chatRoutes);

export default router;
