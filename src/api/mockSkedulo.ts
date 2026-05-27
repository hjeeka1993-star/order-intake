export type Slot = {
  slotId: string;
  startUtcIso: string;
  endUtcIso: string;
};

export type ProductOrder = {
  orderId: string;
  description: string;
  status: string;
};

export type WorkOrder = {
  workOrderId: string;
  jobType: 'ResDropInstall';
  region: string;
  slotId: string;
  status: string;
  techId: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hashString(input: string): number {
  // Tiny deterministic hash for mock IDs.
  let hash = 0;
  for (let i = 0; i < input.length; i++) hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  return hash;
}

function isoFromBaseHours(baseUtcDateIso: string, startHourUtc: number, addMinutes = 0): string {
  const base = new Date(baseUtcDateIso);
  base.setUTCHours(startHourUtc, addMinutes, 0, 0);
  return base.toISOString();
}

export async function searchSlots(args: {
  market: string;
  installDateUtcIso: string; // YYYY-MM-DD treated as UTC by Date parsing
}): Promise<Slot[]> {
  await sleep(650);

  const { market, installDateUtcIso } = args;
  const bias = hashString(market + installDateUtcIso) % 3;

  // Provide a few time windows; label formatting happens in the UI via Intl time zones.
  const windows = [
    { startHourUtc: 13 + bias, endHourUtc: 15 + bias },
    { startHourUtc: 16 + bias, endHourUtc: 18 + bias },
    { startHourUtc: 19 + bias, endHourUtc: 21 + bias },
  ];

  return windows.map((w, idx) => ({
    // Ensure stable uniqueness across slots (used as React keys and user selection).
    slotId: `SLOT-${idx}-${hashString(`${market}-${installDateUtcIso}-${idx}`)}`,
    startUtcIso: isoFromBaseHours(installDateUtcIso, w.startHourUtc),
    endUtcIso: isoFromBaseHours(installDateUtcIso, w.endHourUtc),
  }));
}

export function createMockOrders(args: {
  planId: string;
  market: string;
  techId: string;
  slotId: string;
  installDateUtcIso: string;
}) {
  const { planId, market, techId, slotId, installDateUtcIso } = args;
  const base = hashString([planId, market, slotId, installDateUtcIso].join('|')) % 1000000;

  const productOrders: ProductOrder[] = [
    {
      orderId: `S-${base}`,
      description: 'Internet service',
      status: 'Pending',
    },
    {
      orderId: `S-${base + 1}`,
      description: 'Installation equipment bundle',
      status: 'Pending',
    },
  ];

  const workOrders: WorkOrder[] = [
    {
      workOrderId: `WO-${base}`,
      jobType: 'ResDropInstall',
      region: market,
      slotId,
      status: 'Scheduled',
      techId,
    },
  ];

  return { productOrders, workOrders };
}

