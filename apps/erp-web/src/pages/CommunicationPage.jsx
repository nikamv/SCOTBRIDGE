import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { PageHeader, StatusBadge } from '../components/UI.jsx';

export default function CommunicationPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [channel, setChannel] = useState('WHATSAPP');
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState('');

  const settings = useQuery({ queryKey: ['erp-comm-set'], queryFn: () => erpApi('/communication/settings') });
  const logs = useQuery({ queryKey: ['erp-comm-logs'], queryFn: () => erpApi('/communication/logs') });

  const toggleChannel = useMutation({
    mutationFn: ({ ch, enabled }) => erpApi(`/communication/settings/${ch}`, { method: 'PUT', body: { provider: 'mock', enabled, config: {} } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['erp-comm-set'] }); push('Channel updated'); },
    onError: (e) => push(e.message, 'error'),
  });

  const sendMut = useMutation({
    mutationFn: () => erpApi('/communication/send', { method: 'POST', body: { channel, recipient, message } }),
    onSuccess: () => { setRecipient(''); setMessage(''); qc.invalidateQueries({ queryKey: ['erp-comm-logs'] }); push('Message dispatched'); },
    onError: (e) => push(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Communication Settings & Logs" subtitle="Configure SMS, SMTP Email and WhatsApp adapters and view delivery logs" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
        {['SMS', 'SMTP', 'WHATSAPP'].map((ch) => {
          const cur = settings.data?.find((s) => s.channel === ch);
          const enabled = cur ? cur.enabled : true;
          return (
            <div key={ch} className="rounded-xl border bg-white p-4 flex items-center justify-between">
              <div>
                <div className="font-semibold">{ch}</div>
                <div className="text-xs text-slate-500">Provider: {cur?.provider || 'mock'}</div>
              </div>
              <button onClick={() => toggleChannel.mutate({ ch, enabled: !enabled })} className="rounded border px-3 py-1 text-xs">
                {enabled ? 'Disable' : 'Enable'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
        <form onSubmit={(e) => { e.preventDefault(); sendMut.mutate(); }} className="rounded-xl border bg-white p-5 space-y-3">
          <h3 className="font-semibold">Send Test / Customer Message</h3>
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className="w-full rounded border px-3 py-2">
            <option value="WHATSAPP">WhatsApp</option><option value="SMS">SMS</option><option value="SMTP">SMTP Email</option>
          </select>
          <input required placeholder="Recipient phone or email" value={recipient} onChange={(e) => setRecipient(e.target.value)} className="w-full rounded border px-3 py-2" />
          <textarea required rows={3} placeholder="Message..." value={message} onChange={(e) => setMessage(e.target.value)} className="w-full rounded border px-3 py-2" />
          <button type="submit" className="rounded bg-blue-600 px-4 py-2 font-semibold text-white">Send</button>
        </form>

        <div className="rounded-xl border bg-white p-5">
          <h3 className="mb-3 font-semibold">Communication Logs</h3>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {logs.data?.map((l) => (
              <div key={l.id} className="flex items-center justify-between border-b py-2 text-xs">
                <div><span className="font-semibold">{l.channel}</span> → {l.recipient}</div>
                <StatusBadge status={l.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
