import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useErpAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const { login } = useErpAuth();
  const navigate = useNavigate();
  const [domain, setDomain] = useState('skiplive');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(domain, email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sb-app flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border bg-white p-8 shadow-sm">
        <div className="mb-6">
          <h1 className="text-2xl font-bold">SCOTBRIDGE Customer ERP</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in with your business subdomain and credentials.</p>
        </div>
        {error && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium">Workspace Subdomain / Domain</label>
            <input required placeholder="e.g. skiplive or skiplive.scotbridge.local" value={domain} onChange={(e) => setDomain(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono" />
          </div>
          <div>
            <label className="block text-sm font-medium">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium">Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <button type="submit" disabled={submitting} className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
