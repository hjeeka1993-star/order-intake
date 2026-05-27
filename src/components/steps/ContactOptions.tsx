import { useEffect, useMemo, useState } from 'react';
import type { ContactDraft } from '../../types/order';
import type { StepStatus } from '../../flow/stepMachine';

export function ContactOptionsStep({
  value,
  onComplete,
  setStatus,
  setError,
}: {
  value: ContactDraft | null;
  onComplete: (next: ContactDraft) => void;
  setStatus: (s: StepStatus) => void;
  setError: (msg: string | null) => void;
}) {
  const [phone, setPhone] = useState(value?.phone ?? '');
  const [email, setEmail] = useState(value?.email ?? '');
  const [callbackPreference, setCallbackPreference] = useState<ContactDraft['callbackPreference']>(
    value?.callbackPreference ?? 'none',
  );
  const [marketingOptIn, setMarketingOptIn] = useState(value?.marketingOptIn ?? false);
  const [socialHandles, setSocialHandles] = useState(value?.socialHandles ?? '');

  const hasContact = useMemo(() => phone.trim().length > 0 || email.trim().length > 0, [phone, email]);

  useEffect(() => {
    setError(null);
    if (!hasContact) {
      setStatus('idle');
      return;
    }

    const next: ContactDraft = {
      phone: phone.trim(),
      email: email.trim(),
      callbackPreference,
      marketingOptIn,
      socialHandles: socialHandles.trim(),
    };
    onComplete(next);
    setStatus('complete');
  }, [callbackPreference, email, hasContact, marketingOptIn, onComplete, setError, setStatus, socialHandles, phone]);

  return (
    <div>
      <div className="oc-formGrid">
        <div className="oc-field">
          <div className="oc-label">Phone</div>
          <input
            className="oc-input"
            value={phone}
            placeholder="e.g., 04xx xxx xxx (mock)"
            aria-label="Phone"
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <div className="oc-field">
          <div className="oc-label">Email</div>
          <input
            className="oc-input"
            value={email}
            placeholder="e.g., name@example.com (mock)"
            aria-label="Email"
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
      </div>

      <div className="oc-dividerRow" />

      <div className="oc-formGrid">
        <div className="oc-field">
          <div className="oc-label">Preferred callback</div>
          <select
            className="oc-select"
            value={callbackPreference}
            aria-label="Preferred callback"
            onChange={(e) => setCallbackPreference(e.target.value as ContactDraft['callbackPreference'])}
          >
            <option value="none">None / Not specified</option>
            <option value="phone">Phone</option>
            <option value="email">Email</option>
          </select>
        </div>
        <div className="oc-field">
          <div className="oc-label">Social handles (optional)</div>
          <input
            className="oc-input"
            value={socialHandles}
            placeholder="@username / handle"
            aria-label="Social handles"
            onChange={(e) => setSocialHandles(e.target.value)}
          />
        </div>
      </div>

      <div style={{ height: 12 }} />

      <div className="oc-switchRow">
        <input
          className="oc-checkbox"
          type="checkbox"
          checked={marketingOptIn}
          onChange={(e) => setMarketingOptIn(e.target.checked)}
          aria-label="Marketing opt-in"
        />
        <div>
          <div style={{ fontWeight: 800, fontSize: 13 }}>Marketing opt-in</div>
          <div className="oc-muted" style={{ fontSize: 12 }}>
            Consent to receive updates (mock)
          </div>
        </div>
      </div>

      {!hasContact ? (
        <div className="oc-error" style={{ marginTop: 12 }}>
          Enter a phone or email to enable Next &gt;&gt;.
        </div>
      ) : null}
    </div>
  );
}

