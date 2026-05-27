import { useEffect, useMemo, useState } from 'react';
import { createMockOrders } from './api/mockSkedulo';
import type { ContactDraft, FulfillmentDraft, OrderDraft, PlanDraft, ServiceabilityDraft } from './types/order';
import { createInitialStepStatuses, formatClock, stepsMeta, type StepKey, type StepStatus } from './flow/stepMachine';
import { ScriptBubble } from './components/ScriptBubble';
import { CustomerHeader } from './components/CustomerHeader';
import { OrdersTable } from './components/OrdersTable';
import { WorkOrdersTable } from './components/WorkOrdersTable';
import { CheckServiceabilityStep } from './components/steps/CheckServiceability';
import { ContactOptionsStep } from './components/steps/ContactOptions';
import { PlanSelectStep } from './components/steps/PlanSelect';
import { FulfillmentDetailsStep } from './components/steps/FulfillmentDetails';
import { PaymentComingSoonStep } from './components/steps/PaymentComingSoon';
import { WrapUpComingSoonStep } from './components/steps/WrapUpComingSoon';
import './App.css';

const TARGET_CALL_MS = 6 * 60 * 1000;

const initialDraft: OrderDraft = {
  serviceability: null,
  contact: null,
  plan: null,
  fulfillment: null,
  productOrders: [],
  workOrders: [],
};

function draftEqualsContact(a: ContactDraft, b: ContactDraft): boolean {
  return (
    a.phone === b.phone &&
    a.email === b.email &&
    a.callbackPreference === b.callbackPreference &&
    a.marketingOptIn === b.marketingOptIn &&
    a.socialHandles === b.socialHandles
  );
}

function draftEqualsService(a: ServiceabilityDraft, b: ServiceabilityDraft): boolean {
  return a.address === b.address && a.market === b.market && a.agentId === b.agentId && a.techId === b.techId;
}

function draftEqualsPlan(a: PlanDraft, b: PlanDraft): boolean {
  return a.planId === b.planId;
}

function draftEqualsFulfillment(a: FulfillmentDraft, b: FulfillmentDraft): boolean {
  return (
    a.installDateUtcIso === b.installDateUtcIso &&
    a.slotId === b.slotId &&
    a.slotStartUtcIso === b.slotStartUtcIso &&
    a.slotEndUtcIso === b.slotEndUtcIso &&
    a.waitlist === b.waitlist &&
    a.specialInstructions === b.specialInstructions
  );
}

