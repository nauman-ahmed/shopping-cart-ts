import { Link, useNavigate } from 'react-router-dom';
import { useCart, useChangeQuantity, useCheckout, useClearCart, useRemoveItem } from '../api/hooks';
import { ErrorMessage, Loading, QuantityStepper } from '../components/ui';
import { formatEuro } from '../format';

export function CartPage() {
  const { data: cart, isPending, error } = useCart();
  const change = useChangeQuantity();
  const remove = useRemoveItem();
  const clear = useClearCart();
  const checkout = useCheckout();
  const navigate = useNavigate();

  if (isPending) return <Loading />;
  if (!cart) return <ErrorMessage error={error} />;

  const busy = change.isPending || remove.isPending || clear.isPending || checkout.isPending;

  return (
    <section>
      <h1>Your cart</h1>
      {cart.items.length === 0 ? (
        <div className="card empty">
          <p>Your cart is empty.</p>
          <Link to="/" className="button primary">
            Browse products
          </Link>
        </div>
      ) : (
        <div className="cart">
          <ul className="card lines">
            {cart.items.map((item) => (
              <li key={item.id} className="line">
                <div>
                  <p className="line-name">{item.productName}</p>
                  <p className="muted">{formatEuro(item.unitPrice)} each</p>
                </div>
                <QuantityStepper
                  label={`Quantity of ${item.productName}`}
                  value={item.quantity}
                  disabled={busy}
                  onChange={(quantity) => change.mutate({ itemId: item.id, quantity })}
                />
                <p className="line-total">{formatEuro(item.subtotal)}</p>
                <button className="link" disabled={busy} onClick={() => remove.mutate(item.id)} aria-label={`Remove ${item.productName}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>

          <aside className="card summary" aria-label="Order summary">
            <dl>
              <dt>Subtotal</dt>
              <dd>{formatEuro(cart.subtotal)}</dd>
              <dt>Shipping</dt>
              <dd>{formatEuro(cart.shipping)}</dd>
              <dt className="total">Total</dt>
              <dd className="total">{formatEuro(cart.total)}</dd>
            </dl>
            <button
              className="primary block"
              disabled={busy}
              onClick={() => checkout.mutate(undefined, { onSuccess: (order) => navigate(`/orders/${order.orderId}`) })}
            >
              {checkout.isPending ? 'Placing order…' : 'Checkout'}
            </button>
            <button className="link block" disabled={busy} onClick={() => clear.mutate()}>
              Empty cart
            </button>
          </aside>
        </div>
      )}
      <ErrorMessage error={change.error ?? remove.error ?? clear.error ?? checkout.error} />
    </section>
  );
}
