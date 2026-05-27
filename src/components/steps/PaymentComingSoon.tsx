import { useEffect } from 'react';
import type { StepStatus } from '../../flow/stepMachine';

export function PaymentComingSoonStep({
  setStatus,
}: {
  setStatus: (s: StepStatus) => void;
}) {
  useEffect(() => {
    setStatus('complete');
  }, [setStatus]);

  return (
    <div>
      <div className="oc-bubble" style={{ marginBottom: 12, color: 'var(--text-default)' }}>
        Payment is coming soon (prototype stub).
      </div>
      <div className="oc-card">
        <div className="oc-cardTitle">What will be built next</div>
        <div className="oc-cardValue">Credit card / Bank account / Finish &amp; Pay</div>
      </div>
    </div>
  );
}

