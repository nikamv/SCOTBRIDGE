import { Router } from 'express';
import { z } from 'zod';
import { encryptSecret, decryptSecret } from '@scotbridge/database';
import { config } from '../../config/index.js';
import { asyncHandler, validate } from '../../lib/http.js';
import { requireErpPerm } from '../../middleware/tenantAuth.js';
import { logger } from '../../logger.js';

const router = Router();

router.get(
  '/settings',
  requireErpPerm('communication', 'view'),
  asyncHandler(async (req, res) => {
    const rows = await req.db.communicationSetting.findMany();
    res.json(
      rows.map((r) => {
        let masked = {};
        if (r.configEnc) {
          try {
            const parsed = JSON.parse(decryptSecret(r.configEnc, config.ENCRYPTION_KEY));
            masked = Object.fromEntries(
              Object.entries(parsed).map(([k, v]) => [k, /pass|secret|token|key/i.test(k) && v ? '••••••••' : v]),
            );
          } catch {
            masked = {};
          }
        }
        return { id: r.id, channel: r.channel, provider: r.provider, enabled: r.enabled, config: masked };
      }),
    );
  }),
);

router.put(
  '/settings/:channel',
  requireErpPerm('communication', 'edit'),
  validate({
    params: z.object({ channel: z.enum(['SMS', 'SMTP', 'WHATSAPP']) }),
    body: z.object({ provider: z.string().max(60).optional(), enabled: z.boolean(), config: z.record(z.string(), z.any()).default({}) }),
  }),
  asyncHandler(async (req, res) => {
    const configEnc = encryptSecret(JSON.stringify(req.body.config), config.ENCRYPTION_KEY);
    const saved = await req.db.communicationSetting.upsert({
      where: { channel: req.params.channel },
      update: { provider: req.body.provider, enabled: req.body.enabled, configEnc },
      create: { channel: req.params.channel, provider: req.body.provider, enabled: req.body.enabled, configEnc },
    });
    res.json({ id: saved.id, channel: saved.channel, provider: saved.provider, enabled: saved.enabled });
  }),
);

router.post(
  '/send',
  requireErpPerm('communication', 'create'),
  validate({
    body: z.object({
      channel: z.enum(['SMS', 'SMTP', 'WHATSAPP']),
      recipient: z.string().min(3),
      template: z.string().optional(),
      subject: z.string().optional(),
      message: z.string().min(1),
      refType: z.string().optional(),
      refId: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const setting = await req.db.communicationSetting.findUnique({ where: { channel: req.body.channel } });
    let status = 'SENT_MOCK';
    let response = { provider: setting?.provider || 'mock', note: 'Delivered via local mock adapter' };

    if (setting && !setting.enabled) {
      status = 'FAILED';
      response = { error: `${req.body.channel} is disabled in settings` };
    } else {
      logger.info({ channel: req.body.channel, recipient: req.body.recipient }, 'communication dispatched');
    }

    const log = await req.db.communicationLog.create({
      data: {
        channel: req.body.channel,
        recipient: req.body.recipient,
        template: req.body.template,
        status,
        response,
        refType: req.body.refType,
        refId: req.body.refId,
      },
    });
    res.status(status === 'FAILED' ? 422 : 200).json(log);
  }),
);

router.get(
  '/logs',
  requireErpPerm('communication', 'view'),
  asyncHandler(async (req, res) => {
    res.json(await req.db.communicationLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }));
  }),
);

export default router;
