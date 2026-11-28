import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../api/client';
import { Alert, ErrorAlert } from '../components/ui';
import Turnstile from '../components/turnstile';

export default function Register() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [turnstileToken, setTurnstileToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/profile" replace />;
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    // quick checks in the browser (the backend checks everything again)
    if (form.password !== form.confirm) return setError({ message: 'The two passwords do not match.' });
    if (!turnstileToken) return setError({ message: 'Please wait for the "I am human" check.' });

    setBusy(true);
    try {
      await authApi.register(
        { name: form.name.trim(), email: form.email.trim(), password: form.password },
        turnstileToken,
      );
      await login(form.email.trim(), form.password); // log in straight away
      navigate('/profile', { replace: true });
    } catch (err) {
      setError(err);
      setTurnstileToken('');
      setResetKey((k) => k + 1); // a Turnstile token works only once -> get a fresh one
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card narrow">
      <h1>Create your account</h1>
      <Alert type="info">Only university e-mail addresses can register.</Alert>
      <form onSubmit={onSubmit}>
        <label>Full name<input required minLength={2} maxLength={80} value={form.name} onChange={set('name')} /></label>
        <label>University e-mail<input type="email" required value={form.email} onChange={set('email')} /></label>
        <label>Password <span className="muted small">(8+ characters, a letter and a number)</span>
          <input type="password" required minLength={8} value={form.password} onChange={set('password')} />
        </label>
        <label>Confirm password<input type="password" required value={form.confirm} onChange={set('confirm')} /></label>
        <Turnstile onToken={setTurnstileToken} resetKey={resetKey} />
        <ErrorAlert error={error} />
        <button type="submit" disabled={busy}>{busy ? 'Creating account...' : 'Register'}</button>
      </form>
      <p>Already registered? <Link to="/login">Log in</Link></p>
    </div>
  );
}