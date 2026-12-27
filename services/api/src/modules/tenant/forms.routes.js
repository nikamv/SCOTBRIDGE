import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { asyncHandler, validate } from '../../lib/http.js';
import { requireErpPerm } from '../../middleware/tenantAuth.js';

const SETTING_KEY = 'dynamic_forms_v1';

export const DEFAULT_FORMS = [
  {
    id: 'default-product-form',
    entity: 'PRODUCT',
    name: 'Standard Product',
    isDefault: true,
    fields: [
      { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Sugar, Shirt' },
      { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
      { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
      { key: 'retailPrice', label: 'Price', type: 'NUMBER', required: false, showInTable: true },
      { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
      { key: 'minStock', label: 'Min Stock Alert', type: 'NUMBER', required: false, showInTable: false },
      { key: 'imageUrl', label: 'Image', type: 'IMAGE', required: false, showInTable: false },
    ],
  },
  {
    id: 'default-purchase-form',
    entity: 'PURCHASE',
    name: 'Standard Purchase Bill',
    isDefault: true,
    fields: [
      { key: 'supplierId', label: 'Supplier', type: 'SUPPLIER', required: true, showInTable: true },
      { key: 'billNo', label: 'Bill / Invoice No', type: 'TEXT', required: false, showInTable: true, placeholder: 'Auto if blank' },
      { key: 'items', label: 'Purchase Items', type: 'LINE_ITEMS', required: true, showInTable: false },
      { key: 'paid', label: 'Paid Amount', type: 'NUMBER', required: false, showInTable: true },
    ],
  },
  {
    id: 'default-sale-form',
    entity: 'SALE',
    name: 'Standard Sales Invoice',
    isDefault: true,
    fields: [
      { key: 'type', label: 'Invoice Type', type: 'SELECT', required: true, showInTable: true, options: ['RETAIL', 'WHOLESALE', 'ESTIMATE', 'QUOTATION'] },
      { key: 'customerId', label: 'Customer', type: 'CUSTOMER', required: false, showInTable: true },
      { key: 'items', label: 'Line Items', type: 'LINE_ITEMS', required: true, showInTable: false },
      { key: 'discount', label: 'Discount', type: 'NUMBER', required: false, showInTable: false },
      { key: 'paid', label: 'Paid Amount', type: 'NUMBER', required: false, showInTable: true },
    ],
  },
];

const fieldSchema = z.object({
  key: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(80),
  type: z.enum(['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN', 'IMAGE', 'CATEGORY', 'BRAND', 'UNIT', 'SUPPLIER', 'CUSTOMER', 'LINE_ITEMS']),
  required: z.boolean().default(false),
  showInTable: z.boolean().default(true),
  options: z.array(z.string()).optional(),
  placeholder: z.string().max(120).optional(),
});

const formBody = z.object({
  entity: z.enum(['PRODUCT', 'PURCHASE', 'SALE']),
  name: z.string().trim().min(1).max(80),
  isDefault: z.boolean().default(false),
  fields: z.array(fieldSchema).min(1),
});

async function loadForms(db) {
  const row = await db.industrySetting.findFirst({ where: { firmId: null, key: SETTING_KEY } });
  if (row && Array.isArray(row.value) && row.value.length > 0) return { row, forms: row.value };
  const created = await db.industrySetting.create({
    data: { firmId: null, key: SETTING_KEY, value: DEFAULT_FORMS },
  });
  return { row: created, forms: DEFAULT_FORMS };
}

async function saveForms(db, row, forms) {
  await db.industrySetting.update({ where: { id: row.id }, data: { value: forms } });
  return forms;
}

const router = Router();

router.get(
  '/',
  validate({ query: z.object({ entity: z.enum(['PRODUCT', 'PURCHASE', 'SALE']).optional() }) }),
  asyncHandler(async (req, res) => {
    const { forms } = await loadForms(req.db);
    res.json(req.query.entity ? forms.filter((f) => f.entity === req.query.entity) : forms);
  }),
);

router.post(
  '/',
  requireErpPerm('settings', 'edit'),
  validate({ body: formBody }),
  asyncHandler(async (req, res) => {
    const { row, forms } = await loadForms(req.db);
    const id = crypto.randomUUID();
    const newForm = { id, ...req.body };
    const next = forms.map((f) => (newForm.isDefault && f.entity === newForm.entity ? { ...f, isDefault: false } : f));
    next.push(newForm);
    await saveForms(req.db, row, next);
    res.status(201).json(newForm);
  }),
);

router.put(
  '/:id',
  requireErpPerm('settings', 'edit'),
  validate({ body: formBody.partial() }),
  asyncHandler(async (req, res) => {
    const { row, forms } = await loadForms(req.db);
    const target = forms.find((f) => f.id === req.params.id);
    if (!target) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Form template not found');
    const updated = { ...target, ...req.body };
    const next = forms.map((f) => {
      if (f.id === req.params.id) return updated;
      if (updated.isDefault && f.entity === updated.entity) return { ...f, isDefault: false };
      return f;
    });
    await saveForms(req.db, row, next);
    res.json(updated);
  }),
);

router.delete(
  '/:id',
  requireErpPerm('settings', 'edit'),
  asyncHandler(async (req, res) => {
    const { row, forms } = await loadForms(req.db);
    const target = forms.find((f) => f.id === req.params.id);
    if (!target) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Form template not found');
    const remainingSameEntity = forms.filter((f) => f.entity === target.entity && f.id !== target.id);
    if (remainingSameEntity.length === 0) {
      throw new AppError(400, ERROR_CODES.VALIDATION, `At least one ${target.entity} form must remain`);
    }
    let next = forms.filter((f) => f.id !== req.params.id);
    if (target.isDefault) {
      const firstId = remainingSameEntity[0].id;
      next = next.map((f) => (f.id === firstId ? { ...f, isDefault: true } : f));
    }
    await saveForms(req.db, row, next);
    res.json({ ok: true });
  }),
);

export default router;
