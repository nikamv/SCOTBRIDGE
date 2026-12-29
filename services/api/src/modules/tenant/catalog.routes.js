import { Router } from 'express';
import { z } from 'zod';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { asyncHandler, validate, paging, paged } from '../../lib/http.js';
import { storeImage } from '../../lib/s3.js';
import { idParam, listQuery } from '../../lib/schemas.js';
import { requireErpPerm, assertFirmAccess, firmScope, logErpActivity } from '../../middleware/tenantAuth.js';

// ----------------------------------------------------------------- categories
export const categories = Router();

categories.get(
  '/',
  requireErpPerm('categories', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    res.json(await req.db.category.findMany({ where: firmScope(req, req.query.firmId), orderBy: { name: 'asc' } }));
  }),
);

categories.post(
  '/',
  requireErpPerm('categories', 'create'),
  validate({ body: z.object({ firmId: z.string().uuid(), name: z.string().trim().min(1).max(80), parentId: z.string().uuid().nullable().optional() }) }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    res.status(201).json(await req.db.category.create({ data: req.body }));
  }),
);

categories.put(
  '/:id',
  requireErpPerm('categories', 'edit'),
  validate({ params: idParam, body: z.object({ name: z.string().trim().min(1).max(80).optional(), isActive: z.boolean().optional() }) }),
  asyncHandler(async (req, res) => {
    res.json(await req.db.category.update({ where: { id: req.params.id }, data: req.body }));
  }),
);

categories.delete(
  '/:id',
  requireErpPerm('categories', 'delete'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    await req.db.category.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  }),
);

// --------------------------------------------------------------------- brands
export const brands = Router();

