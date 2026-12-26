export function openApiSpec(config) {
  const bearer = [{ bearerAuth: [] }];
  return {
    openapi: '3.0.3',
    info: { title: `${config.APP_NAME} API`, version: '0.2.0' },
    servers: [{ url: config.APP_URL }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    paths: {
      '/api/v1/health': { get: { summary: 'API liveness', responses: { 200: { description: 'OK' } } } },
      '/api/v1/health/db': { get: { summary: 'PostgreSQL connectivity', responses: { 200: { description: 'Connected' } } } },
      '/api/v1/platform/auth/login': { post: { tags: ['Platform Auth'], summary: 'Super Admin login', responses: { 200: { description: 'Tokens + user' } } } },
      '/api/v1/platform/auth/refresh': { post: { tags: ['Platform Auth'], summary: 'Refresh access token', responses: { 200: { description: 'Rotated tokens' } } } },
      '/api/v1/platform/auth/logout': { post: { tags: ['Platform Auth'], security: bearer, summary: 'Logout', responses: { 200: { description: 'OK' } } } },
      '/api/v1/platform/auth/me': { get: { tags: ['Platform Auth'], security: bearer, summary: 'Current staff profile', responses: { 200: { description: 'User' } } } },
      '/api/v1/platform/dashboard': { get: { tags: ['Platform'], security: bearer, summary: 'Dashboard stats', responses: { 200: { description: 'Stats' } } } },
      '/api/v1/platform/tenants': {
        get: { tags: ['Customers'], security: bearer, summary: 'List customers', responses: { 200: { description: 'Paged list' } } },
        post: { tags: ['Customers'], security: bearer, summary: 'Create & provision customer', responses: { 201: { description: 'Created' } } },
      },
      '/api/v1/platform/tenants/{id}': {
        get: { tags: ['Customers'], security: bearer, summary: 'Customer details', responses: { 200: { description: 'Details' } } },
        put: { tags: ['Customers'], security: bearer, summary: 'Update customer', responses: { 200: { description: 'Updated' } } },
      },
      '/api/v1/platform/tenants/{id}/status': { patch: { tags: ['Customers'], security: bearer, summary: 'Update customer status', responses: { 200: { description: 'Updated' } } } },
      '/api/v1/platform/tenants/{id}/limits': { put: { tags: ['Customers'], security: bearer, summary: 'Update customer limits', responses: { 200: { description: 'Updated' } } } },
      '/api/v1/platform/tenants/{id}/features': { put: { tags: ['Customers'], security: bearer, summary: 'Update customer features', responses: { 200: { description: 'Updated' } } } },
      '/api/v1/platform/tenants/{id}/impersonate': { post: { tags: ['Customers'], security: bearer, summary: 'Audited support login', responses: { 200: { description: 'Short-lived tenant token' } } } },
      '/api/v1/platform/industries': { get: { tags: ['Catalog'], security: bearer, summary: 'List industries', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/modules': { get: { tags: ['Catalog'], security: bearer, summary: 'List modules', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/features': { get: { tags: ['Catalog'], security: bearer, summary: 'List features', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/staff': { get: { tags: ['Staff & Roles'], security: bearer, summary: 'List platform staff', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/roles': { get: { tags: ['Staff & Roles'], security: bearer, summary: 'List platform roles', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/databases': { get: { tags: ['Databases'], security: bearer, summary: 'List tenant databases', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/migrations': { get: { tags: ['Databases'], security: bearer, summary: 'Migration status across tenants', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/backups': { get: { tags: ['Databases'], security: bearer, summary: 'List backups', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/domains': { get: { tags: ['Domains'], security: bearer, summary: 'List domains', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/support': { get: { tags: ['Support'], security: bearer, summary: 'List support tickets', responses: { 200: { description: 'List' } } } },
      '/api/v1/platform/reports/{type}': { get: { tags: ['Reports'], security: bearer, summary: 'Platform report', responses: { 200: { description: 'Report rows' } } } },
      '/api/v1/platform/audit-logs': { get: { tags: ['Audit'], security: bearer, summary: 'Platform audit logs', responses: { 200: { description: 'Paged logs' } } } },
      '/api/v1/platform/settings': {
        get: { tags: ['Settings'], security: bearer, summary: 'Get system settings', responses: { 200: { description: 'Settings map' } } },
        put: { tags: ['Settings'], security: bearer, summary: 'Update system settings', responses: { 200: { description: 'OK' } } },
      },
    },
  };
}
