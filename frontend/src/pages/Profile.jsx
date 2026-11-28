import { useEffect, useState } from 'react';
import { authApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Alert, ErrorAlert, StatusBadge } from '../components/ui';

export default function Profile() {
  const { refresh } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', faculty: '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [msg, setMsg] = useState({});

  // Load my profile when the page opens (GET /api/users/me)
  useEffect(() => {
    authApi.me()
      .then((p) => {
        setProfile(p);
        setForm({ name: p.name, phone: p.phone || '', faculty: p.faculty || '' });
      })
      .catch((error) => setMsg({ loadError: error }));
  }, []);

  // PATCH /api/users/me: only send fields that have a value
  const saveProfile = async (e) => {
    e.preventDefault();
    setMsg({});
    const changes = { name: form.name.trim() };
    if (form.phone.trim()) changes.phone = form.phone.trim();
    if (form.faculty.trim()) changes.faculty = form.faculty.trim();
    try {
      const updated = await authApi.updateMe(changes);
      setProfile({ ...profile, ...updated });
      await refresh(); // the navbar name updates too
      setMsg({ profileOk: 'Profile saved.' });
    } catch (error) {
      setMsg({ profileError: error });
    }
  };

  // PATCH /api/users/me/password
  const savePassword = async (e) => {
    e.preventDefault();
    setMsg({});
    try {
      await authApi.changePassword(pw);
      setPw({ currentPassword: '', newPassword: '' });
      setMsg({ pwOk: 'Password changed.' });
    } catch (error) {
      setMsg({ pwError: error });
    }
  };

  if (msg.loadError) return <ErrorAlert error={msg.loadError} />;
  if (!profile) return <p className="muted">Loading...</p>;

  return (
    <div className="grid-2">
      <div className="card">
        <h1>My profile</h1>
        <p>{profile.email} · <StatusBadge status={profile.status} /> · {profile.role}</p>
        <p className="muted small">Member since {new Date(profile.created_at).toLocaleDateString()}</p>
        <form onSubmit={saveProfile}>
          <label>Name<input required minLength={2} maxLength={80} value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Phone<input value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label>Faculty<input maxLength={80} value={form.faculty}
            onChange={(e) => setForm({ ...form, faculty: e.target.value })} /></label>
          <Alert type="success">{msg.profileOk}</Alert>
          <ErrorAlert error={msg.profileError} />
          <button type="submit">Save profile</button>
        </form>
      </div>

      <div className="card">
        <h2>Change password</h2>
        <form onSubmit={savePassword}>
          <label>Current password<input type="password" required value={pw.currentPassword}
            onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></label>
          <label>New password<input type="password" required minLength={8} value={pw.newPassword}
            onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></label>
          <Alert type="success">{msg.pwOk}</Alert>
          <ErrorAlert error={msg.pwError} />
          <button type="submit">Change password</button>
        </form>
      </div>
    </div>
  );
}