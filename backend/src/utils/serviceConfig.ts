import { VendorType } from "@prisma/client";
import { prisma } from "../index";
import { NotFoundError, ForbiddenError } from "./appError";

/**
 * Shared ownership / type-guard helpers used by the service-type specific
 * configuration routers (photography, catering, DJ, tent house, ...).
 *
 * These service types do not have dedicated relational models. Their domain
 * configuration is persisted as a single typed JSON object on the owning
 * Service row (e.g. Service.photographyConfig). The helpers below centralize
 * the common read / authorize / persist logic so each router stays focused on
 * its own validation + shaping concerns.
 */

/**
 * Load a service by id, throwing a 404 when it does not exist. Used by the
 * public read endpoints which do not require ownership.
 */
export async function getServiceOrThrow(serviceId: string) {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
  });
  if (!service) {
    throw new NotFoundError("Service not found");
  }
  return service;
}

/**
 * Load a service and verify that:
 *   1. The authenticated user has an associated vendor profile.
 *   2. The service belongs to that vendor.
 *   3. The service is of the expected service type.
 *
 * This gates all mutating configuration operations to the owning vendor of a
 * correctly-typed service.
 *
 * @throws {ForbiddenError} when the vendor is missing, does not own the
 *   service, or the service is of the wrong type.
 * @throws {NotFoundError} when the service does not exist.
 */
export async function getOwnedServiceOfType(
  serviceId: string,
  vendorId: string | undefined,
  requiredType: VendorType
) {
  if (!vendorId) {
    throw new ForbiddenError(
      "Vendor profile required to manage this service configuration"
    );
  }
  const service = await getServiceOrThrow(serviceId);
  if (service.vendorId !== vendorId) {
    throw new ForbiddenError("You do not have access to this service");
  }
  if (service.serviceType !== requiredType) {
    throw new ForbiddenError(
      `This configuration can only be managed on ${requiredType} services`
    );
  }
  return service;
}

/**
 * Normalize a (possibly null / non-object / array) JSON value into a plain
 * object config, or null when no config has been set yet.
 */
export function normalizeConfigObject<T>(raw: unknown): T | null {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as T;
  }
  return null;
}
