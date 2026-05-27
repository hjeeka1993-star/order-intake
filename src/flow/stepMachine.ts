export type StepKey =
  | 'checkServiceability'
  | 'contactOptions'
  | 'planSelect'
  | 'fulfillmentDetails'
  | 'payment'
  | 'wrapUp';

export type StepStatus = 'idle' | 'in_progress' | 'complete' | 'error';

export const stepsMeta: Array<{ key: StepKey; label: string }> = [
  { key: 'checkServiceability', label: 'Check Serviceability' },
  { key: 'contactOptions', label: 'Contact options' },
  { key: 'planSelect', label: 'Plan & Order' },
  { key: 'fulfillmentDetails', label: 'Fulfillment details' },
  { key: 'payment', label: 'Payment (Coming soon)' },
  { key: 'wrapUp', label: 'Wrap up (Coming soon)' },
];

export const stepCount = stepsMeta.length;

export function createInitialStepStatuses(): Record<StepKey, StepStatus> {
  return stepsMeta.reduce((acc, s) => {
    acc[s.key] = 'idle';
    return acc;
  }, {} as Record<StepKey, StepStatus>);
}

export function stepIndexByKey(key: StepKey): number {
  return stepsMeta.findIndex((s) => s.key === key);
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return `${mm}:${ss}`;
}

