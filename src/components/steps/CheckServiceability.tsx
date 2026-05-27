import { useMemo, useState } from 'react';
import { checkServiceability } from '../../api/mockServiceability';
import type { ServiceabilityDraft } from '../../types/order';
import type { StepStatus } from '../../flow/stepMachine';

export function CheckServiceabilityStep({
  value,
  onComplete,
  setStatus,
  setError,
}: {
  value: ServiceabilityDraft | null;
  onComplete: (next: ServiceabilityDraft) => void;
  setStatus: (s: StepStatus) => void;
  setError: (msg: string | null) => void;
}) {
  const [address, setAddress] = useState(value?.address ?? '');
  const [loading, setLoading] = useState(false);

  const canCheck = useMemo(() => address.trim().length >= 3 && !loading, [address, loading]);

  async function onCheck() {
    const trimmed = address.trim();
    if (trimmed.length < 3) return;

    setError(null);
    setLoading(true);
    setStatus('in_progress');

    try {
      const result = await checkServiceability(trimmed);
      const next: ServiceabilityDraft = {
        address: trimmed,
        market: result.market,
        agentId: result.agentId,
        techId: result.techId,
      };
      onComplete(next);
      setStatus('complete');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Serviceability check failed.';
      setError(msg);
      setStatus('error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="oc-formGrid oc-formGrid1">
        <div className="oc-field">
          <div className="oc-label">Address</div>
          <input
            className="oc-input"
            value={address}
            placeholder="Enter street address (mock lookup)"
            aria-label="Address"
            onChange={(e) => {
              setAddress(e.target.value);
              setError(null);
              setStatus('idle');
            }}
          />
        </div>
      </div>

      <div className="oc-dividerRow" />

      <div className="oc-row" style={{ justifyContent: 'space-between' }}>
        <button className="oc-btn oc-btnPrimary" type="button" disabled={!canCheck} onClick={onCheck}>
          {loading ? 'Checking...' : 'Check serviceability'}
        </button>
        {value ? (
          <div className="oc-muted" style={{ fontSize: 12, fontWeight: 700 }}>
            Market: {value.market} • Agent: {value.agentId} • Tech: {value.techId}
          </div>
        ) : (
          <div className="oc-muted" style={{ fontSize: 12, fontWeight: 700 }}>
            Run serviceability to enable Next {'>>'}.
          </div>
        )}
      </div>
    </div>
  );
}

