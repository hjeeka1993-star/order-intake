import type { WorkOrder } from '../types/order';

export function WorkOrdersTable({ orders }: { orders: WorkOrder[] }) {
  if (!orders.length) {
    return <div className="oc-muted" style={{ padding: 12 }}>No work orders yet.</div>;
  }

  return (
    <div className="oc-tableWrap" aria-label="Work orders">
      <table>
        <thead>
          <tr>
            <th>Work Order ID</th>
            <th>Job Type</th>
            <th>Region</th>
            <th>Tech ID</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.workOrderId}>
              <td>{o.workOrderId}</td>
              <td>{o.jobType}</td>
              <td>{o.region}</td>
              <td>{o.techId}</td>
              <td>{o.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

