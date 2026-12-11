import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAddToCart, useProducts } from '../api/hooks';
import { useSession } from '../api/session';
import type { Product } from '../api/types';
import { ErrorMessage, Loading, QuantityStepper } from '../components/ui';
import { formatEuro } from '../format';

export function ProductsPage() {
  const { data: products, isPending, error } = useProducts();

  return (
    <section>
      <h1>Products</h1>
      {isPending && <Loading />}
      <ErrorMessage error={error} />
      <ul className="grid">
        {products?.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </ul>
    </section>
  );
}

function ProductCard({ product }: { product: Product }) {
  const [quantity, setQuantity] = useState(1);
  const add = useAddToCart();
  const { user } = useSession();
  const soldOut = product.available === 0;

  return (
    <li className="card product">
      <div className="product-head">
        <h2>{product.name}</h2>
        <p className="price">{formatEuro(product.price)}</p>
      </div>
      <p className={soldOut ? 'stock stock-out' : 'stock'}>{soldOut ? 'Out of stock' : `${product.available} in stock`}</p>
      <div className="row">
        <QuantityStepper
          label={`Quantity of ${product.name}`}
          value={quantity}
          onChange={setQuantity}
          max={product.available}
          disabled={soldOut}
        />
        {user ? (
          <button
            className="primary"
            disabled={soldOut || add.isPending}
            onClick={() => add.mutate({ productId: product.id, quantity }, { onSuccess: () => setQuantity(1) })}
          >
            {add.isPending ? 'Adding…' : 'Add to cart'}
          </button>
        ) : (
          <Link to="/login" className="button primary">
            Log in to buy
          </Link>
        )}
      </div>
      {add.isSuccess && (
        <p className="success" role="status">
          Added. <Link to="/cart">View cart</Link>
        </p>
      )}
      <ErrorMessage error={add.error} />
    </li>
  );
}
