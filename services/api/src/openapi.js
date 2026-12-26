export function openApiSpec(config) {
  return {
    openapi: '3.0.3',
    info: { title: `${config.APP_NAME} API`, version: '0.1.0' },
    servers: [{ url: config.APP_URL }],
    paths: {
      '/api/v1/health': { get: { summary: 'API liveness', responses: { 200: { description: 'OK' } } } },
      '/api/v1/health/db': {
        get: {
          summary: 'PostgreSQL connectivity',
          responses: { 200: { description: 'Connected' }, 503: { description: 'Unavailable' } },
        },
      },
    },
  };
}
