import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api';

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore the session from the saved token
  const loadUser = useCallback(async () => {
    if (!localStorage.getItem('token')) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
    } catch {
      localStorage.removeItem('token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = (token, userData) => {
    localStorage.setItem('token', token);
    if (userData) setUser(userData);
    else loadUser();
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* token may already be invalid */
    }
    localStorage.removeItem('token');
    setUser(null);
  };

  const toggleWishlist = async (showId) => {
    const { data } = await api.post(`/wishlist/${showId}`);
    setUser((prev) => (prev ? { ...prev, wishlist: data.wishlist } : prev));
    return data.wishlisted;
  };

  const isWishlisted = (showId) => Boolean(user?.wishlist?.includes(showId));

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, loadUser, toggleWishlist, isWishlisted }}>
      {children}
    </AuthContext.Provider>
  );
}
