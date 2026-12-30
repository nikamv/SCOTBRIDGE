import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useSearchParams } from 'react-router-dom';

const FALLBACK_CONTENT = {
  brandName: 'SCOTBRIDGE GLOBAL SERVICES LLP',
  logoUrl: '',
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
  emails: ['support@scotbridge.com'],
  phones: ['+91 8855019423'],
  contactEmail: 'support@scotbridge.com',
  contactPhone: '+91 8855019423',
  contactAddress: 'Pune, Maharashtra, India',
  footerTagline: 'SCOTBRIDGE GLOBAL SERVICES LLP — Multi-Tenant Cloud ERP Suite for Modern Retail & Wholesale.',
  footerCopyright: '© 2026 SCOTBRIDGE GLOBAL SERVICES LLP. All rights reserved.',
  footerLinks: [
    { label: 'Home', path: '/' },
    { label: 'Services', path: '/services' },
    { label: 'About Us', path: '/about' },
    { label: 'Contact Us', path: '/contact' },
    { label: 'Raise Support Ticket', path: '/support' },
  ],
};

const SERVICES = [
  {
    tag: 'Billing & Counter',
    title: 'POS & Fast Counter Billing',
    desc: 'Lightning-fast barcode scanning, walk-in customer auto-save, split payments, and GST / Non-GST thermal or A4 invoices.',
  },
  {
    tag: 'Inventory',
    title: 'Smart Stock & Purchases',
    desc: 'Real-time warehouse stock tracking, supplier purchase bills, low-stock alerts, and automatic stock valuation.',
  },
  {
    tag: 'Tagging & Printing',
    title: 'Barcode, RFID & Label Studio',
    desc: 'Drag-and-drop label designer for garment hang tags, RFID UHF tags, kirana stickers, jewellery tags, and A4 sheets.',
  },
  {
    tag: 'Accounting',
    title: 'Live P&L & Balance Sheet',
    desc: 'Filter Profit & Loss by Today, Week, Month, FY, or Custom dates with click-to-inspect drill-down into every entry.',
  },
  {
    tag: 'Customization',
    title: 'Dynamic Form & Invoice Designer',
    desc: 'Customize product, purchase, and sale fields per industry and design branded invoices with your logo and signature.',
  },
  {
    tag: 'Multi-Branch',
    title: 'Multi-Firm & Staff Access',
    desc: 'Manage multiple firms, branches, and warehouses from one dashboard with granular role-based staff permissions.',
  },
  {
    tag: 'Infrastructure',
    title: 'Isolated Cloud Databases',
    desc: 'Dedicated tenant database per business with custom subdomain URL, automated backups, and high availability.',
  },
  {
    tag: 'HR & Careers',
    title: 'HR Consultancy & Job Referrals',
    desc: 'Connecting job seekers and candidates with verified employers through direct job referrals, screening, and placement support.',
    ctaPath: '/contact?type=hr',
    ctaLabel: 'Apply for Job Referral →',
  },
  {
    tag: 'Customer Care',
    title: 'Dedicated Onboarding & Support',
    desc: 'Guided business setup, CSV stock migration, and direct support ticket tracking from your website or console.',
  },
];

