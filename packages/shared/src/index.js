export const INDUSTRIES = [
  'MEDICAL',
  'KIRANA',
  'JEWELLERY',
  'MENS_WEAR',
  'FOOTWEAR',
  'HARDWARE',
  'ELECTRONICS',
];

export const TENANT_STATUS = ['PROVISIONING', 'ACTIVE', 'INACTIVE', 'BLOCKED', 'SUSPENDED'];

export const PERMISSION_ACTIONS = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'cancel',
  'print',
  'export',
];

export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const ERROR_CODES = {
  VALIDATION: 'VALIDATION_ERROR',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  INTERNAL: 'INTERNAL_ERROR',
};
