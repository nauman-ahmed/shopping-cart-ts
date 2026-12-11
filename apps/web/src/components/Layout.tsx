import { NavLink, Outlet } from 'react-router-dom';
import { useCart } from '../api/hooks';
import { USERS, useSession } from '../api/session';

export function Layout() {
  const { userId, switchUser } = useSession();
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
        <label className="user">
          <span className="muted">Signed in as</span>
          <select value={userId} onChange={(e) => switchUser(Number(e.target.value))}>
            {USERS.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