export default function App() {
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const currentStep = stepsMeta[currentStepIndex];
  const currentStepKey = currentStep.key;

  const [stepStatuses, setStepStatuses] = useState<Record<StepKey, StepStatus>>(() => createInitialStepStatuses());
  const currentStatus = stepStatuses[currentStepKey];

  const [draft, setDraft] = useState<OrderDraft>(initialDraft);
  const [stepError, setStepError] = useState<string | null>(null);

  const [ordersTab, setOrdersTab] = useState<'product' | 'work'>('product');

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const timerElapsed = formatClock(now - startedAt);
  const timerTarget = formatClock(TARGET_CALL_MS);
  const timerProgressPct = useMemo(() => {
    const pct = (now - startedAt) / TARGET_CALL_MS;
    return Math.max(0, Math.min(1, pct)) * 100;
  }, [now, startedAt]);

  function setCurrentStepStatus(status: StepStatus) {
    setStepStatuses((prev) => {
      if (prev[currentStepKey] === status) return prev;
      return { ...prev, [currentStepKey]: status };
    });
  }

  // A step is reachable if it's the current/earlier step, or every step before
  // it is complete (so the agent can jump straight to any unlocked step).
  function isStepReachable(index: number): boolean {
    if (index <= currentStepIndex) return true;
    for (let i = 0; i < index; i++) {
      if (stepStatuses[stepsMeta[i].key] !== 'complete') return false;
    }
    return true;
  }

  // Navigation preserves all draft data — moving between steps never discards
  // what was already entered.
  function goToStep(index: number) {
    if (index < 0 || index >= stepsMeta.length) return;
    if (index === currentStepIndex) return;
    if (!isStepReachable(index)) return;
    setStepError(null);
    setCurrentStepIndex(index);
  }

  function goNext() {
    if (currentStatus !== 'complete') return;
    if (currentStepIndex >= stepsMeta.length - 1) return;
    setStepError(null);
    setCurrentStepIndex(currentStepIndex + 1);
  }

  function goBack() {
    if (currentStepIndex <= 0) return;
    setStepError(null);
    setCurrentStepIndex(currentStepIndex - 1);
  }

  function cancelAll() {
    setStepError(null);
    setCurrentStepIndex(0);
    setStepStatuses(createInitialStepStatuses());
    setDraft(initialDraft);
    setOrdersTab('product');
  }

  const canGoNext = currentStatus === 'complete' && currentStepIndex < stepsMeta.length - 1;

  const statusPill =
    currentStatus === 'complete'
      ? { cls: 'oc-statusPill--ok', label: 'Complete' }
      : currentStatus === 'error'
        ? { cls: 'oc-statusPill--err', label: 'Needs attention' }
        : currentStatus === 'in_progress'
          ? { cls: 'oc-statusPill--info', label: 'In progress' }
          : { cls: 'oc-statusPill--info', label: 'Awaiting input' };

  function handleServiceComplete(next: ServiceabilityDraft) {
    setDraft((prev) => {
      if (prev.serviceability && draftEqualsService(prev.serviceability, next)) return prev;
      return { ...prev, serviceability: next };
    });
  }

  function handleContactComplete(next: ContactDraft) {
    setDraft((prev) => {
      if (prev.contact && draftEqualsContact(prev.contact, next)) return prev;
      return { ...prev, contact: next };
    });
  }

  function handlePlanComplete(next: PlanDraft) {
    setDraft((prev) => {
      if (prev.plan && draftEqualsPlan(prev.plan, next)) return prev;
      return { ...prev, plan: next };
    });
  }

  function handleFulfillmentComplete(next: FulfillmentDraft) {
    setDraft((prev) => {
      if (prev.fulfillment && draftEqualsFulfillment(prev.fulfillment, next)) return prev;
      if (!prev.serviceability || !prev.plan) return { ...prev, fulfillment: next };

      const { productOrders, workOrders } = createMockOrders({
        planId: prev.plan.planId,
        market: prev.serviceability.market,
        techId: prev.serviceability.techId,
        slotId: next.slotId,
        installDateUtcIso: next.installDateUtcIso,
      });

      return { ...prev, fulfillment: next, productOrders, workOrders };
    });
  }

  const stepPanel = (() => {
    switch (currentStepKey) {
      case 'checkServiceability':
        return (
          <CheckServiceabilityStep value={draft.serviceability} onComplete={handleServiceComplete} setStatus={setCurrentStepStatus} setError={setStepError} />
        );
      case 'contactOptions':
        return (
          <ContactOptionsStep value={draft.contact} onComplete={handleContactComplete} setStatus={setCurrentStepStatus} setError={setStepError} />
        );
      case 'planSelect':
        return (
          <PlanSelectStep value={draft.plan} onComplete={handlePlanComplete} setStatus={setCurrentStepStatus} setError={setStepError} />
        );
      case 'fulfillmentDetails':
        return (
          <FulfillmentDetailsStep value={draft.fulfillment} serviceability={draft.serviceability} onComplete={handleFulfillmentComplete} setStatus={setCurrentStepStatus} setError={setStepError} />
        );
      case 'payment':
        return <PaymentComingSoonStep setStatus={setCurrentStepStatus} />;
      case 'wrapUp':
        return <WrapUpComingSoonStep setStatus={setCurrentStepStatus} />;
      default:
        return null;
    }
  })();

  return (
    <div className="oc-app">
      <header className="oc-topBar">
        <div className="oc-topBarInner">
          <div className="oc-brand">
            <div className="oc-brandMark" aria-hidden="true">
              OF
            </div>
            <div className="oc-brandText">
              <div className="oc-brandName">Omni Fiber</div>
              <div className="oc-brandSub">Order Intake Console</div>
            </div>
          </div>
          <div className="oc-timer">
            <div className="oc-timerWrap">
              <div className="oc-timerLabel">Call timer</div>
              <div className="oc-timerValue">
                {timerElapsed} / {timerTarget}
              </div>
            </div>
            <div className="oc-timerBar" aria-hidden="true">
              <div className="oc-timerBarFill" style={{ width: `${timerProgressPct}%` }} />
            </div>
          </div>
        </div>
      </header>

      <div className="oc-layout">
        <nav className="oc-rail" aria-label="Order workflow steps">
          <div className="oc-railTitle">Order workflow</div>
          {stepsMeta.map((s, idx) => {
            const status = stepStatuses[s.key];
            const isActive = idx === currentStepIndex;
            const isComplete = status === 'complete';
            const reachable = isStepReachable(idx);
            const itemClass = [
              'oc-stepItem',
              isActive ? 'oc-stepItemActive' : '',
              isComplete && !isActive ? 'oc-stepItemComplete' : '',
              status === 'error' ? 'oc-stepItemError' : '',
              !reachable ? 'oc-stepItemLocked' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <button
                type="button"
                key={s.key}
                className={itemClass}
                onClick={() => goToStep(idx)}
                disabled={!reachable}
                aria-current={isActive ? 'step' : undefined}
              >
                <div className="oc-stepNum">{isComplete && !isActive ? '✓' : idx + 1}</div>
                <div className="oc-stepMeta">
                  <div className="oc-stepLabel">{s.label}</div>
                  <div className="oc-stepSub">
                    {status === 'complete'
                      ? 'Complete'
                      : status === 'error'
                        ? 'Needs attention'
                        : isActive
                          ? 'In progress'
                          : reachable
                            ? 'Ready'
                            : 'Locked'}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        <main className="oc-content">
          <ScriptBubble />
          <CustomerHeader draft={draft} />

          <section className="oc-stepPanel" aria-label="Step panel">
            <div className="oc-stepPanelHeader">
              <div>
                <div className="oc-stepPanelStep">
                  Step {currentStepIndex + 1} of {stepsMeta.length}
                </div>
                <div className="oc-stepPanelTitle">{currentStep.label}</div>
              </div>
              <span className={`oc-statusPill ${statusPill.cls}`}>{statusPill.label}</span>
            </div>

            {stepError ? (
              <div className="oc-error" style={{ marginBottom: 12 }}>
                {stepError}
              </div>
            ) : null}

            {stepPanel}

            <div className="oc-btnRow">
              <div className="oc-btnGroup">
                <button type="button" className="oc-btn oc-btnDanger" onClick={cancelAll}>
                  Cancel
                </button>
                <button type="button" className="oc-btn" onClick={goBack} disabled={currentStepIndex === 0}>
                  &lt;&lt; Back
                </button>
              </div>
              <div className="oc-btnGroup">
                <button type="button" className="oc-btn oc-btnPrimary" onClick={goNext} disabled={!canGoNext}>
                  Next &gt;&gt;
                </button>
              </div>
            </div>
          </section>

          <section className="oc-ordersTabs" aria-label="Orders">
            <button type="button" className={`oc-tabBtn ${ordersTab === 'product' ? 'oc-tabBtnActive' : ''}`} onClick={() => setOrdersTab('product')}>
              Product Orders ({draft.productOrders.length})
            </button>
            <button type="button" className={`oc-tabBtn ${ordersTab === 'work' ? 'oc-tabBtnActive' : ''}`} onClick={() => setOrdersTab('work')}>
              Work Orders ({draft.workOrders.length})
            </button>
          </section>

          {ordersTab === 'product' ? <OrdersTable orders={draft.productOrders} /> : <WorkOrdersTable orders={draft.workOrders} />}
        </main>
      </div>
    </div>
  );
}

