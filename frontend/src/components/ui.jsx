import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Green / red / blue message box
export function Alert({ type = 'info', children }) {
  if (!children) return null;
  return <div className={`alert alert-${type}`}>{children}</div>;
}

// Shows the backend's error message + each field problem from a 400
export function ErrorAlert({ error }) {
  if (!error) return null;
  const details = error.details ? Object.values(error.details) : [];
  return (
    <Alert type="error">
      {error.message}
      {details.length > 0 && <ul>{details.map((d) => <li key={d}>{d}</li>)}</ul>}
    </Alert>
  );
}

export function StatusBadge({ status }) {
  const colors = { active: 'green', suspended: 'red', open: 'amber', actioned: 'green', dismissed: 'grey',
    available: 'green', reserved: 'amber', hidden: 'red', removed: 'red', sold: 'grey' };
  return <span className={`badge badge-${colors[status] || 'grey'}`}>{status}</span>;
}

// Page guard: not logged in -> go to /login; wrong role -> 403 message
// (Only for a nice experience. The REAL protection is requireAuth/requireRole on your backend.)
export function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="muted">Loading...</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role && user.role !== role) {
    return <div className="card"><h2>403 - Not allowed</h2><Link to="/profile">Back</Link></div>;
  }
  return children;
}