import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { PageHeader } from '../components/UI.jsx';

export default function WebsiteCmsPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState(null);

  const web = useQuery({ queryKey: ['sa-website'], queryFn: () => api('/website') });

  useEffect(() => {
    if (web.data && !form) setForm(web.data);
  }, [web.data, form]);

  const saveMut = useMutation({
    mutationFn: (body) => api('/website', { method: 'PUT', body }),
    onSuccess: (updated) => {
      qc.setQueryData(['sa-website'], updated);
      setForm(updated);
      push('Website & Footer settings saved');
    },
    onError: (e) => push(e.message, 'error'),
  });

  if (!form) return <div className="text-sm text-slate-500">Loading website settings...</div>;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        saveMut.mutate(form);
      }}
      className="space-y-6"
    >
      <PageHeader
        title="Website & Dynamic Footer CMS"
        subtitle="Manage your public business website (Home, About Us, Contact Us, Support Ticket) and dynamic footer"
        action={
          <button type="submit" disabled={saveMut.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
            {saveMut.isPending ? 'Saving...' : 'Save Website Settings'}
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
        <div className="rounded-xl border bg-white p-5 space-y-3">
          <h3 className="font-semibold border-b pb-2">Home Page &amp; Hero</h3>
          <div><label className="text-xs text-slate-500">Brand Name</label><input value={form.brandName || ''} onChange={(e) => setForm({ ...form, brandName: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">Tagline</label><input value={form.tagline || ''} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">Hero Title</label><input value={form.heroTitle || ''} onChange={(e) => setForm({ ...form, heroTitle: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">Hero Subtitle</label><textarea rows={3} value={form.heroSubtitle || ''} onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">Primary CTA Button Text</label><input value={form.heroCtaText || ''} onChange={(e) => setForm({ ...form, heroCtaText: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
        </div>

        <div className="rounded-xl border bg-white p-5 space-y-3">
          <h3 className="font-semibold border-b pb-2">About Us &amp; Contact Details</h3>
          <div><label className="text-xs text-slate-500">About Us Title</label><input value={form.aboutTitle || ''} onChange={(e) => setForm({ ...form, aboutTitle: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div><label className="text-xs text-slate-500">About Us Description</label><textarea rows={3} value={form.aboutBody || ''} onChange={(e) => setForm({ ...form, aboutBody: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-slate-500">Contact Email</label><input value={form.contactEmail || ''} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
            <div><label className="text-xs text-slate-500">Contact Phone</label><input value={form.contactPhone || ''} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          </div>
          <div><label className="text-xs text-slate-500">Office Address</label><input value={form.contactAddress || ''} onChange={(e) => setForm({ ...form, contactAddress: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
        </div>

        <div className="rounded-xl border bg-white p-5 space-y-3 lg:col-span-2">
          <h3 className="font-semibold border-b pb-2">Dynamic Footer</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div><label className="text-xs text-slate-500">Footer Tagline</label><input value={form.footerTagline || ''} onChange={(e) => setForm({ ...form, footerTagline: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
            <div><label className="text-xs text-slate-500">Copyright Text</label><input value={form.footerCopyright || ''} onChange={(e) => setForm({ ...form, footerCopyright: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" /></div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-500">Footer Navigation Links</label>
              <button
                type="button"
                onClick={() => setForm({ ...form, footerLinks: [...(form.footerLinks || []), { label: '', path: '/' }] })}
                className="rounded border px-2.5 py-1 text-xs"
              >
                + Add Link
              </button>
            </div>
            {(form.footerLinks || []).map((lnk, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={lnk.label}
                  placeholder="Label"
                  onChange={(e) => {
                    const next = [...form.footerLinks];
                    next[i] = { ...next[i], label: e.target.value };
                    setForm({ ...form, footerLinks: next });
                  }}
                  className="flex-1 rounded border px-3 py-1.5 text-xs"
                />
                <input
                  value={lnk.path}
                  placeholder="/contact"
                  onChange={(e) => {
                    const next = [...form.footerLinks];
                    next[i] = { ...next[i], path: e.target.value };
                    setForm({ ...form, footerLinks: next });
                  }}
                  className="flex-1 rounded border px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, footerLinks: form.footerLinks.filter((_, idx) => idx !== i) })}
                  className="rounded border px-2.5 py-1 text-xs text-red-500"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </form>
  );
}
