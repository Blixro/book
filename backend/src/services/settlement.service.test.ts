import {
  computeSettlementForPeriod,
  getReleaseLineItems,
  toSettlementView,
  maskBankDetails,
  indianFinancialYear,
  isBankTransferConfigured,
} from "./settlement.service";

// ----------------------------------------------------------------------------
// Lightweight in-memory PrismaLike fake.
//
// computeSettlementForPeriod / getReleaseLineItems touch only three methods:
//   escrowWallet.findUnique, escrowTransaction.findMany, settlement.findMany
// so we hand-roll a minimal fake instead of standing up a database. The fake
// returns preset rows; date-range filtering is exercised at the route layer.
// ----------------------------------------------------------------------------

interface FakeRelease {
  id: string;
  bookingId: string | null;
  amount: number;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  completedAt: Date | null;
  booking?: { bookingNumber: string } | null;
}

function makeFakeTx(opts: {
  wallet?: { id: string } | null;
  releases?: FakeRelease[];
  priorSettlements?: { transactions: string[] }[];
}) {
  const releases = opts.releases ?? [];
  return {
    escrowWallet: {
      findUnique: jest.fn(async () =>
        opts.wallet === undefined ? { id: "wallet-1" } : opts.wallet
      ),
    },
    escrowTransaction: {
      findMany: jest.fn(async (args: { where?: { id?: { in?: string[] } } }) => {
        // getReleaseLineItems queries by id-in; filter accordingly.
        const ids = args?.where?.id?.in;
        if (ids) return releases.filter((r) => ids.includes(r.id));
        return releases;
      }),
    },
    settlement: {
      findMany: jest.fn(async () => opts.priorSettlements ?? []),
    },
  } as never;
}

const release = (over: Partial<FakeRelease> & { id: string }): FakeRelease => ({
  bookingId: "booking-" + over.id,
  amount: 0,
  metadata: null,
  createdAt: new Date("2025-05-01T00:00:00Z"),
  completedAt: new Date("2025-05-01T00:00:00Z"),
  booking: { bookingNumber: "BK-" + over.id },
  ...over,
});

// ----------------------------------------------------------------------------
// computeSettlementForPeriod — aggregation (Req 13.1 / 13.2)
// ----------------------------------------------------------------------------

describe("settlement - computeSettlementForPeriod", () => {
  it("aggregates revenue, commission, GST, TDS and net from release metadata", async () => {
    // Two releases: gross 10,000 (comm 1,000, gst 180, tds 10, net 8,810)
    //               gross  5,000 (comm   500, gst  90, tds  5, net 4,405)
    const tx = makeFakeTx({
      releases: [
        release({
          id: "r1",
          amount: 8810,
          metadata: {
            grossAmount: 10000,
            commissionAmount: 1000,
            gstAmount: 180,
            tdsAmount: 10,
            netToVendor: 8810,
          },
        }),
        release({
          id: "r2",
          amount: 4405,
          metadata: {
            grossAmount: 5000,
            commissionAmount: 500,
            gstAmount: 90,
            tdsAmount: 5,
            netToVendor: 4405,
          },
        }),
      ],
    });

    const result = await computeSettlementForPeriod(tx, {
      vendorId: "vendor-1",
    });

    expect(result.releaseCount).toBe(2);
    expect(result.totalRevenue).toBe(15000);
    expect(result.totalCommission).toBe(1500);
    expect(result.gstAmount).toBe(270);
    expect(result.tdsAmount).toBe(15);
    expect(result.netAmount).toBe(13215);
    expect(result.transactionIds).toEqual(["r1", "r2"]);
    expect(result.bookingIds.sort()).toEqual(["booking-r1", "booking-r2"]);
    expect(result.lineItems).toHaveLength(2);
    expect(result.lineItems[0].bookingNumber).toBe("BK-r1");
  });

  it("excludes releases already attached to a non-FAILED settlement", async () => {
    const tx = makeFakeTx({
      releases: [
        release({
          id: "r1",
          amount: 8810,
          metadata: {
            grossAmount: 10000,
            commissionAmount: 1000,
            gstAmount: 180,
            tdsAmount: 10,
            netToVendor: 8810,
          },
        }),
        release({
          id: "r2",
          amount: 4405,
          metadata: {
            grossAmount: 5000,
            commissionAmount: 500,
            gstAmount: 90,
            tdsAmount: 5,
            netToVendor: 4405,
          },
        }),
      ],
      priorSettlements: [{ transactions: ["r1"] }],
    });

    const result = await computeSettlementForPeriod(tx, {
      vendorId: "vendor-1",
    });

    expect(result.releaseCount).toBe(1);
    expect(result.transactionIds).toEqual(["r2"]);
    expect(result.totalRevenue).toBe(5000);
    expect(result.netAmount).toBe(4405);
  });

  it("reconstructs GST (18%) and TDS (1%) from commission when metadata is sparse", async () => {
    // Only commission recorded; net falls back to the transaction amount.
    const tx = makeFakeTx({
      releases: [
        release({
          id: "r1",
          amount: 8810,
          metadata: { commissionAmount: 1000, grossAmount: 10000, netToVendor: 8810 },
        }),
      ],
    });

    const result = await computeSettlementForPeriod(tx, {
      vendorId: "vendor-1",
    });

    expect(result.gstAmount).toBe(180); // 1000 * 18%
    expect(result.tdsAmount).toBe(10); // 1000 * 1%
    expect(result.netAmount).toBe(8810);
  });

  it("returns an empty computation when the vendor has no wallet", async () => {
    const tx = makeFakeTx({ wallet: null });
    const result = await computeSettlementForPeriod(tx, {
      vendorId: "vendor-1",
    });
    expect(result.releaseCount).toBe(0);
    expect(result.netAmount).toBe(0);
    expect(result.lineItems).toHaveLength(0);
  });

  it("returns an empty computation when there are no releases", async () => {
    const tx = makeFakeTx({ releases: [] });
    const result = await computeSettlementForPeriod(tx, {
      vendorId: "vendor-1",
    });
    expect(result.releaseCount).toBe(0);
    expect(result.netAmount).toBe(0);
  });
});

