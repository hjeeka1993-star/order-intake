export type Plan = {
  id: string;
  name: string;
  speedMbps: number;
  marketingText: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getPlans(): Promise<Plan[]> {
  await sleep(500);

  // Opaque IDs (catalog-style) returned by the mock catalog.
  return [
    {
      id: 'F0032580888OMNI500MREG2024',
      name: '500 Mbps Internet',
      speedMbps: 500,
      marketingText: 'Fast fiber speeds for streaming, gaming, and work-from-home.',
    },
    {
      id: 'F0032580888OMNI1000MREG2024',
      name: '1 Gbps Internet',
      speedMbps: 1000,
      marketingText: 'Premium fiber speeds with room for every device.',
    },
    {
      id: 'F0032580888OMNI250MREG2024',
      name: '250 Mbps Internet',
      speedMbps: 250,
      marketingText: 'Reliable everyday speeds at an easy price point.',
    },
  ];
}

