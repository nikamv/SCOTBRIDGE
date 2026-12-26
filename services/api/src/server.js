import { config } from './config/index.js';
import { createApp } from './app.js';
import { checkPostgres } from './db-check.js';
import { logger } from './logger.js';

const app = createApp({ config, checkDb: checkPostgres });
app.listen(config.APP_PORT, () => {
  logger.info(`${config.APP_NAME} API listening on ${config.APP_URL} (docs: ${config.APP_URL}/api-docs)`);
});
