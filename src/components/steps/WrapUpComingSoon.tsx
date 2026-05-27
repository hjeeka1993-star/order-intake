import { useEffect } from 'react';
import type { StepStatus } from '../../flow/stepMachine';

export function WrapUpComingSoonStep({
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
        Wrap up is coming soon (prototype stub).
      </div>
      <div className="oc-card">
        <div className="oc-cardTitle">What will be built next</div>
        <div className="oc-cardValue">Customer confirmation + CRM wrap-up actions</div>
      </div>
    </div>
  );
}