function ServicesGrid({ compact = false }) {
  const list = compact ? SERVICES.slice(0, 6) : SERVICES;
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((s) => (
        <div
          key={s.title}
          className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-900/60 p-6 transition hover:border-blue-500/40 hover:bg-slate-900"
        >
          <div>
            <span className="inline-block rounded-full border border-blue-400/20 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-300">
              {s.tag}
            </span>
            <h3 className="mt-3 text-base font-bold text-white group-hover:text-blue-300 transition">{s.title}</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">{s.desc}</p>
          </div>
          {s.ctaPath && (
            <Link to={s.ctaPath} className="mt-4 inline-block text-xs font-semibold text-blue-400 hover:text-blue-300">
              {s.ctaLabel}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}

function HomePage({ data }) {
  const { content, industries } = data;
  return (
    <div className="space-y-12 sm:space-y-20">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-white/10 bg-gradient-to-br from-blue-950/70 via-slate-900 to-slate-950 px-4 py-12 text-center sm:px-8 sm:py-16 md:px-14 md:py-20">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-64 w-96 -translate-x-1/2 rounded-full bg-blue-500/20 blur-3xl" />
        <span className="relative inline-block rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1 text-xs font-medium text-blue-300">
          {content.tagline}
        </span>
        <h1 className="relative mx-auto mt-5 max-w-3xl text-2xl font-extrabold tracking-tight text-white sm:text-4xl md:text-5xl md:leading-tight">
          {content.heroTitle}
        </h1>
        <p className="relative mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 md:text-base">
          {content.heroSubtitle}
        </p>
        <div className="relative mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Link to="/contact" className="w-full sm:w-auto rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 hover:bg-blue-500">
            {content.heroCtaText || 'Request Free Demo'}
          </Link>
          <Link to="/services" className="w-full sm:w-auto rounded-xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10">
            Explore Services
          </Link>
          <Link to="/support" className="w-full sm:w-auto rounded-xl border border-white/15 bg-transparent px-6 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white">
            Raise Support Ticket
          </Link>
        </div>
        <div className="relative mt-10 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
          <span>✓ Isolated Cloud Database</span>
          <span>✓ GST &amp; Non-GST Ready</span>
          <span>✓ Barcode &amp; RFID Tagging</span>
          <span>✓ Multi-Firm &amp; Branch Sync</span>
        </div>
      </section>

      {/* Services */}
      <section className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">Our Services</span>
            <h2 className="mt-1 text-2xl font-bold text-white md:text-3xl">Everything You Need to Operate &amp; Scale</h2>
          </div>
          <Link to="/services" className="text-xs font-semibold text-blue-400 hover:text-blue-300">
            View All Services →
          </Link>
        </div>
        <ServicesGrid compact />
      </section>

      {/* How It Works */}
      <section className="rounded-3xl border border-white/10 bg-slate-900/50 p-8 md:p-10">
        <div className="text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">Simple Onboarding</span>
          <h2 className="mt-1 text-2xl font-bold text-white">Go Live in 3 Simple Steps</h2>
        </div>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            ['01', 'Choose Your Industry & Modules', 'We provision your dedicated cloud database and custom subdomain in minutes.'],
            ['02', 'Configure Forms, Invoices & Labels', 'Tailor product fields, branded invoice layouts, and barcode/RFID hang tags.'],
            ['03', 'Start Billing & Track Profit Live', 'Run POS, purchases, inventory, and monitor real-time P&L from anywhere.'],
          ].map(([num, title, desc]) => (
            <div key={num} className="rounded-2xl border border-white/10 bg-slate-950/60 p-6">
              <div className="text-2xl font-extrabold text-blue-500">{num}</div>
              <h3 className="mt-2 font-bold text-white">{title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Industries */}
      {industries.length > 0 && (
        <section className="space-y-8">
          <div className="text-center">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">Industries</span>
            <h2 className="mt-1 text-2xl font-bold text-white md:text-3xl">Built for Every Retail &amp; Wholesale Sector</h2>
            <p className="mt-1 text-sm text-slate-400">Dynamic forms, custom fields, POS, and label templates tailored to your business</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {industries.map((ind) => (
              <div key={ind.id} className="rounded-2xl border border-white/10 bg-slate-900/70 p-5 transition hover:border-white/20">
                <div className="font-semibold text-white">{ind.name}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{ind.description || 'Complete billing, stock & accounting suite'}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* CTA Banner */}
      <section className="rounded-3xl border border-blue-500/20 bg-gradient-to-r from-blue-900/40 to-slate-900 p-8 text-center md:p-12">
        <h2 className="text-2xl font-bold text-white md:text-3xl">Ready to Modernize Your Business?</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300">
          Book a personalized demo with our team and see how SCOTBRIDGE fits your exact workflow.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/contact" className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500">
            Schedule Free Demo
          </Link>
        </div>
      </section>
    </div>
  );
}

function ServicesPage() {
  return (
    <div className="space-y-10">
      <div className="mx-auto max-w-3xl text-center">
        <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">Platform Capabilities</span>
        <h1 className="mt-2 text-3xl font-extrabold text-white md:text-4xl">Our ERP &amp; Business Services</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Modular, industry-ready cloud software designed to handle billing, stock, barcode/RFID tagging, accounting, and multi-branch operations.
        </p>
      </div>
      <ServicesGrid />
      <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-8 text-center">
        <h2 className="text-xl font-bold text-white">Need a Custom Module or Industry Setup?</h2>
        <p className="mt-2 text-xs text-slate-400">Tell us about your business workflow and we will tailor SCOTBRIDGE for your team.</p>
        <Link to="/contact" className="mt-5 inline-block rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-500">
          Talk to Our Team
        </Link>
      </div>
    </div>
  );
}

function AboutPage({ content }) {
  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-8 md:p-12">
        <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">Who We Are</span>
        <h1 className="mt-2 text-3xl font-extrabold text-white">{content.aboutTitle}</h1>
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
  const [searchParams] = useSearchParams();
  const [inquiryType, setInquiryType] = useState(() => (searchParams.get('type') === 'hr' ? 'hr' : 'erp'));
  const [form, setForm] = useState({ name: '', email: '', phone: '', businessName: '', industry: '', role: '', experience: '', city: '', message: '' });
  const [status, setStatus] = useState({ loading: false, ok: false, error: '' });

  useEffect(() => {
    if (searchParams.get('type') === 'hr') setInquiryType('hr');
  }, [searchParams]);

  const submit = async (e) => {
    e.preventDefault();
    setStatus({ loading: true, ok: false, error: '' });
    try {
      const payload =
        inquiryType === 'hr'
          ? {
              name: form.name,
              email: form.email,
              phone: form.phone,
              businessName: form.role ? `Candidate: ${form.role}` : 'Job Candidate',
              industry: 'HR Consultancy & Job Referral',
              source: 'HR_CONSULTANCY',
              message: [
                form.role && `Target Role / Skills: ${form.role}`,
                form.experience && `Experience: ${form.experience}`,
                form.city && `Preferred City: ${form.city}`,
                form.message,
              ]
                .filter(Boolean)
                .join('\n'),
            }
          : {
              name: form.name,
              email: form.email,
              phone: form.phone,
              businessName: form.businessName,
              industry: form.industry,
              source: 'WEBSITE_CONTACT',
              message: form.message,
            };

      const res = await fetch('/api/v1/public/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to submit');
      setStatus({ loading: false, ok: true, error: '' });
      setForm({ name: '', email: '', phone: '', businessName: '', industry: '', role: '', experience: '', city: '', message: '' });
    } catch (err) {
      setStatus({ loading: false, ok: false, error: err.message });
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">Contact Us</span>
        <h1 className="text-3xl font-extrabold text-white">{content.contactTitle}</h1>
        <p className="text-sm leading-relaxed text-slate-400">{content.contactSubtitle}</p>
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white">
            {inquiryType === 'hr' ? 'HR Consultancy & Job Referral Form' : 'Send an Inquiry / Request Demo'}
          </h2>
          <div className="flex gap-1.5 rounded-lg border border-white/10 bg-slate-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => setInquiryType('erp')}
              className={`rounded-md px-3 py-1 font-medium ${inquiryType === 'erp' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
            >
              ERP Inquiry
            </button>
            <button
              type="button"
              onClick={() => setInquiryType('hr')}
              className={`rounded-md px-3 py-1 font-medium ${inquiryType === 'hr' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
            >
              Job / HR Referral
            </button>
          </div>
        </div>
        {status.ok && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            {inquiryType === 'hr'
              ? 'Thank you! Your candidate profile has been submitted. Our HR team will reach out with matching job referrals.'
              : 'Thank you! Your inquiry has been received. Our team will contact you shortly.'}
          </div>
        )}
        {status.error && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">{status.error}</div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div><label className="text-xs text-slate-400">Your Name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          <div><label className="text-xs text-slate-400">Phone / WhatsApp *</label><input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          <div><label className="text-xs text-slate-400">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          {inquiryType === 'erp' ? (
            <div><label className="text-xs text-slate-400">Business Name</label><input value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          ) : (
            <div><label className="text-xs text-slate-400">Target Job Role / Skills *</label><input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="e.g. Sales Executive, Accountant" className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          )}
        </div>
        {inquiryType === 'erp' ? (
          <div className="text-sm">
            <label className="text-xs text-slate-400">Industry</label>
            <select value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white">
              <option value="">Select Industry</option>
              {industries.map((i) => <option key={i.id} value={i.name}>{i.name}</option>)}
              <option value="Other">Other</option>
            </select>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
            <div><label className="text-xs text-slate-400">Experience</label><input value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })} placeholder="e.g. Fresher / 2 Years" className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
            <div><label className="text-xs text-slate-400">Preferred City</label><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="e.g. Pune, Mumbai" className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" /></div>
          </div>
        )}
        <div className="text-sm">
          <label className="text-xs text-slate-400">{inquiryType === 'hr' ? 'Additional Details / Qualification' : 'Message'}</label>
          <textarea rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white" />
        </div>
        <button type="submit" disabled={status.loading} className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50">
          {status.loading ? 'Submitting...' : inquiryType === 'hr' ? 'Submit for Job Referral' : 'Submit Inquiry'}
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
        <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">Help Desk</span>
        <h1 className="mt-1 text-3xl font-extrabold text-white">Raise a Support Ticket</h1>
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
  const [data, setData] = useState({ content: FALLBACK_CONTENT, industries: [] });
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetch('/api/v1/public/website')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.content) setData({ content: { ...FALLBACK_CONTENT, ...d.content }, industries: d.industries || [] });
      })
      .catch(() => {});
  }, []);

  const { content } = data;
  const navItems = [
    ['/', 'Home'],
    ['/services', 'Services'],
    ['/about', 'About Us'],
    ['/contact', 'Contact Us'],
    ['/support', 'Support Ticket'],
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 py-2">
          <Link to="/" onClick={() => setMenuOpen(false)} className="flex min-w-0 items-center gap-2.5 text-base font-extrabold tracking-wide text-white sm:gap-3 sm:text-xl">
            {content.logoUrl && (
              <span className="inline-flex shrink-0 items-center justify-center rounded-lg bg-white px-2 py-1 shadow-sm">
                <img src={content.logoUrl} alt={content.brandName} className="h-8 w-auto max-w-[110px] object-contain sm:h-10 sm:max-w-[160px]" />
              </span>
            )}
            <span className="truncate">{content.brandName}</span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm md:flex">
            {navItems.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'font-semibold text-blue-400' : 'text-slate-300 hover:text-white')}>
                {label}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white hover:bg-white/10 md:hidden"
          >
            {menuOpen ? '✕' : '☰'}
          </button>
        </div>
        {menuOpen && (
          <nav className="border-t border-white/10 bg-slate-950 px-4 py-3 md:hidden">
            <div className="flex flex-col space-y-1">
              {navItems.map(([to, label]) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-blue-600/20 font-semibold text-blue-400' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`
                  }
                >
                  {label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-12">
        <Routes>
          <Route path="/" element={<HomePage data={data} />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/about" element={<AboutPage content={content} />} />
          <Route path="/contact" element={<ContactPage content={content} industries={data.industries} />} />
          <Route path="/support" element={<SupportTicketPage />} />
        </Routes>
      </main>

      <footer className="border-t border-white/10 bg-slate-900/60">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 text-sm md:grid-cols-3">
          <div>
            <div className="flex items-center gap-3 text-base font-bold text-white">
              {content.logoUrl && (
                <span className="inline-flex items-center justify-center rounded-lg bg-white px-2 py-1 shadow-sm">
                  <img src={content.logoUrl} alt={content.brandName} className="h-9 w-auto max-w-[140px] object-contain" />
                </span>
              )}
              <span>{content.brandName}</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">{content.footerTagline}</p>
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
              {[
                ['/', 'Home'],
                ['/services', 'Services'],
                ['/about', 'About Us'],
                ['/contact', 'Contact Us'],
                ['/support', 'Raise Support Ticket'],
              ].map(([to, label]) => (
                <li key={to}><Link to={to} className="hover:text-white">{label}</Link></li>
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
