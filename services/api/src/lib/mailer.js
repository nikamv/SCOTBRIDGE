import nodemailer from 'nodemailer';
import { config } from '../config/index.js';
import { logger } from '../logger.js';

let transporter;

function getTransporter() {
  if (config.NODE_ENV === 'test') return null;
  if (!config.SMTP_HOST || !config.SMTP_USER || !config.SMTP_PASSWORD) return null;
  if (config.SMTP_PASSWORD === 'REPLACE_WITH_YOUR_GMAIL_APP_PASSWORD') return null;
  transporter ??= nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT || 587,
    secure: Number(config.SMTP_PORT) === 465,
    auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
  });
  return transporter;
}

export async function sendPlatformEmail({ to, subject, text, html }) {
  if (config.NODE_ENV === 'test') {
    return { sent: false, skipped: true, error: 'Skipped in test mode' };
  }
  if (config.SMTP_PASSWORD === 'REPLACE_WITH_YOUR_GMAIL_APP_PASSWORD') {
    const msg = 'SMTP_PASSWORD is still set to placeholder. Update .env with your Gmail App Password.';
    logger.warn({ to, subject }, msg);
    return { sent: false, skipped: true, error: msg };
  }
  const tx = getTransporter();
  if (!tx) {
    const msg = 'SMTP not configured on server (missing SMTP_HOST, SMTP_USER, or SMTP_PASSWORD).';
    logger.info({ to, subject }, msg);
    return { sent: false, skipped: true, error: msg };
  }
  try {
    const info = await tx.sendMail({
      from: `"${config.SMTP_FROM_NAME || config.APP_NAME}" <${config.SMTP_FROM_EMAIL || config.SMTP_USER}>`,
      to,
      subject,
      text,
      html,
    });
    logger.info({ to, messageId: info.messageId }, 'platform email sent');
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    logger.error({ err: err.message, to }, 'platform email failed');
    return { sent: false, error: err.message };
  }
}

export async function sendCustomerCredentialsEmail({ to, ownerName, businessName, loginUrl, password, isReset = false }) {
  const subject = isReset
    ? `${config.APP_NAME} – Your ERP Password Has Been Updated`
    : `Welcome to ${config.APP_NAME} – Your ERP Login Credentials`;

  const text = [
    `Hello ${ownerName},`,
    '',
    isReset
      ? `Your password for ${businessName} has been updated by the platform administrator.`
      : `Your ${businessName} ERP workspace is ready!`,
    '',
    `Login URL: ${loginUrl}`,
    `Login ID (Email): ${to}`,
    `Password: ${password}`,
    '',
    'Please sign in and change your password after your first login.',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #1e3a8a; margin-top: 0;">SCOTBRIDGE ERP</h2>
      <p>Hello <strong>${ownerName}</strong>,</p>
      <p>${isReset ? `Your password for <strong>${businessName}</strong> has been updated.` : `Your <strong>${businessName}</strong> ERP workspace has been provisioned and is ready to use.`}</p>
      <div style="background: #f8fafc; padding: 14px; border-radius: 6px; margin: 16px 0; font-size: 14px;">
        <div><strong>Login URL:</strong> <a href="${loginUrl}">${loginUrl}</a></div>
        <div style="margin-top: 6px;"><strong>Login ID (Email):</strong> ${to}</div>
        <div style="margin-top: 6px;"><strong>Password:</strong> <code>${password}</code></div>
      </div>
      <p style="font-size: 12px; color: #64748b;">Please keep these credentials safe and update your password from Settings after logging in.</p>
    </div>
  `;

  return sendPlatformEmail({ to, subject, text, html });
}
