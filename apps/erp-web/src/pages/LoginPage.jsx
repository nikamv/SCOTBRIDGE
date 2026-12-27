import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const { login } = useErpAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [asNonGst, setAsNonGst] = useState(false);
  const [nonGstPassword, setNonGstPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ws, setWs] = useState({ loading: true, ok: true, businessName: '', message: '' });

  const host = window.location.hostname;
  const hasSubdomain = host.endsWith('.localhost') || (!host.includes('localhost') && host !== '127.0.0.1');

  useEffect(() => {
    if (!hasSubdomain) {
      setWs({ loading: false, ok: true, businessName: '', message: '' });
      return;
    }
    erpApi('/auth/workspace')
      .then((d) => setWs({ loading: false, ok: true, businessName: d.businessName || '', message: '' }))
      .catch((e) => setWs({ loading: false, ok: false, businessName: '', message: e.message }));
  }, [hasSubdomain]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password, asNonGst, nonGstPassword);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (ws.loading) {
    return <div className="sb-app flex min-h-screen items-center justify-center text-sm text-slate-500">Checking workspace...</div>;
  }

  if (!ws.ok) {
    return (
      <div className="sb-app flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-red-600">Workspace Unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">{ws.message}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="sb-app flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border bg-white p-8 shadow-sm">
        <div className="mb-6">
          <h1
            className="text-2xl font-bold select-none"
            onClick={(e) => { if (e.detail >= 3) setShowHidden((v) => !v); }}
            onKeyDown={() => {}}
          >
            SCOTBRIDGE ERP
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {ws.businessName ? `${ws.businessName} • ${host}` : hasSubdomain ? `Workspace: ${host}` : 'Sign in with your email and password.'}
          </p>
        </div>
        {error && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium">Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          {showHidden && (
            <div className="space-y-2 rounded-lg border border-dashed p-3">
              <label className="flex items-center gap-2 text-xs text-slate-500">
                <input type="checkbox" checked={asNonGst} onChange={(e) => setAsNonGst(e.target.checked)} />
                Non-GST Mode (No GST / Cash Memo only)
              </label>
              {asNonGst && (
                <input
                  type="password"
                  placeholder="Non-GST Passcode"
                  value={nonGstPassword}
                  onChange={(e) => setNonGstPassword(e.target.value)}
                  className="w-full rounded border px-3 py-1.5 text-xs"
                />
              )}
            </div>
          )}
          <button type="submit" disabled={submitting} className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
