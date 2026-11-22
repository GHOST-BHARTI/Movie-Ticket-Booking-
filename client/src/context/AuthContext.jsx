import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from '../api.js';
import { useToast } from './ToastContext.jsx';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const toast = useToast();

  const saveSession = (token, nextUser) => {
    try {
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(nextUser));
    } catch {
      /* storage blocked: session lasts until refresh */
    }
    setUser(nextUser);
  };

  const logout = useCallback(() => {
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch {
      /* ignore */
    }
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
      toast.show('Your session expired. Log in again to continue.', 'error');
    });
  }, [logout, toast]);

  const value = useMemo(
    () => ({
      user,
      async login(email, password) {
        const { token, user: u } = await api('/auth/login', { method: 'POST', body: { email, password } });
        saveSession(token, u);
        return u;
      },
      async register(name, email, password) {
        const { token, user: u } = await api('/auth/register', { method: 'POST', body: { name, email, password } });
        saveSession(token, u);
        return u;
      },
      logout,
    }),
    [user, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
