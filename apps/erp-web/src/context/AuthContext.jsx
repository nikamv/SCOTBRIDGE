import { createContext, useContext, useEffect, useState } from 'react';
import { erpApi, erpTokens } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, tenant: null, firms: [] });
  const [firmId, setFirmId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [nonGstMode, setNonGstMode] = useState(() => sessionStorage.getItem('sb_nongst') === '1');
  const [loading, setLoading] = useState(true);

  const loadMe = async () => {
    const data = await erpApi('/auth/me');
    setState(data);
    if (data.firms?.length) {
      setFirmId((prev) => (prev === 'ALL' || data.firms.some((f) => f.id === prev) ? prev : data.firms[0].id));
    } else {
      setFirmId('');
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

  const login = async (email, password, asNonGst = false, nonGstPassword = undefined) => {
    const res = await erpApi('/auth/login', {
      method: 'POST',
      body: { email, password, ...(asNonGst ? { nonGstPassword: nonGstPassword || '' } : {}) },
    });
    erpTokens.set(res.accessToken, res.refreshToken, res.domain);
    setNonGstMode(asNonGst);
    if (asNonGst) sessionStorage.setItem('sb_nongst', '1');
    else sessionStorage.removeItem('sb_nongst');
    const me = await loadMe();
    if (asNonGst) {
      const ngFirm = me.firms?.find((f) => f.settings?.isNonGst);
      if (ngFirm) setFirmId(ngFirm.id);
    }
    return me;
  };

  const logout = async () => {
    await erpApi('/auth/logout', { method: 'POST' }).catch(() => {});
    erpTokens.clear();
    sessionStorage.removeItem('sb_nongst');
    setNonGstMode(false);
    setState({ user: null, tenant: null, firms: [] });
    setFirmId('');
    setBranchId('');
  };

  const isAllFirms = firmId === 'ALL';
  const activeFirm = isAllFirms ? (state.firms[0] || null) : (state.firms.find((f) => f.id === firmId) || state.firms[0] || null);
  const activeBranch = activeFirm?.branches?.find((b) => b.id === branchId) || activeFirm?.branches?.[0] || null;
  const isNonGst = nonGstMode || (!isAllFirms && Boolean(activeFirm?.settings?.isNonGst));
  const firmScopeId = isAllFirms ? '' : (activeFirm?.id || '');

  const toggleNonGstMode = () => {
    setNonGstMode((prev) => {
      const next = !prev;
      if (next) {
        sessionStorage.setItem('sb_nongst', '1');
        const ngFirm = state.firms?.find((f) => f.settings?.isNonGst);
        if (ngFirm) setFirmId(ngFirm.id);
      } else {
        sessionStorage.removeItem('sb_nongst');
      }
      return next;
    });
  };

  const hasPerm = (mod, act) => {
    if (!state.user) return false;
    return state.user.isOwner || state.user.permissions?.includes(`${mod}:${act}`);
  };

  const hasFeature = (code) => Boolean(state.tenant?.features?.includes(code));

  return (
    <AuthContext.Provider
      value={{
        ...state,
        activeFirm,
        activeBranch,
        firmId: activeFirm?.id || '',
        selectedFirmId: isAllFirms ? 'ALL' : (activeFirm?.id || ''),
        firmScopeId,
        isAllFirms,
        branchId: isAllFirms ? '' : (activeBranch?.id || ''),
        setFirmId: (id) => { setFirmId(id); setBranchId(''); },
        setBranchId,
        loading,
        isNonGst,
        nonGstMode,
        toggleNonGstMode,
        login,
        logout,
        reload: loadMe,
        hasPerm,
        hasFeature,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useErpAuth = () => useContext(AuthContext);
