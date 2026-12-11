import { Link, NavLink, Outlet } from 'react-router-dom';
import { useCart } from '../api/hooks';
import { useSession } from '../api/session';

export function Layout() {
  const { user, checking, logout } = useSession();
  const { data: cart } = useCart();
  const count = cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <div className="app">
      <header className="header">
        <NavLink to="/" className="brand">
          Shop
        </NavLink>
        <nav className="nav">
          <NavLink to="/" end>
            Products
          </NavLink>
          <NavLink to="/cart">
            Cart{count > 0 && <span className="count" aria-label={`${count} items`}>{count}</span>}
          </NavLink>
          <NavLink to="/orders">Orders</NavLink>
        </nav>
        {user ? (
          <div className="user">
            <span className="muted">Hi, {user.name}</span>
            <button type="button" onClick={logout}>
              Log out
            </button>
          </div>
        ) : checking ? null : (
          <Link to="/login" className="button">
            Log in
          </Link>
        )}
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
