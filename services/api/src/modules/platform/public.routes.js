import { Router } from 'express';
import { z } from 'zod';
import { platform } from '../../lib/db.js';
import { asyncHandler, validate } from '../../lib/http.js';
import { getMediaObject } from '../../lib/s3.js';
import { getWebsiteContent } from './website.routes.js';

const router = Router();

router.get(
  '/media/*',
  asyncHandler(async (req, res) => {
    const key = req.params[0];
    if (!key || key.includes('..')) return res.status(404).end();
    try {
      const obj = await getMediaObject(key);
      if (!obj?.Body) return res.status(404).end();
      if (obj.ContentType) res.setHeader('Content-Type', obj.ContentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      return obj.Body.pipe(res);
    } catch {
      return res.status(404).end();
    }
  }),
);

router.get(
  '/website',
  asyncHandler(async (_req, res) => {
    const [content, packages, industries] = await Promise.all([
      getWebsiteContent(),
      platform.featurePackage.findMany({
        where: { isActive: true },
        orderBy: { price: 'asc' },
        select: { id: true, name: true, description: true, price: true, enabledModules: true, mobileAppAccess: true },
      }),
      platform.industry.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, code: true, name: true, description: true },
      }),
    ]);
    res.json({
      content,
      packages: packages.map((p) => ({ ...p, price: Number(p.price) })),
      industries,
    });
  }),
);

router.post(
  '/leads',
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().optional().or(z.literal('')),
      phone: z.string().trim().min(6).max(30),
      businessName: z.string().trim().max(160).optional(),
      industry: z.string().trim().max(80).optional(),
      message: z.string().trim().max(4000).optional(),
      source: z.enum(['WEBSITE_CONTACT', 'HR_CONSULTANCY']).default('WEBSITE_CONTACT'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const lead = await platform.lead.create({
      data: {
        name: req.body.name,
        email: req.body.email || null,
        phone: req.body.phone,
        businessName: req.body.businessName || null,
        industry: req.body.industry || null,
        message: req.body.message || null,
        source: req.body.source,
        status: 'NEW',
      },
    });
    res.status(201).json({ ok: true, id: lead.id });
  }),
);

router.post(
  '/tickets',
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email(),
      phone: z.string().trim().max(30).optional(),
      businessName: z.string().trim().max(160).optional(),
      subject: z.string().trim().min(3).max(160),
      body: z.string().trim().min(5).max(5000),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const matchedTenant = await platform.tenant.findFirst({
      where: {
        OR: [
          { email: { equals: req.body.email, mode: 'insensitive' } },
          ...(req.body.businessName ? [{ businessName: { equals: req.body.businessName, mode: 'insensitive' } }] : []),
        ],
      },
      select: { id: true },
    });
    const ticketNo = `TKT-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const ticket = await platform.supportTicket.create({
      data: {
        ticketNo,
        tenantId: matchedTenant?.id || null,
        guestName: req.body.name,
        guestEmail: req.body.email,
        guestPhone: req.body.phone || null,
        guestBusiness: req.body.businessName || null,
        source: 'WEBSITE',
        subject: req.body.subject,
        body: req.body.body,
        priority: req.body.priority,
      },
    });
    res.status(201).json({ ok: true, id: ticket.id, ticketNo: ticket.ticketNo });
  }),
);

export default router;
