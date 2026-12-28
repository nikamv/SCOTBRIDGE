import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';

const FALLBACK_CONTENT = {
  brandName: 'SCOTBRIDGE',
  tagline: 'Universal Multi-Industry Cloud ERP & POS Platform',
  heroTitle: 'Run Your Entire Business on One Smart Cloud ERP',
  heroSubtitle:
    'Built for Retail, Men’s Wear, Kirana & Supermarkets, Jewellery, Pharma, Electronics & Wholesale — with POS, GST Billing, Inventory, Barcode & RFID Labels, and Live Accounting.',
  heroCtaText: 'Request Free Demo',
  aboutTitle: 'About SCOTBRIDGE',
  aboutBody:
    'SCOTBRIDGE empowers growing retail and wholesale businesses with isolated cloud databases, customizable product & invoice forms, real-time stock control, and multi-branch accounting.',
  aboutStats: [
    { label: 'Industries Supported', value: '8+' },
    { label: 'Uptime SLA', value: '99.9%' },
    { label: 'Label & Invoice Templates', value: '20+' },
  ],
  contactTitle: 'Get in Touch',
  contactSubtitle: 'Have questions about pricing, custom modules, or onboarding? Send us a message and our team will reach out.',
  contactEmail: 'support@scotbridge.com',
  contactPhone: '+91 98765 43210',
  contactAddress: 'Pune, Maharashtra, India',
  footerTagline: 'SCOTBRIDGE Cloud ERP — Multi-Tenant Business Suite for Modern Retail & Wholesale.',
  footerCopyright: '© 2026 SCOTBRIDGE. All rights reserved.',
  footerLinks: [
    { label: 'Home', path: '/' },
    { label: 'About Us', path: '/about' },
    { label: 'Contact Us', path: '/contact' },
    { label: 'Raise Support Ticket', path: '/support' },
  ],
};

