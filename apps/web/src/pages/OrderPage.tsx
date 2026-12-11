import { Link, useParams } from 'react-router-dom';
import { useOrder, usePay } from '../api/hooks';
import { ErrorMessage, Loading, StatusBadge } from '../components/ui';
import { formatDate, formatEuro } from '../format';

export function OrderPage() {
  const id = Number(useParams().id);
  const { data: order, isPending, error } = useOrder(id);
  const pay = usePay(id);

  if (isPending) return <Loading />;
  if (!order) return <ErrorMessage error={error} />;

  return (
    <section>
      <p>
        <Link to="/orders">← All orders</Link>
      </p>
      <div className="title-row">
        <h1>Order #{order.id}</h1>
        <StatusBadge status={order.status} />
      </div>
      <p className="muted">Placed {formatDate(order.createdAt)}</p>

      <div className="cart">
        <ul className="card lines">
          {order.items.map((item) => (
            <li key={item.productId} className="line">
              <p className="line-name">{item.productName}</p>
              <span className="muted">
                {item.quantity} × {formatEuro(item.unitPrice)}
              </span>
              <p className="line-total">{formatEuro(item.unitPrice * item.quantity)}</p>
            </li>
          ))}
        </ul>

        <aside className="card summary" aria-label="Payment">
          <dl>
            <dt>Subtotal</dt>
            <dd>{formatEuro(order.subtotal)}</dd>
            <dt>Shipping</dt>
            <dd>{formatEuro(order.shipping)}</dd>
            <dt className="total">Total</dt>
            <dd className="total">{formatEuro(order.total)}</dd>
          </dl>
          {order.status === 'PENDING_PAYMENT' ? (
            <>
              <button className="primary block" disabled={pay.isPending} onClick={() => pay.mutate(true)}>
                {pay.isPending ? 'Paying…' : `Pay ${formatEuro(order.total)}`}
              </button>
              <button className="link block" disabled={pay.isPending} onClick={() => pay.mutate(false)}>
                Simulate a failed payment
              </button>
              <p className="muted small">Demo payment provider: no real money is charged.</p>
            </>
          ) : (
            <p className="muted">{order.status === 'CONFIRMED' ? 'Paid. Thank you for your order!' : 'This order was cancelled and its stock released.'}</p>
          )}
        </aside>
      </div>
      <ErrorMessage error={pay.error} />
    </section>
  );
}
