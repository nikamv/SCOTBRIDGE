import { Router } from 'express';
import { z } from 'zod';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate } from '../../lib/http.js';
import { storeImage } from '../../lib/s3.js';
import { requirePermission } from '../../middleware/platformAuth.js';
import { audit } from '../../lib/audit.js';

export const WEBSITE_SETTING_KEY = 'public_website_v1';

export const DEFAULT_WEBSITE_CONTENT = {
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
    { label: 'About Us', path: '/about' },
    { label: 'Contact Us', path: '/contact' },
    { label: 'Raise Support Ticket', path: '/support' },
  ],
  socialLinks: [
    { platform: 'Instagram', url: '' },
    { platform: 'LinkedIn', url: '' },
  ],
};

export async function getWebsiteContent() {
  const row = await platform.systemSetting.findUnique({ where: { key: WEBSITE_SETTING_KEY } });
  return row?.value && typeof row.value === 'object'
    ? { ...DEFAULT_WEBSITE_CONTENT, ...row.value }
    : DEFAULT_WEBSITE_CONTENT;
}

const router = Router();
const view = requirePermission('website.view', 'website.manage');
const manage = requirePermission('website.manage');

router.get(
  '/',
  view,
  asyncHandler(async (_req, res) => {
    res.json(await getWebsiteContent());
  }),
);

router.put(
  '/',
  manage,
  validate({ body: z.record(z.string(), z.any()) }),
  asyncHandler(async (req, res) => {
    const merged = { ...DEFAULT_WEBSITE_CONTENT, ...req.body };
    if (merged.logoUrl) merged.logoUrl = await storeImage(merged.logoUrl, 'platform/website');
    await platform.systemSetting.upsert({
      where: { key: WEBSITE_SETTING_KEY },
      update: { value: merged },
      create: { key: WEBSITE_SETTING_KEY, value: merged },
    });
    await audit(req, 'website.update', { entity: 'system_setting', entityId: WEBSITE_SETTING_KEY });
    res.json(merged);
  }),
);

export default router;
