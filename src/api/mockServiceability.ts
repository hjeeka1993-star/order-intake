export type ServiceabilityResult = {
  serviceable: true;
  market: string;
  agentId: string;
  techId: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function checkServiceability(address: string): Promise<ServiceabilityResult> {
  const trimmed = address.trim();
  // Prototype-friendly: accept short values like "London" for UI testing.
  if (trimmed.length < 3) {
    throw new Error('Please enter a more complete address (min 3 chars).');
  }

  // Mock latency so the UI shows a loading state.
  await sleep(900);

  // Hardcoded mock values for UI.
  const market = trimmed.toLowerCase().includes('london') ? 'London' : 'Eastern';
  return {
    serviceable: true,
    market,
    agentId: 'A-10293',
    techId: 'T-55421',
  };
}

