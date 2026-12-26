import { describe, it, expect } from 'vitest';
import { INDUSTRIES, AppError } from './index.js';

describe('shared', () => {
  it('lists seven industries', () => expect(INDUSTRIES).toHaveLength(7));
  it('AppError carries status and code', () => {
    const e = new AppError(404, 'NOT_FOUND', 'x');
    expect(e.status).toBe(404);
    expect(e.code).toBe('NOT_FOUND');
  });
});
