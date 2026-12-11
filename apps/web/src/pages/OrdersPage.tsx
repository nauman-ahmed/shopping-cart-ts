import { Link } from 'react-router-dom';
import { useOrders } from '../api/hooks';
import { ErrorMessage, Loading, StatusBadge } from '../components/ui';
import { formatDate, formatEuro } from '../format';

export function OrdersPage() {
  const { data: orders, isPending, error } = useOrders();

  return (
    <section>
      <h1>Your orders</h1>
      {isPending && <Loading />}
      <ErrorMessage error={error} />
      {orders?.length === 0 && <p className="muted">No orders yet.</p>}
      {orders && orders.length > 0 && (
        <ul className="card lines">
          {orders.map((order) => (
            <li key={order.id} className="line">
              <Link to={`/orders/${order.id}`} className="line-name">
                Order #{order.id}
              </Link>
              <span className="muted">{formatDate(order.createdAt)}</span>
              <StatusBadge status={order.status} />
              <span className="line-total">{formatEuro(order.total)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
