import { useEffect, useMemo, useState } from 'react';
import { searchSlots } from '../../api/mockSkedulo';
import type { FulfillmentDraft, ServiceabilityDraft } from '../../types/order';
import type { StepStatus } from '../../flow/stepMachine';
import type { Slot } from '../../api/mockSkedulo';

const DISPLAY_TZ = 'America/New_York';

function formatSlotTime(utcIso: string): string {
  const d = new Date(utcIso);
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: DISPLAY_TZ }).format(d);
}

export function FulfillmentDetailsStep({
  value,
  serviceability,
  onComplete,
  setStatus,
  setError,
}: {
  value: FulfillmentDraft | null;
  serviceability: ServiceabilityDraft | null;
  onComplete: (next: FulfillmentDraft) => void;
  setStatus: (s: StepStatus) => void;
  setError: (msg: string | null) => void;
}) {
  const [installDate, setInstallDate] = useState(value?.installDateUtcIso ?? '');
  const [slots, setSlots] = useState<Slot[]>(
    value
      ? [
          {
            slotId: value.slotId,
            startUtcIso: value.slotStartUtcIso,
            endUtcIso: value.slotEndUtcIso,
          },
        ]
      : [],
  );
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState(value?.slotId ?? '');
  const [waitlist, setWaitlist] = useState(value?.waitlist ?? false);
  const [specialInstructions, setSpecialInstructions] = useState(value?.specialInstructions ?? '');

  const selectedSlot = useMemo(() => slots.find((s) => s.slotId === selectedSlotId) ?? null, [slots, selectedSlotId]);

  async function loadSlots(dateUtcIso: string) {
    if (!serviceability) return;
    if (!dateUtcIso) return;

    setSlotsLoading(true);
    setError(null);
    setStatus('in_progress');

    try {
      const result = await searchSlots({ market: serviceability.market, installDateUtcIso: dateUtcIso });
      setSlots(result);
      if (!result.length) {
        setSelectedSlotId('');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to search slots.';
      setError(msg);
      setStatus('error');
    } finally {
      setSlotsLoading(false);
    }
  }

  useEffect(() => {
    setError(null);
    if (!serviceability) {
      setStatus('idle');
      return;
    }
    if (!installDate || !selectedSlot) {
      setStatus('idle');
      return;
    }

    const next: FulfillmentDraft = {
      installDateUtcIso: installDate,
      slotId: selectedSlot.slotId,
      slotStartUtcIso: selectedSlot.startUtcIso,
      slotEndUtcIso: selectedSlot.endUtcIso,
      waitlist,
      specialInstructions,
    };
    onComplete(next);
    setStatus('complete');
  }, [installDate, onComplete, selectedSlot, setError, setStatus, serviceability, waitlist, specialInstructions]);

  const canSearch = Boolean(serviceability && installDate && !slotsLoading);

  return (
    <div>
      <div className="oc-formGrid oc-formGrid1">
        <div className="oc-field">
          <div className="oc-label">Preferred install date (stored UTC, shown local)</div>
          <input
            className="oc-input"
            type="date"
            value={installDate}
            aria-label="Preferred install date"
            onChange={(e) => {
              setInstallDate(e.target.value);
              setSelectedSlotId('');
              setSlots([]);
            }}
          />
        </div>
      </div>

      {!serviceability ? (
        <div className="oc-error" style={{ marginTop: 12 }}>
          Run serviceability first to enable slot search.
        </div>
      ) : null}

      <div className="oc-dividerRow" />

      <div className="oc-row" style={{ justifyContent: 'space-between' }}>
        <div className="oc-muted" style={{ fontSize: 12, fontWeight: 800 }}>
          {serviceability ? `Market: ${serviceability.market}` : '—'}
        </div>
        <button
          type="button"
          className="oc-btn"
          onClick={() => loadSlots(installDate)}
          disabled={!canSearch}
          aria-disabled={!canSearch}
        >
          {slotsLoading ? 'Searching...' : 'Search slots'}
        </button>
      </div>

      {slotsLoading ? (
        <div className="oc-muted" style={{ marginTop: 12, fontSize: 13, fontWeight: 700 }}>
          Loading available time slots...
        </div>
      ) : null}

      <div style={{ height: 12 }} />

      <div className="oc-slotGrid">
        {slots.map((s) => {
          const active = s.slotId === selectedSlotId;
          return (
            <button
              key={s.slotId}
              type="button"
              className={`oc-slotBtn ${active ? 'oc-slotBtnActive' : ''}`}
              onClick={() => setSelectedSlotId(s.slotId)}
              disabled={slotsLoading}
            >
              <div className="oc-slotTime">
                {formatSlotTime(s.startUtcIso)} - {formatSlotTime(s.endUtcIso)}
              </div>
              <div className="oc-slotMeta">Timezone: {DISPLAY_TZ}</div>
            </button>
          );
        })}
      </div>

      {!selectedSlot && !slotsLoading && installDate ? (
        <div className="oc-error" style={{ marginTop: 12 }}>
          Pick an available slot to enable Next &gt;&gt;.
        </div>
      ) : null}

      <div className="oc-dividerRow" />

      <div className="oc-switchRow" style={{ marginBottom: 12 }}>
        <input
          className="oc-checkbox"
          type="checkbox"
          checked={waitlist}
          onChange={(e) => setWaitlist(e.target.checked)}
          aria-label="Join waitlist if no slot"
        />
        <div>
          <div style={{ fontWeight: 800, fontSize: 13 }}>Waitlist (optional)</div>
          <div className="oc-muted" style={{ fontSize: 12 }}>
            Enable if the preferred slot isn’t available (mock).
          </div>
        </div>
      </div>

      <div className="oc-field">
        <div className="oc-label">Special instructions (optional)</div>
        <textarea
          className="oc-textarea"
          value={specialInstructions}
          onChange={(e) => setSpecialInstructions(e.target.value)}
          placeholder="Gate code, access instructions, etc."
        />
      </div>
    </div>
  );
}

