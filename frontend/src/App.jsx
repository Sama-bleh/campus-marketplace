import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ui';
import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/Profile';
import AdminReports from './pages/AdminReport';
import AdminUsers from './pages/AdminUsers';
import MyRequests from './pages/MyRequests';
import RequestThread from './pages/RequestThread';
import Browse from './pages/Browse';
import ListingDetails from './pages/ListingDetails';

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="navbar">
      <NavLink to="/" className="brand">Campus Marketplace</NavLink>
      <nav>
        {!user && (
          <>
            <NavLink to="/login">Log in</NavLink>
            <NavLink to="/register">Register</NavLink>
          </>
        )}
        {user && (
          <>
            {user.role === 'admin' && <NavLink to="/admin/reports">Moderation</NavLink>}
            {user.role === 'admin' && <NavLink to="/admin/users">Users</NavLink>}
            <NavLink to="/listings">Browse</NavLink>
            <NavLink to="/requests">Requests</NavLink>
            <NavLink to="/profile">{user.name.split(' ')[0]}</NavLink>
            <button type="button" className="link-button" onClick={() => { logout(); navigate('/login'); }}>
              Log out
            </button>
          </>
        )}
      </nav>
    </header>
  );
}

export default function App() {
  return (
    <>
      <Navbar />
      <main className="container">
        <Routes>
          <Route path="/" element={<Navigate to="/profile" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/admin/reports" element={<ProtectedRoute role="admin"><AdminReports /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute role="admin"><AdminUsers /></ProtectedRoute>} />
          <Route path="/requests" element={<ProtectedRoute><MyRequests /></ProtectedRoute>} />
          <Route path="/requests/:id" element={<ProtectedRoute><RequestThread /></ProtectedRoute>} />
          <Route path="/listings" element={<ProtectedRoute><Browse /></ProtectedRoute>} />
          <Route path="/listings/:id" element={<ProtectedRoute><ListingDetails /></ProtectedRoute>} />
          <Route path="*" element={<div className="card"><h2>Page not found</h2></div>} />
        </Routes>
      </main>
    </>
  );
}