function HomePage({ data }) {
  const { content, packages, industries } = data;
  return (
    <div className="space-y-16">
      <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-blue-950/60 via-slate-900 to-slate-950 px-6 py-16 text-center md:px-12">
        <span className="inline-block rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
          {content.tagline}
        </span>
        <h1 className="mx-auto mt-4 max-w-3xl text-3xl font-extrabold tracking-tight text-white md:text-5xl">
          {content.heroTitle}
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm text-slate-300 md:text-base">{content.heroSubtitle}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/contact" className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500">
            {content.heroCtaText || 'Request Free Demo'}
          </Link>
          <Link to="/support" className="rounded-xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10">
            Raise Support Ticket
          </Link>
        </div>
      </section>

      {industries.length > 0 && (
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-white">Built for Every Industry</h2>
            <p className="mt-1 text-sm text-slate-400">Dynamic forms, custom fields, POS, and label templates tailored to your business</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {industries.map((ind) => (
              <div key={ind.id} className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
                <div className="font-semibold text-white">{ind.name}</div>
                <p className="mt-1.5 text-xs text-slate-400">{ind.description || 'Complete billing, stock & accounting suite'}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {packages.length > 0 && (
        <section className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-white">Simple, Modular Pricing</h2>
            <p className="mt-1 text-sm text-slate-400">Pay only for the modules your business needs</p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {packages.map((pkg) => (
              <div key={pkg.id} className="flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-900/70 p-6">
                <div>
                  <h3 className="text-lg font-bold text-white">{pkg.name}</h3>
                  <p className="mt-1 text-xs text-slate-400">{pkg.description}</p>
                  <div className="mt-4 text-3xl font-extrabold text-blue-400">
                    ₹{Number(pkg.price).toLocaleString('en-IN')}
                    <span className="text-xs font-normal text-slate-400"> / mo</span>
                  </div>
                  <ul className="mt-4 space-y-1.5 text-xs text-slate-300">
                    {(pkg.enabledModules || []).map((m) => (
                      <li key={m}>✓ {m.replace(/_/g, ' ')}</li>
                    ))}
                  </ul>
                </div>
                <Link to="/contact" className="mt-6 block rounded-xl bg-blue-600 py-2.5 text-center text-xs font-semibold text-white hover:bg-blue-500">
                  Get Started
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function AboutPage({ content }) {
  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-8 md:p-12">
        <h1 className="text-3xl font-extrabold text-white">{content.aboutTitle}</h1>
        <p className="mt-4 text-base leading-relaxed text-slate-300">{content.aboutBody}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(content.aboutStats || []).map((s, idx) => (
          <div key={idx} className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 text-center">
            <div className="text-3xl font-extrabold text-blue-400">{s.value}</div>
            <div className="mt-1 text-xs text-slate-400">{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ContactPage({ content, industries }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', businessName: '', industry: '', message: '' });
  const [status, setStatus] = useState({ loading: false, ok: false, error: '' });

  const submit = async (e) => {
    e.preventDefault();
    setStatus({ loading: true, ok: false, error: '' });
    try {
      const res = await fetch('/api/v1/public/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to submit');
      setStatus({ loading: false, ok: true, error: '' });
      setForm({ name: '', email: '', phone: '', businessName: '', industry: '', message: '' });
    } catch (err) {
      setStatus({ loading: false, ok: false, error: err.message });
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-2">
        <h1 className="text-3xl font-extrabold text-white">{content.contactTitle}</h1>
        <p className="text-sm text-slate-400">{content.contactSubtitle}</p>
        <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/70 p-5 text-sm">
          <div>
            <span className="text-xs text-slate-400">Email(s):</span>
            {(content.emails?.length ? content.emails : [content.contactEmail]).filter(Boolean).map((em, i) => (
              <div key={i} className="font-medium text-white">{em}</div>
            ))}
          </div>
          <div>
            <span className="text-xs text-slate-400">Phone(s):</span>
            {(content.phones?.length ? content.phones : [content.contactPhone]).filter(Boolean).map((ph, i) => (
              <div key={i} className="font-medium text-white">{ph}</div>
            ))}
          </div>
          <div><span className="text-xs text-slate-400">Address:</span> <div className="font-medium text-white">{content.contactAddress}</div></div>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/70 p-6 lg:col-span-3">
        <h2 className="text-lg font-bold text-white">Send an Inquiry / Request Demo</h2>
        {status.ok && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            Thank you! Your inquiry has been received. Our team will contact you shortly.
          </div>
        )}
        {status.error && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">{status.error}</div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div><label className="text-xs text-slate-400">Your Name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          <div><label className="text-xs text-slate-400">Phone / WhatsApp *</label><input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          <div><label className="text-xs text-slate-400">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          <div><label className="text-xs text-slate-400">Business Name</label><input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
        </div>
        <div className="text-sm">
          <label className="text-xs text-slate-400">Industry</label>
          <select value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white">
            <option value="">Select Industry</option>
            {industries.map((i) => <option key={i.id} value={i.name}>{i.name}</option>)}
            <option value="Other">Other</option>
          </select>
        </div>
        <div className="text-sm">
          <label className="text-xs text-slate-400">Message</label>
          <textarea rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" />
        </div>
        <button type="submit" disabled={status.loading} className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50">
          {status.loading ? 'Submitting...' : 'Submit Inquiry'}
        </button>
      </form>
    </div>
  );
}

function SupportTicketPage() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', businessName: '', subject: '', priority: 'MEDIUM', body: '' });
  const [status, setStatus] = useState({ loading: false, ticketNo: '', error: '' });

  const submit = async (e) => {
    e.preventDefault();
    setStatus({ loading: true, ticketNo: '', error: '' });
    try {
      const res = await fetch('/api/v1/public/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to create ticket');
      setStatus({ loading: false, ticketNo: json.ticketNo, error: '' });
      setForm({ name: '', email: '', phone: '', businessName: '', subject: '', priority: 'MEDIUM', body: '' });
    } catch (err) {
      setStatus({ loading: false, ticketNo: '', error: err.message });
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-extrabold text-white">Raise a Support Ticket</h1>
        <p className="mt-2 text-sm text-slate-400">Need technical assistance or account help? Create a support ticket directly with our team.</p>
      </div>

      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/70 p-6 text-sm">
        {status.ticketNo && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-300">
            Support Ticket created! Your reference number is <strong className="font-mono text-sm">{status.ticketNo}</strong>. Our support team will reply to your email.
          </div>
        )}
        {status.error && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">{status.error}</div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div><label className="text-xs text-slate-400">Your Name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          <div><label className="text-xs text-slate-400">Registered Email *</label><input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          <div><label className="text-xs text-slate-400">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          <div><label className="text-xs text-slate-400">Business / Shop Name</label><input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2"><label className="text-xs text-slate-400">Subject *</label><input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          <div>
            <label className="text-xs text-slate-400">Priority</label>
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white">
              <option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>URGENT</option>
            </select>
          </div>
        </div>
        <div><label className="text-xs text-slate-400">Describe your issue *</label><textarea required rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
        <button type="submit" disabled={status.loading} className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50">
          {status.loading ? 'Submitting Ticket...' : 'Submit Support Ticket'}
        </button>
      </form>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState({ content: FALLBACK_CONTENT, packages: [], industries: [] });

  useEffect(() => {
    fetch('/api/v1/public/website')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.content) setData({ content: { ...FALLBACK_CONTENT, ...d.content }, packages: d.packages || [], industries: d.industries || [] });
      })
      .catch(() => {});
  }, []);

  const { content } = data;

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-extrabold tracking-wide text-white">
            {content.logoUrl && <img src={content.logoUrl} alt={content.brandName} className="h-8 w-auto object-contain" />}
            <span>{content.brandName}</span>
          </Link>
          <nav className="flex items-center gap-5 text-sm">
            {[['/', 'Home'], ['/about', 'About Us'], ['/contact', 'Contact Us'], ['/support', 'Support Ticket']].map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'font-semibold text-blue-400' : 'text-slate-300 hover:text-white')}>
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12">
        <Routes>
          <Route path="/" element={<HomePage data={data} />} />
          <Route path="/about" element={<AboutPage content={content} />} />
          <Route path="/contact" element={<ContactPage content={content} industries={data.industries} />} />
          <Route path="/support" element={<SupportTicketPage />} />
        </Routes>
      </main>

      <footer className="border-t border-white/10 bg-slate-900/60">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 text-sm md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5 text-base font-bold text-white">
              {content.logoUrl && <img src={content.logoUrl} alt={content.brandName} className="h-7 w-auto object-contain" />}
              <span>{content.brandName}</span>
            </div>
            <p className="mt-2 text-xs text-slate-400">{content.footerTagline}</p>
            {Array.isArray(content.socialLinks) && content.socialLinks.some((s) => s.url) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {content.socialLinks.filter((s) => s.url).map((s, i) => (
                  <a key={i} href={s.url} target="_blank" rel="noreferrer" className="rounded border border-white/15 px-2.5 py-1 text-xs text-slate-300 hover:border-blue-400 hover:text-white">
                    {s.platform}
                  </a>
                ))}
              </div>
            )}
          </div>
          <div>
            <div className="font-semibold text-white">Quick Links</div>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-400">
              {(content.footerLinks || []).map((l, i) => (
                <li key={i}><Link to={l.path || '/'} className="hover:text-white">{l.label}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <div className="font-semibold text-white">Contact</div>
            <div className="mt-2 space-y-1 text-xs text-slate-400">
              {(content.emails?.length ? content.emails : [content.contactEmail]).filter(Boolean).map((em, i) => (
                <div key={i}>{em}</div>
              ))}
              {(content.phones?.length ? content.phones : [content.contactPhone]).filter(Boolean).map((ph, i) => (
                <div key={i}>{ph}</div>
              ))}
              <div>{content.contactAddress}</div>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-slate-500">
          {content.footerCopyright}
        </div>
      </footer>
    </div>
  );
}