brands.get(
  '/',
  requireErpPerm('brands', 'view'),
  validate({ query: z.object({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    res.json(await req.db.brand.findMany({ where: firmScope(req, req.query.firmId), orderBy: { name: 'asc' } }));
  }),
);

brands.post(
  '/',
  requireErpPerm('brands', 'create'),
  validate({ body: z.object({ firmId: z.string().uuid(), name: z.string().trim().min(1).max(80) }) }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    res.status(201).json(await req.db.brand.create({ data: req.body }));
  }),
);

brands.put(
  '/:id',
  requireErpPerm('brands', 'edit'),
  validate({ params: idParam, body: z.object({ name: z.string().trim().min(1).max(80).optional(), isActive: z.boolean().optional() }) }),
  asyncHandler(async (req, res) => {
    res.json(await req.db.brand.update({ where: { id: req.params.id }, data: req.body }));
  }),
);

brands.delete(
  '/:id',
  requireErpPerm('brands', 'delete'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    await req.db.brand.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------- units
export const units = Router();
units.get('/', asyncHandler(async (req, res) => res.json(await req.db.unit.findMany({ orderBy: { name: 'asc' } }))));

// ------------------------------------------------------------------- products
export const products = Router();

products.get(
  '/',
  requireErpPerm('products', 'view'),
  validate({
    query: listQuery.extend({
      firmId: z.string().uuid().optional(),
      categoryId: z.string().uuid().optional(),
      barcode: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...firmScope(req, req.query.firmId),
      isActive: true,
      ...(req.query.categoryId ? { categoryId: req.query.categoryId } : {}),
      ...(req.query.barcode ? { barcode: req.query.barcode } : {}),
      ...(req.query.search
        ? {
            OR: [
              { name: { contains: req.query.search, mode: 'insensitive' } },
              { sku: { contains: req.query.search, mode: 'insensitive' } },
              { barcode: { contains: req.query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      req.db.product.findMany({
        where,
        skip: p.skip,
        take: p.take,
        orderBy: { createdAt: 'desc' },
        include: {
          category: { select: { id: true, name: true } },
          brand: { select: { id: true, name: true } },
          unit: { select: { id: true, name: true, symbol: true } },
          stock: { select: { warehouseId: true, quantity: true } },
          images: { take: 1 },
        },
      }),
      req.db.product.count({ where }),
    ]);
    res.json(
      paged(
        items.map((x) => ({
          ...x,
          purchasePrice: Number(x.purchasePrice),
          retailPrice: Number(x.retailPrice),
          wholesalePrice: Number(x.wholesalePrice),
          mrp: Number(x.mrp),
          taxRate: Number(x.taxRate),
          minStock: Number(x.minStock),
          totalStock: x.stock.reduce((s, b) => s + Number(b.quantity), 0),
          imageUrl: x.images?.[0]?.url || null,
        })),
        total,
        p,
      ),
    );
  }),
);

const productBody = z.object({
  firmId: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  sku: z.string().trim().max(60).optional(),
  barcode: z.string().max(60).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  categoryName: z.string().trim().max(80).nullable().optional(),
  brandId: z.string().uuid().nullable().optional(),
  brandName: z.string().trim().max(80).nullable().optional(),
  unitId: z.string().uuid().nullable().optional(),
  hsn: z.string().max(20).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  purchasePrice: z.coerce.number().min(0).default(0),
  retailPrice: z.coerce.number().min(0).default(0),
  wholesalePrice: z.coerce.number().min(0).default(0),
  mrp: z.coerce.number().min(0).default(0),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  minStock: z.coerce.number().min(0).default(0),
  trackBatch: z.boolean().default(false),
  industryData: z.any().optional(),
  customValues: z.record(z.string(), z.any()).optional(),
  imageUrl: z.string().max(2_000_000).nullable().optional(),
  openingStock: z.coerce.number().min(0).optional(),
  warehouseId: z.string().uuid().optional(),
});

products.post(
  '/',
  requireErpPerm('products', 'create'),
  validate({ body: productBody }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const count = await req.db.product.count();
    const max = req.tenant.limits?.maxProducts ?? 1000;
    if (count >= max) throw new AppError(403, ERROR_CODES.FORBIDDEN, `Product limit (${max}) reached`);

    const { openingStock, warehouseId, customValues, categoryName, brandName, imageUrl, ...rest } = req.body;
    const savedImageUrl = imageUrl ? await storeImage(imageUrl, `tenants/${req.tenant.id}/products`) : null;
    const sku = rest.sku?.trim() || `SKU-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const data = { ...rest, sku };

    const prod = await req.db.$transaction(async (tx) => {
      if (!data.categoryId && categoryName?.trim()) {
        const existingCat = await tx.category.findFirst({
          where: { firmId: data.firmId, name: { equals: categoryName.trim(), mode: 'insensitive' } },
        });
        const cat = existingCat || (await tx.category.create({ data: { firmId: data.firmId, name: categoryName.trim() } }));
        data.categoryId = cat.id;
      }
      if (!data.brandId && brandName?.trim()) {
        const existingBrand = await tx.brand.findFirst({
          where: { firmId: data.firmId, name: { equals: brandName.trim(), mode: 'insensitive' } },
        });
        const brand = existingBrand || (await tx.brand.create({ data: { firmId: data.firmId, name: brandName.trim() } }));
        data.brandId = brand.id;
      }

      const p = await tx.product.create({ data }).catch((e) => {
        if (e.code === 'P2002') throw new AppError(409, ERROR_CODES.CONFLICT, 'SKU already exists in this firm');
        throw e;
      });
      if (savedImageUrl) {
        await tx.productImage.create({ data: { productId: p.id, url: savedImageUrl } });
      }
      if (customValues && typeof customValues === 'object') {
        const entries = Object.entries(customValues).filter(([, v]) => v !== '' && v !== null && v !== undefined);
        if (entries.length) {
          await tx.customFieldValue.createMany({
            data: entries.map(([customFieldId, value]) => ({ customFieldId, entityId: p.id, value: String(value) })),
          });
        }
      }
      if (openingStock && openingStock > 0) {
        const wh = warehouseId
          ? await tx.warehouse.findUnique({ where: { id: warehouseId } })
          : await tx.warehouse.findFirst({ where: { firmId: data.firmId, isActive: true } });
        if (wh) {
          await tx.stockBalance.upsert({
            where: { warehouseId_productId: { warehouseId: wh.id, productId: p.id } },
            update: { quantity: { increment: openingStock } },
            create: { firmId: data.firmId, branchId: wh.branchId, warehouseId: wh.id, productId: p.id, quantity: openingStock },
          });
          await tx.stockMovement.create({
            data: {
              firmId: data.firmId,
              branchId: wh.branchId,
              warehouseId: wh.id,
              productId: p.id,
              type: 'OPENING',
              quantity: openingStock,
              unitCost: data.purchasePrice,
              createdBy: req.erpUser.id,
            },
          });
        }
      }
      return p;
    });
    await logErpActivity(req, 'product.create', 'product', prod.id, prod.firmId);
    res.status(201).json(prod);
  }),
);

products.post(
  '/import',
  requireErpPerm('products', 'create'),
  validate({
    body: z.object({
      firmId: z.string().uuid(),
      warehouseId: z.string().uuid().optional(),
      rows: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(160),
            sku: z.string().trim().min(1).max(60),
            barcode: z.string().max(60).nullable().optional(),
            hsn: z.string().max(20).nullable().optional(),
            purchasePrice: z.coerce.number().min(0).default(0),
            retailPrice: z.coerce.number().min(0).default(0),
            wholesalePrice: z.coerce.number().min(0).default(0),
            mrp: z.coerce.number().min(0).default(0),
            taxRate: z.coerce.number().min(0).max(100).default(0),
            openingStock: z.coerce.number().min(0).default(0),
          }),
        )
        .min(1)
        .max(500),
    }),
  }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    const wh = req.body.warehouseId
      ? await req.db.warehouse.findUnique({ where: { id: req.body.warehouseId } })
      : await req.db.warehouse.findFirst({ where: { firmId: req.body.firmId, isActive: true } });

    let created = 0;
    let updated = 0;
    await req.db.$transaction(async (tx) => {
      for (const r of req.body.rows) {
        const { openingStock, ...data } = r;
        const existing = await tx.product.findUnique({ where: { firmId_sku: { firmId: req.body.firmId, sku: data.sku } } });
        let prod;
        if (existing) {
          prod = await tx.product.update({ where: { id: existing.id }, data });
          updated++;
        } else {
          prod = await tx.product.create({ data: { ...data, firmId: req.body.firmId } });
          created++;
        }
        if (openingStock > 0 && wh) {
          await tx.stockBalance.upsert({
            where: { warehouseId_productId: { warehouseId: wh.id, productId: prod.id } },
            update: { quantity: { increment: openingStock } },
            create: { firmId: req.body.firmId, branchId: wh.branchId, warehouseId: wh.id, productId: prod.id, quantity: openingStock },
          });
          await tx.stockMovement.create({
            data: {
              firmId: req.body.firmId,
              branchId: wh.branchId,
              warehouseId: wh.id,
              productId: prod.id,
              type: 'OPENING',
              quantity: openingStock,
              unitCost: data.purchasePrice,
              refType: 'CSV_IMPORT',
              createdBy: req.erpUser.id,
            },
          });
        }
      }
    });
    await logErpActivity(req, 'product.bulk_import', 'product', null, req.body.firmId);
    res.status(201).json({ ok: true, created, updated, total: req.body.rows.length });
  }),
);

products.put(
  '/:id',
  requireErpPerm('products', 'edit'),
  validate({ params: idParam, body: productBody.partial().omit({ firmId: true, openingStock: true, warehouseId: true }) }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.product.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Product not found');
    assertFirmAccess(req, existing.firmId);

    const { categoryName, brandName, imageUrl, customValues: _cv, ...data } = req.body;
    const savedImageUrl = imageUrl ? await storeImage(imageUrl, `tenants/${req.tenant.id}/products`) : imageUrl;
    const updated = await req.db.$transaction(async (tx) => {
      if (categoryName?.trim()) {
        const exCat = await tx.category.findFirst({
          where: { firmId: existing.firmId, name: { equals: categoryName.trim(), mode: 'insensitive' } },
        });
        const cat = exCat || (await tx.category.create({ data: { firmId: existing.firmId, name: categoryName.trim() } }));
        data.categoryId = cat.id;
      }
      if (brandName !== undefined) {
        if (brandName?.trim()) {
          const exBrand = await tx.brand.findFirst({
            where: { firmId: existing.firmId, name: { equals: brandName.trim(), mode: 'insensitive' } },
          });
          const br = exBrand || (await tx.brand.create({ data: { firmId: existing.firmId, name: brandName.trim() } }));
          data.brandId = br.id;
        } else {
          data.brandId = null;
        }
      }
      const p = await tx.product.update({ where: { id: existing.id }, data });
      if (savedImageUrl !== undefined) {
        await tx.productImage.deleteMany({ where: { productId: p.id } });
        if (savedImageUrl) await tx.productImage.create({ data: { productId: p.id, url: savedImageUrl } });
      }
      return p;
    });
    await logErpActivity(req, 'product.update', 'product', updated.id, existing.firmId);
    res.json(updated);
  }),
);

products.delete(
  '/:id',
  requireErpPerm('products', 'delete'),
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.product.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Product not found');
    assertFirmAccess(req, existing.firmId);
    await req.db.product.update({ where: { id: existing.id }, data: { isActive: false } });
    res.json({ ok: true });
  }),
);

// ------------------------------------------------------------------ customers
export const customers = Router();

customers.get(
  '/',
  requireErpPerm('customers', 'view'),
  validate({ query: listQuery.extend({ firmId: z.string().uuid().optional(), customerType: z.enum(['RETAIL', 'WHOLESALE']).optional() }) }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...firmScope(req, req.query.firmId),
      isActive: true,
      ...(req.query.customerType ? { customerType: req.query.customerType } : {}),
      ...(req.query.search
        ? { OR: [{ name: { contains: req.query.search, mode: 'insensitive' } }, { mobile: { contains: req.query.search } }] }
        : {}),
    };
    const [items, total] = await Promise.all([
      req.db.customer.findMany({ where, skip: p.skip, take: p.take, orderBy: { name: 'asc' } }),
      req.db.customer.count({ where }),
    ]);
    res.json(paged(items.map((c) => ({ ...c, openingBalance: Number(c.openingBalance), creditLimit: Number(c.creditLimit) })), total, p));
  }),
);

const partyBody = z.object({
  firmId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  mobile: z.string().max(20).nullable().optional(),
  email: z.string().email().nullable().optional(),
  gstin: z.string().max(20).nullable().optional(),
  address: z.string().max(400).nullable().optional(),
  openingBalance: z.coerce.number().default(0),
  creditLimit: z.coerce.number().default(0),
});

const customerBody = partyBody.extend({
  customerType: z.enum(['RETAIL', 'WHOLESALE']).default('RETAIL'),
});

customers.post(
  '/',
  requireErpPerm('customers', 'create'),
  validate({ body: customerBody }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    res.status(201).json(await req.db.customer.create({ data: req.body }));
  }),
);

customers.put(
  '/:id',
  requireErpPerm('customers', 'edit'),
  validate({ params: idParam, body: customerBody.partial().omit({ firmId: true }) }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.customer.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Customer not found');
    assertFirmAccess(req, existing.firmId);
    res.json(await req.db.customer.update({ where: { id: existing.id }, data: req.body }));
  }),
);

// ------------------------------------------------------------------ suppliers
export const suppliers = Router();

suppliers.get(
  '/',
  requireErpPerm('suppliers', 'view'),
  validate({ query: listQuery.extend({ firmId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const p = paging(req.query);
    const where = {
      ...firmScope(req, req.query.firmId),
      isActive: true,
      ...(req.query.search ? { name: { contains: req.query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      req.db.supplier.findMany({ where, skip: p.skip, take: p.take, orderBy: { name: 'asc' } }),
      req.db.supplier.count({ where }),
    ]);
    res.json(paged(items.map((s) => ({ ...s, openingBalance: Number(s.openingBalance), creditLimit: Number(s.creditLimit) })), total, p));
  }),
);

suppliers.post(
  '/',
  requireErpPerm('suppliers', 'create'),
  validate({ body: partyBody }),
  asyncHandler(async (req, res) => {
    assertFirmAccess(req, req.body.firmId);
    res.status(201).json(await req.db.supplier.create({ data: req.body }));
  }),
);

suppliers.put(
  '/:id',
  requireErpPerm('suppliers', 'edit'),
  validate({ params: idParam, body: partyBody.partial().omit({ firmId: true }) }),
  asyncHandler(async (req, res) => {
    const existing = await req.db.supplier.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Supplier not found');
    assertFirmAccess(req, existing.firmId);
    res.json(await req.db.supplier.update({ where: { id: existing.id }, data: req.body }));
  }),
);
