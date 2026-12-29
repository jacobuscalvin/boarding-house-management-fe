import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../app/auth';
import { errorMessage } from '../../shared/api/client';

function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/admin/floor-plans';
}

export function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const next = safeNext(searchParams.get('next'));

  useEffect(() => {
    if (status === 'authenticated') navigate(next, { replace: true });
  }, [navigate, next, status]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(next, { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <div className="login-card">
        <Link to="/floor-plans" className="brand brand--login">
          <span className="brand__mark" aria-hidden="true">B</span>
          <span>BHM Floor Plans</span>
        </Link>
        <div className="eyebrow">Staff access</div>
        <h1>Sign in to manage floor plans</h1>
        <p className="login-card__intro">
          Use the administrator account provided by your property operator. Guest floor plans are available without signing in.
        </p>
        <form onSubmit={submit} className="login-form">
          <div className="fp-field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <div className="fp-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          {error && <div className="fp-alert fp-alert--error" role="alert">{error}</div>}
          <button type="submit" className="fp-button fp-button--primary fp-button--wide" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="login-card__foot">
          Looking for room availability? <Link to="/floor-plans">Browse public floor plans</Link>
        </p>
      </div>
    </main>
  );
}
