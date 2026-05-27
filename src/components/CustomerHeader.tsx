import type { OrderDraft } from '../types/order';

function formatContact(draft: OrderDraft): string {
  if (!draft.contact) return '—';
  const parts: string[] = [];
  if (draft.contact.phone.trim()) parts.push(`Phone: ${draft.contact.phone.trim()}`);
  if (draft.contact.email.trim()) parts.push(`Email: ${draft.contact.email.trim()}`);
  return parts.length ? parts.join(' • ') : '—';
}

function formatAddress(draft: OrderDraft): string {
  if (!draft.serviceability) return '—';
  return `${draft.serviceability.address} • ${draft.serviceability.market}`;
}

export function CustomerHeader({ draft }: { draft: OrderDraft }) {
  const contactText = formatContact(draft);
  const addrText = formatAddress(draft);

  const agentTech = draft.serviceability
    ? `Agent ${draft.serviceability.agentId} • Tech ${draft.serviceability.techId}`
    : '—';

  return (
    <div className="oc-customerHeader">
      <div className="oc-card">
        <div className="oc-cardTitle">Customer</div>
        <div className="oc-cardValue">Residential Fiber (Mock)</div>
      </div>
      <div className="oc-card">
        <div className="oc-cardTitle">Address & Market</div>
        <div className="oc-cardValue">{addrText}</div>
      </div>

      <div className="oc-card">
        <div className="oc-cardTitle">Contact options</div>
        <div className="oc-cardValue">{contactText}</div>
      </div>

      <div className="oc-card">
        <div className="oc-cardTitle">Agent / Tech</div>
        <div className="oc-cardValue">{agentTech}</div>
      </div>
    </div>
  );
}

