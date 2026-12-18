import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as auth from '../services/authService.js';
import { setUnauthorizedHandler, tokenStore } from '../services/api.js';
import { voteToken } from '../services/votingService.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  useEffect(() => {
    setUnauthorizedHandler(() => { tokenStore.clear(); voteToken.clear(); setUser(null); });
    if (!tokenStore.get()) return;
    auth.me().then(setUser).catch(() => tokenStore.clear()).finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password) => { const u = await auth.login(email, password); setUser(u); return u; }, []);
  const logout = useCallback(async () => { await auth.logout(); voteToken.clear(); setUser(null); }, []);

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
