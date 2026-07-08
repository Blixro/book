// Client-side milestone plan estimator (Task 52.1 — display only).
// Mirrors the backend amount-tiered milestone rules so users see an indicative
// payment schedule before booking. The authoritative plan is returned by the
// API when the booking is created.

export interface EstimatedMilestone {
  step: number;
  name: string;
  percentage: number;
  amount: number;
  dueLabel: string;
}

interface Tier {
  steps: number;
  percentages: number[];
  names: string[];
  dueLabels: string[];
}

const tierFor = (amount: number): Tier => {
  if (amount < 50000) {
    return {
      steps: 2,
      percentages: [50, 50],
      names: ["Advance", "Final Payment"],
      dueLabels: ["On booking", "On event day"],
    };
  }
  if (amount < 200000) {
    return {
      steps: 3,
      percentages: [30, 40, 30],
      names: ["Advance", "Mid Payment", "Final Payment"],
      dueLabels: ["On booking", "15 days before", "On event day"],
    };
  }
  if (amount < 500000) {
    return {
      steps: 4,
      percentages: [25, 25, 25, 25],
      names: ["Advance", "Second", "Third", "Final"],
      dueLabels: ["On booking", "45 days before", "15 days before", "On event day"],
    };
  }
  if (amount < 1000000) {
    return {
      steps: 5,
      percentages: [20, 20, 20, 20, 20],
      names: ["Advance", "Second", "Third", "Fourth", "Final"],
      dueLabels: ["On booking", "60 days before", "30 days before", "15 days before", "On event day"],
    };
  }
  return {
    steps: 6,
    percentages: [20, 20, 15, 15, 15, 15],
    names: ["Advance", "Second", "Third", "Fourth", "Fifth", "Final"],
    dueLabels: [
      "On booking",
      "90 days before",
      "60 days before",
      "30 days before",
      "15 days before",
      "On event day",
    ],
  };
};

export const estimateMilestones = (totalAmount: number): EstimatedMilestone[] => {
  if (!totalAmount || totalAmount <= 0) return [];
  const tier = tierFor(totalAmount);
  let allocated = 0;
  return tier.percentages.map((pct, i) => {
    const isLast = i === tier.percentages.length - 1;
    const amount = isLast
      ? Math.round(totalAmount - allocated)
      : Math.round((totalAmount * pct) / 100);
    allocated += amount;
    return {
      step: i + 1,
      name: tier.names[i],
      percentage: pct,
      amount,
      dueLabel: tier.dueLabels[i],
    };
  });
};
