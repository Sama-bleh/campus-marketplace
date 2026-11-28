import { createContext, useContext, useEffect, useState } from 'react';
import { authApi, tokenStore } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);       // the logged-in user, or null
  const [loading, setLoading] = useState(true); // true while we check a saved token

  // When the page opens: if a token was saved, ask the backend who it belongs to
  useEffect(() => {
    if (!tokenStore.get()) { setLoading(false); return; }
    authApi.me()
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  // client.js fires 'auth:expired' on any 401 -> log out
  useEffect(() => {
    const onExpired = () => { tokenStore.clear(); setUser(null); };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = async (email, password) => {
    const { token, user: loggedIn } = await authApi.login({ email, password });
    tokenStore.set(token);
    setUser(loggedIn);
  };

  const logout = () => { tokenStore.clear(); setUser(null); };
  const refresh = async () => setUser(await authApi.me());

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);