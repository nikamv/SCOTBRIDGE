import { createContext, useContext, useEffect, useState } from 'react';
import { erpApi, erpTokens } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, tenant: null, firms: [] });
  const [firmId, setFirmId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [loading, setLoading] = useState(true);

  const loadMe = async () => {
    const data = await erpApi('/auth/me');
    setState(data);
    if (data.firms?.length) {
      setFirmId((prev) => (data.firms.some((f) => f.id === prev) ? prev : data.firms[0].id));
    }
    return data;
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const imp = params.get('impersonate');
    if (imp) {
      erpTokens.set(imp, null, null);
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (!erpTokens.getAccess()) {
      setLoading(false);
      return;
    }
    loadMe()
      .catch(() => erpTokens.clear())
      .finally(() => setLoading(false));
  }, []);

  const login = async (domain, email, password) => {
    const res = await erpApi('/auth/login', { method: 'POST', body: { domain, email, password } });
    erpTokens.set(res.accessToken, res.refreshToken, domain);
    return loadMe();
  };

  const logout = async () => {
    await erpApi('/auth/logout', { method: 'POST' }).catch(() => {});
    erpTokens.clear();
    setState({ user: null, tenant: null, firms: [] });
    setFirmId('');
    setBranchId('');
  };

  const activeFirm = state.firms.find((f) => f.id === firmId) || state.firms[0] || null;
  const activeBranch = activeFirm?.branches?.find((b) => b.id === branchId) || activeFirm?.branches?.[0] || null;

  const hasPerm = (mod, act) => {
    if (!state.user) return false;
    return state.user.isOwner || state.user.permissions?.includes(`${mod}:${act}`);
  };

  return (
    <AuthContext.Provider
      value={{
        ...state,
        activeFirm,
        activeBranch,
        firmId: activeFirm?.id || '',
        branchId: activeBranch?.id || '',
        setFirmId: (id) => { setFirmId(id); setBranchId(''); },
        setBranchId,
        loading,
        login,
        logout,
        reload: loadMe,
        hasPerm,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useErpAuth = () => useContext(AuthContext);
