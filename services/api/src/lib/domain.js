import { config } from '../config/index.js';

export function defaultMainDomain() {
  try {
    const host = new URL(config.ERP_WEB_URL).hostname;
    if (host && host !== 'localhost' && !host.endsWith('.local') && !/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      return host;
    }
  } catch {
    // ignore invalid URL
  }
  return config.NODE_ENV === 'production' ? 'scottbridge.in' : 'scotbridge.local';
}

export async function getMainDomain(platform) {
  const setting = await platform.systemSetting.findUnique({ where: { key: 'mainDomain' } });
  const configured = setting?.value?.domain;
  if (configured && !(config.NODE_ENV === 'production' && configured === 'scotbridge.local')) {
    return configured;
  }
  return defaultMainDomain();
}