// ----------------------------------------------------------------------------
// getReleaseLineItems — rebuild for an existing settlement
// ----------------------------------------------------------------------------

describe("settlement - getReleaseLineItems", () => {
  it("rebuilds line items for the given transaction ids only", async () => {
    const tx = makeFakeTx({
      releases: [
        release({
          id: "r1",
          amount: 8810,
          metadata: {
            grossAmount: 10000,
            commissionAmount: 1000,
            gstAmount: 180,
            tdsAmount: 10,
            netToVendor: 8810,
          },
        }),
        release({
          id: "r2",
          amount: 4405,
          metadata: {
            grossAmount: 5000,
            commissionAmount: 500,
            gstAmount: 90,
            tdsAmount: 5,
            netToVendor: 4405,
          },
        }),
      ],
    });

    const items = await getReleaseLineItems(tx, ["r2"]);
    expect(items).toHaveLength(1);
    expect(items[0].transactionId).toBe("r2");
    expect(items[0].grossAmount).toBe(5000);
    expect(items[0].netAmount).toBe(4405);
  });

  it("returns an empty array for no ids", async () => {
    const tx = makeFakeTx({ releases: [] });
    expect(await getReleaseLineItems(tx, [])).toEqual([]);
  });
});

// ----------------------------------------------------------------------------
// indianFinancialYear (Apr 1 – Mar 31)
// ----------------------------------------------------------------------------

describe("settlement - indianFinancialYear", () => {
  it("maps April onwards to the year that starts that April", () => {
    expect(indianFinancialYear(new Date("2025-04-01T00:00:00Z"))).toBe("2025-26");
    expect(indianFinancialYear(new Date("2025-12-31T00:00:00Z"))).toBe("2025-26");
  });

  it("maps Jan–Mar to the preceding April's financial year", () => {
    expect(indianFinancialYear(new Date("2026-03-31T00:00:00Z"))).toBe("2025-26");
    expect(indianFinancialYear(new Date("2026-01-15T00:00:00Z"))).toBe("2025-26");
  });
});

// ----------------------------------------------------------------------------
// maskBankDetails (PII minimisation)
// ----------------------------------------------------------------------------

describe("settlement - maskBankDetails", () => {
  it("keeps only the last 4 digits of the account number", () => {
    const masked = maskBankDetails({
      accountNumber: "123456789012",
      ifsc: "HDFC0001234",
      accountHolder: "Acme Events",
    }) as Record<string, unknown>;
    expect(masked.accountNumber).toBe("XXXXXXXX9012");
    expect(masked.ifsc).toBe("HDFC0001234");
    expect(masked.accountHolder).toBe("Acme Events");
  });

  it("passes through non-object values unchanged", () => {
    expect(maskBankDetails(null)).toBeNull();
    expect(maskBankDetails("nope" as never)).toBe("nope");
  });
});

// ----------------------------------------------------------------------------
// toSettlementView — numeric coercion + masking
// ----------------------------------------------------------------------------

describe("settlement - toSettlementView", () => {
  it("coerces Decimal-like fields to numbers and masks bank details", () => {
    const now = new Date();
    const view = toSettlementView({
      id: "s1",
      vendorId: "v1",
      amount: 15000,
      commissionAmount: 1500,
      tdsAmount: 15,
      gstAmount: 270,
      netAmount: 13215,
      bookings: ["b1", "b2"],
      transactions: ["r1", "r2"],
      status: "PENDING",
      bankDetails: {
        accountNumber: "999988887777",
        ifsc: "ICIC0000123",
        accountHolder: "Star Decor",
      },
      transferReference: null,
      transferredAt: null,
      createdAt: now,
      updatedAt: now,
    });

    expect(view.netAmount).toBe(13215);
    expect(view.bookings).toHaveLength(2);
    expect((view.bankDetails as Record<string, unknown>).accountNumber).toBe(
      "XXXXXXXX7777"
    );
  });
});

// ----------------------------------------------------------------------------
// isBankTransferConfigured — defaults to false without RazorpayX env
// ----------------------------------------------------------------------------

describe("settlement - isBankTransferConfigured", () => {
  it("is false when RazorpayX payout credentials are absent (dev default)", () => {
    expect(isBankTransferConfigured()).toBe(false);
  });
});
