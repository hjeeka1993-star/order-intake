import type { ProductOrder } from '../types/order';

export function OrdersTable({ orders }: { orders: ProductOrder[] }) {
  if (!orders.length) {
    return <div className="oc-muted" style={{ padding: 12 }}>No product orders yet.</div>;
  }

  return (
    <div className="oc-tableWrap" aria-label="Product orders">
      <table>
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Description</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.orderId}>
              <td>{o.orderId}</td>
              <td>{o.description}</td>
              <td>{o.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

