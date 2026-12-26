import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { asyncHandler, validate } from '../../lib/http.js';
import { assertFirmAccess } from '../../middleware/tenantAuth.js';

const router = Router();

const requireIndustry = (code) => (req, _res, next) => {
  if (req.tenant.industry.code !== code) {
    return next(new AppError(403, ERROR_CODES.FORBIDDEN, `Module is only enabled for ${code} tenants`));
  }
  next();
};

// MEDICAL: Batches & Prescriptions
router.get('/medical/batches', requireIndustry('MEDICAL'), validate({ query: z.object({ firmId: z.string().uuid() }) }), asyncHandler(async (req, res) => {
  assertFirmAccess(req, req.query.firmId);
  res.json(await req.db.medicineBatch.findMany({ where: { firmId: req.query.firmId }, orderBy: { expiry: 'asc' } }));
}));

router.post('/medical/batches', requireIndustry('MEDICAL'), validate({ body: z.object({ firmId: z.string().uuid(), productId: z.string().uuid(), batchNo: z.string().min(1), expiry: z.coerce.date(), mrp: z.coerce.number().min(0), quantity: z.coerce.number().min(0) }) }), asyncHandler(async (req, res) => {
  assertFirmAccess(req, req.body.firmId);
  res.status(201).json(await req.db.medicineBatch.create({ data: req.body }));
}));

// JEWELLERY: Metal Rates & Jewellery Items
router.get('/jewellery/rates', requireIndustry('JEWELLERY'), asyncHandler(async (req, res) => {
  res.json(await req.db.metalRate.findMany({ orderBy: { date: 'desc' }, take: 50 }));
}));

router.post('/jewellery/rates', requireIndustry('JEWELLERY'), validate({ body: z.object({ metal: z.string().min(1), purity: z.string().min(1), rate: z.coerce.number().positive(), date: z.coerce.date() }) }), asyncHandler(async (req, res) => {
  res.status(201).json(await req.db.metalRate.create({ data: req.body }));
}));

// MENS_WEAR / FOOTWEAR: Variants
router.get('/apparel/variants', requireIndustry('MENS_WEAR'), validate({ query: z.object({ productId: z.string().uuid() }) }), asyncHandler(async (req, res) => {
  res.json(await req.db.apparelVariant.findMany({ where: { productId: req.query.productId } }));
}));

router.post('/apparel/variants', requireIndustry('MENS_WEAR'), validate({ body: z.object({ productId: z.string().uuid(), size: z.string().min(1), color: z.string().min(1), barcode: z.string().optional(), quantity: z.coerce.number().min(0).default(0) }) }), asyncHandler(async (req, res) => {
  res.status(201).json(await req.db.apparelVariant.create({ data: req.body }));
}));

// ELECTRONICS: Serial Numbers & Warranty
router.get('/electronics/serials', requireIndustry('ELECTRONICS'), validate({ query: z.object({ firmId: z.string().uuid() }) }), asyncHandler(async (req, res) => {
  assertFirmAccess(req, req.query.firmId);
  res.json(await req.db.serialNumber.findMany({ where: { firmId: req.query.firmId }, include: { warranty: true } }));
}));

router.post('/electronics/serials', requireIndustry('ELECTRONICS'), validate({ body: z.object({ firmId: z.string().uuid(), productId: z.string().uuid(), serial: z.string().min(1) }) }), asyncHandler(async (req, res) => {
  assertFirmAccess(req, req.body.firmId);
  res.status(201).json(await req.db.serialNumber.create({ data: req.body }));
}));

// KIRANA: Weighing & Grocery Batches
router.get('/kirana/batches', requireIndustry('KIRANA'), validate({ query: z.object({ firmId: z.string().uuid() }) }), asyncHandler(async (req, res) => {
  assertFirmAccess(req, req.query.firmId);
  res.json(await req.db.groceryBatch.findMany({ where: { firmId: req.query.firmId } }));
}));

// HARDWARE: Cutting transactions
router.get('/hardware/cutting', requireIndustry('HARDWARE'), validate({ query: z.object({ firmId: z.string().uuid() }) }), asyncHandler(async (req, res) => {
  assertFirmAccess(req, req.query.firmId);
  res.json(await req.db.cuttingTransaction.findMany({ where: { firmId: req.query.firmId }, orderBy: { createdAt: 'desc' } }));
}));

// FOOTWEAR: Variants
router.get('/footwear/variants', requireIndustry('FOOTWEAR'), validate({ query: z.object({ productId: z.string().uuid() }) }), asyncHandler(async (req, res) => {
  res.json(await req.db.footwearVariant.findMany({ where: { productId: req.query.productId } }));
}));

export default router;
