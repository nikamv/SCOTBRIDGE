import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../../lib/http.js';
import { idParam } from '../../lib/schemas.js';
import { requireErpPerm } from '../../middleware/tenantAuth.js';

const router = Router();

router.get(
  '/',
  validate({ query: z.object({ entity: z.enum(['PRODUCT', 'PURCHASE']).optional() }) }),
  asyncHandler(async (req, res) => {
    const rows = await req.db.customField.findMany({
      where: req.query.entity ? { entity: req.query.entity } : {},
      orderBy: { name: 'asc' },
    });
    res.json(rows);
  }),
);

router.post(
  '/',
  requireErpPerm('settings', 'edit'),
  validate({
    body: z.object({
      entity: z.enum(['PRODUCT', 'PURCHASE']),
      name: z.string().trim().min(1).max(80),
      type: z.enum(['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN']),
      options: z
        .object({
          choices: z.array(z.string().trim().min(1)).optional(),
          required: z.boolean().optional(),
          placeholder: z.string().max(120).optional(),
        })
        .optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const created = await req.db.customField.create({ data: req.body });
    res.status(201).json(created);
  }),
);

router.delete(
  '/:id',
  requireErpPerm('settings', 'edit'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    await req.db.customField.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  }),
);

router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const row = await req.db.industrySetting.findFirst({ where: { firmId: null, key: 'formSettings' } });
    res.json(row?.value || { enableUnits: false });
  }),
);

router.put(
  '/settings',
  requireErpPerm('settings', 'edit'),
  validate({ body: z.object({ enableUnits: z.boolean() }) }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.industrySetting.findFirst({ where: { firmId: null, key: 'formSettings' } });
    const row = existing
      ? await req.db.industrySetting.update({ where: { id: existing.id }, data: { value: req.body } })
      : await req.db.industrySetting.create({ data: { firmId: null, key: 'formSettings', value: req.body } });
    res.json(row.value);
  }),
);

router.get(
  '/label-design',
  asyncHandler(async (req, res) => {
    const firmId = typeof req.query.firmId === 'string' && req.query.firmId ? req.query.firmId : null;
    const row =
      (firmId && (await req.db.industrySetting.findFirst({ where: { firmId, key: 'barcode_label_design_v1' } }))) ||
      (await req.db.industrySetting.findFirst({ where: { firmId: null, key: 'barcode_label_design_v1' } }));
    res.json(row?.value || null);
  }),
);

router.put(
  '/label-design',
  requireErpPerm('products', 'view'),
  validate({
    body: z.object({
      firmId: z.string().uuid().nullable().optional(),
      design: z.record(z.string(), z.any()),
    }),
  }),
  asyncHandler(async (req, res) => {
    const firmId = req.body.firmId || null;
    const existing = await req.db.industrySetting.findFirst({ where: { firmId, key: 'barcode_label_design_v1' } });
    const row = existing
      ? await req.db.industrySetting.update({ where: { id: existing.id }, data: { value: req.body.design } })
      : await req.db.industrySetting.create({ data: { firmId, key: 'barcode_label_design_v1', value: req.body.design } });
    res.json(row.value);
  }),
);

router.get(
  '/locale',
  asyncHandler(async (req, res) => {
    const row = await req.db.industrySetting.findFirst({ where: { firmId: null, key: 'locale_settings_v1' } });
    res.json(row?.value || { language: 'en', country: 'IN', currency: 'INR' });
  }),
);

router.put(
  '/locale',
  requireErpPerm('settings', 'edit'),
  validate({
    body: z.object({
      language: z.string().min(2).max(10),
      country: z.string().min(2).max(10),
      currency: z.string().min(3).max(10),
    }),
  }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.industrySetting.findFirst({ where: { firmId: null, key: 'locale_settings_v1' } });
    const row = existing
      ? await req.db.industrySetting.update({ where: { id: existing.id }, data: { value: req.body } })
      : await req.db.industrySetting.create({ data: { firmId: null, key: 'locale_settings_v1', value: req.body } });
    res.json(row.value);
  }),
);

export default router;
