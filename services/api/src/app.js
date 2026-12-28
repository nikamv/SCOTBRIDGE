import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { AppError, ERROR_CODES } from '@scotbridge/shared';
import { logger } from './logger.js';
import { openApiSpec } from './openapi.js';
import platformRouter from './modules/platform/index.js';
import publicRouter from './modules/platform/public.routes.js';
import tenantRouter from './modules/tenant/index.js';

export function createApp({ config, checkDb }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: [config.SUPER_ADMIN_URL, config.ERP_WEB_URL, process.env.WEBSITE_URL || 'http://localhost:5175'], credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use(pinoHttp({ logger }));

  app.get('/api/v1/health', (_req, res) => {
    res.json({ status: 'ok', app: config.APP_NAME, env: config.APP_ENV, time: new Date().toISOString() });
  });

  app.get('/api/v1/health/db', async (_req, res) => {
    const result = await checkDb(config);
    res.status(result.ok ? 200 : 503).json({ status: result.ok ? 'ok' : 'unavailable', ...result });
  });

  app.use('/api/v1/public', publicRouter);
  app.use('/api/v1/platform', platformRouter);
  app.use('/api/v1', tenantRouter);

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec(config)));

  app.use((req, _res, next) =>
    next(new AppError(404, ERROR_CODES.NOT_FOUND, `Route ${req.method} ${req.path} not found`)),
  );

  app.use((err, req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) req.log.error({ err }, 'unhandled error');
    res.status(status).json({
      error: {
        code: err.code || ERROR_CODES.INTERNAL,
        message: status >= 500 ? 'Internal server error' : err.message,
        details: err.details,
      },
    });
  });

  return app;
}
