import { AppError, ERROR_CODES } from '@scotbridge/shared';

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** validate({ body, query, params }) with Zod schemas; replaces req.* with parsed values. */
export const validate = (schemas) => (req, _res, next) => {
  for (const key of ['params', 'query', 'body']) {
    if (!schemas[key]) continue;
    const r = schemas[key].safeParse(req[key]);
    if (!r.success) {
      return next(
        new AppError(
          400,
          ERROR_CODES.VALIDATION,
          'Validation failed',
          r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        ),
      );
    }
    Object.defineProperty(req, key, { value: r.data, writable: true, configurable: true });
  }
  next();
};

export function paging(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export const paged = (items, total, { page, pageSize }) => ({
  items,
  total,
  page,
  pageSize,
  pages: Math.ceil(total / pageSize),
});
