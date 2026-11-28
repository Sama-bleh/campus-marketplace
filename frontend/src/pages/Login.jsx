import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ErrorAlert } from '../components/ui';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Already logged in? No need to see this page
  if (user) return <Navigate to="/profile" replace />;

  const onSubmit = async (event) => {
    event.preventDefault(); // stop the browser from reloading the page
    setError(null);
    setBusy(true);
    try {
      await login(form.email.trim(), form.password);           // calls YOUR POST /api/auth/login
      navigate(location.state?.from || '/profile', { replace: true }); // go back where they came from
    } catch (err) {
      setError(err); // shows "Wrong e-mail or password." from your backend
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card narrow">
      <h1>Log in</h1>
      <form onSubmit={onSubmit}>
        <label>University e-mail
          <input type="email" required value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label>Password
          <input type="password" required value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </label>
        <ErrorAlert error={error} />
        <button type="submit" disabled={busy}>{busy ? 'Logging in...' : 'Log in'}</button>
      </form>
      <p>No account yet? <Link to="/register">Register with your university e-mail</Link></p>
    </div>
  );
}