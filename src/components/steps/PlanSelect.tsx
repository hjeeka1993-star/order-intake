import { useEffect, useMemo, useState } from 'react';
import { getPlans } from '../../api/mockCatalog';
import type { Plan } from '../../api/mockCatalog';
import type { PlanDraft } from '../../types/order';
import type { StepStatus } from '../../flow/stepMachine';

export function PlanSelectStep({
  value,
  onComplete,
  setStatus,
  setError,
}: {
  value: PlanDraft | null;
  onComplete: (next: PlanDraft) => void;
  setStatus: (s: StepStatus) => void;
  setError: (msg: string | null) => void;
}) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState(value?.planId ?? '');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await getPlans();
        if (!cancelled) setPlans(result);
      } catch (e) {
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : 'Failed to load plans.';
          setError(msg);
          setStatus('error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [setError, setStatus]);

  const selectedPlan = useMemo(() => plans.find((p) => p.id === selectedPlanId) ?? null, [plans, selectedPlanId]);

  useEffect(() => {
    setError(null);
    if (!selectedPlan) {
      setStatus('idle');
      return;
    }

    const next: PlanDraft = {
      planId: selectedPlan.id,
      name: selectedPlan.name,
      speedMbps: selectedPlan.speedMbps,
    };
    onComplete(next);
    setStatus('complete');
  }, [onComplete, selectedPlan, setError, setStatus]);

  return (
    <div>
      {loading ? <div className="oc-muted">Loading plans...</div> : null}

      <div className="oc-dividerRow" />

      <div className="oc-slotGrid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        {plans.map((p) => {
          const active = p.id === selectedPlanId;
          return (
            <button
              key={p.id}
              type="button"
              className={`oc-slotBtn ${active ? 'oc-slotBtnActive' : ''}`}
              onClick={() => setSelectedPlanId(p.id)}
            >
              <div className="oc-slotTime">{p.name}</div>
              <div className="oc-slotMeta">Speed: {p.speedMbps} Mbps</div>
              <div className="oc-slotMeta" style={{ marginTop: 10, lineHeight: 1.35 }}>
                {p.marketingText}
              </div>
            </button>
          );
        })}
      </div>

      {!selectedPlan ? (
        <div className="oc-error" style={{ marginTop: 12 }}>
          Select a plan to enable Next &gt;&gt;.
        </div>
      ) : null}
    </div>
  );
}

