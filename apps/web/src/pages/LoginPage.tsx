import { FormEvent, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../api/session';
import { ErrorMessage } from '../components/ui';

/** Demo accounts from apps/api/db/schema.sql, so visitors can try the shop without signing up. */
const DEMO_ACCOUNTS = [
  { name: 'Anna', email: 'anna@example.com', password: 'anna-demo-password' },
  { name: 'Ben', email: 'ben@example.com', password: 'ben-demo-password' },
];

export function LoginPage() {
  const { user, login } = useSession();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);

  if (user) return <Navigate to={from} replace />;

  async function submit(credentials: { email: string; password: string }) {
    setPending(true);
    setError(null);
    try {
      await login(credentials.email, credentials.password);
      navigate(from, { replace: true });
    } catch (e) {
      setError(e);
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit({ email, password });
  }

  return (
    <section className="auth">
      <form className="card form" onSubmit={onSubmit}>
        <h1>Log in</h1>
        <label>
          Email
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="primary block" type="submit" disabled={pending}>
          {pending ? 'Logging in…' : 'Log in'}
        </button>
        <ErrorMessage error={error} />
      </form>
      <div className="card demo">
        <p className="muted">Just looking around? Use a demo account:</p>
        <div className="row">
          {DEMO_ACCOUNTS.map((account) => (
            <button key={account.email} type="button" disabled={pending} onClick={() => void submit(account)}>
              Continue as {account.name}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
