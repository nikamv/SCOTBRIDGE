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
    if (web.data && !form) {
      const phones = Array.isArray(web.data.phones) && web.data.phones.length
        ? web.data.phones
        : [web.data.contactPhone || ''].filter(Boolean);
      const emails = Array.isArray(web.data.emails) && web.data.emails.length
        ? web.data.emails
        : [web.data.contactEmail || ''].filter(Boolean);
      const socialLinks = Array.isArray(web.data.socialLinks) ? web.data.socialLinks : [];
      setForm({ ...web.data, phones, emails, socialLinks });
    }
  }, [web.data, form]);

  const saveMut = useMutation({
    mutationFn: (body) =>
      api('/website', {
        method: 'PUT',
        body: {
          ...body,
          contactPhone: body.phones?.[0] || '',
          contactEmail: body.emails?.[0] || '',
        },
      }),
    onSuccess: (updated) => {
      qc.setQueryData(['sa-website'], updated);
      setForm(updated);
      push('Website & Footer settings saved');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setForm((prev) => ({ ...prev, logoUrl: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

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
        title="Website Branding, Contact & Footer"
        subtitle="Manage your website logo, multiple phone numbers, emails, address, social media links, and footer content"
        action={
          <button type="submit" disabled={saveMut.isPending} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
            {saveMut.isPending ? 'Saving...' : 'Save Settings'}
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-sm">
        {/* Logo & Brand */}
        <div className="rounded-xl border bg-white p-5 space-y-4">
          <h3 className="font-semibold border-b pb-2">Logo &amp; Brand</h3>
          <div>
            <label className="text-xs text-slate-500">Brand Name</label>
            <input value={form.brandName || ''} onChange={(e) => setForm({ ...form, brandName: e.target.value })} className="mt-1 w-full rounded border px-3 py-2" />
          </div>
          <div>
            <label className="text-xs text-slate-500">Logo Image URL or Upload</label>
            <div className="mt-1 flex gap-2">
              <input
                value={form.logoUrl || ''}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="https://... or upload below"
                className="flex-1 rounded border px-3 py-2 text-xs"
              />
              {form.logoUrl && (
                <button type="button" onClick={() => setForm({ ...form, logoUrl: '' })} className="rounded border px-3 py-1 text-xs text-red-500">
                  Remove
                </button>
              )}
            </div>
            <input type="file" accept="image/*" onChange={handleLogoUpload} className="mt-2 block text-xs text-slate-400" />
          </div>
          {form.logoUrl && (
            <div className="rounded-lg border p-3 bg-slate-950/40 inline-block">
              <img src={form.logoUrl} alt="Logo Preview" className="h-12 max-w-[200px] object-contain" />
            </div>
          )}
        </div>

        {/* Contact Details: Multiple Mobiles, Emails & Address */}
        <div className="rounded-xl border bg-white p-5 space-y-4">
          <h3 className="font-semibold border-b pb-2">Contact Details</h3>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-500">Mobile / Phone Numbers</label>
              <button
                type="button"
                onClick={() => setForm({ ...form, phones: [...(form.phones || []), ''] })}
                className="rounded border px-2.5 py-1 text-xs"
              >
                + Add Mobile
              </button>
            </div>
            {(form.phones || []).map((ph, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={ph}
                  placeholder="+91 98765 43210"
                  onChange={(e) => {
                    const next = [...form.phones];
                    next[i] = e.target.value;
                    setForm({ ...form, phones: next });
                  }}
                  className="flex-1 rounded border px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, phones: form.phones.filter((_, idx) => idx !== i) })}
                  className="rounded border px-2.5 py-1 text-xs text-red-500"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-500">Email Addresses</label>
              <button
                type="button"
                onClick={() => setForm({ ...form, emails: [...(form.emails || []), ''] })}
                className="rounded border px-2.5 py-1 text-xs"
              >
                + Add Email
              </button>
            </div>
            {(form.emails || []).map((em, i) => (
              <div key={i} className="flex gap-2">
                <input
                  type="email"
                  value={em}
                  placeholder="support@scotbridge.com"
                  onChange={(e) => {
                    const next = [...form.emails];
                    next[i] = e.target.value;
                    setForm({ ...form, emails: next });
                  }}
                  className="flex-1 rounded border px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, emails: form.emails.filter((_, idx) => idx !== i) })}
                  className="rounded border px-2.5 py-1 text-xs text-red-500"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div>
            <label className="text-xs text-slate-500">Office Address</label>
            <textarea
              rows={2}
              value={form.contactAddress || ''}
              onChange={(e) => setForm({ ...form, contactAddress: e.target.value })}
              className="mt-1 w-full rounded border px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Social Media Links */}
        <div className="rounded-xl border bg-white p-5 space-y-3">
          <div className="flex items-center justify-between border-b pb-2">
            <h3 className="font-semibold">Social Media Links</h3>
            <button
              type="button"
              onClick={() => setForm({ ...form, socialLinks: [...(form.socialLinks || []), { platform: 'Instagram', url: '' }] })}
              className="rounded border px-2.5 py-1 text-xs"
            >
              + Add Social Link
            </button>
          </div>
          {(form.socialLinks || []).map((s, i) => (
            <div key={i} className="flex gap-2">
              <select
                value={s.platform}
                onChange={(e) => {
                  const next = [...form.socialLinks];
                  next[i] = { ...next[i], platform: e.target.value };
                  setForm({ ...form, socialLinks: next });
                }}
                className="w-36 rounded border px-2.5 py-1.5 text-xs"
              >
                <option>Instagram</option>
                <option>Facebook</option>
                <option>LinkedIn</option>
                <option>YouTube</option>
                <option>WhatsApp</option>
                <option>X / Twitter</option>
              </select>
              <input
                value={s.url}
                placeholder="https://..."
                onChange={(e) => {
                  const next = [...form.socialLinks];
                  next[i] = { ...next[i], url: e.target.value };
                  setForm({ ...form, socialLinks: next });
                }}
                className="flex-1 rounded border px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => setForm({ ...form, socialLinks: form.socialLinks.filter((_, idx) => idx !== i) })}
                className="rounded border px-2.5 py-1 text-xs text-red-500"
              >
                ×
              </button>
            </div>
          ))}
          {(form.socialLinks || []).length === 0 && (
            <div className="text-xs text-slate-500">No social media links added yet.</div>
          )}
        </div>

        {/* Dynamic Footer */}
        <div className="rounded-xl border bg-white p-5 space-y-3">
          <h3 className="font-semibold border-b pb-2">Footer Content &amp; Links</h3>
          <div>
            <label className="text-xs text-slate-500">Footer Description / Tagline</label>
            <input value={form.footerTagline || ''} onChange={(e) => setForm({ ...form, footerTagline: e.target.value })} className="mt-1 w-full rounded border px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs text-slate-500">Copyright Text</label>
            <input value={form.footerCopyright || ''} onChange={(e) => setForm({ ...form, footerCopyright: e.target.value })} className="mt-1 w-full rounded border px-3 py-2 text-xs" />
          </div>
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-500">Footer Links</label>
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
