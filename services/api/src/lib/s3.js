import crypto from 'node:crypto';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { config } from '../config/index.js';

let client = null;

export function isS3Enabled() {
  return Boolean(config.S3_BUCKET && config.S3_ACCESS_KEY_ID && config.S3_SECRET_ACCESS_KEY);
}

function getClient() {
  if (!isS3Enabled()) return null;
  if (!client) {
    client = new S3Client({
      region: config.S3_REGION || 'ap-south-1',
      credentials: {
        accessKeyId: config.S3_ACCESS_KEY_ID,
        secretAccessKey: config.S3_SECRET_ACCESS_KEY,
      },
    });
  }
  return client;
}

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

/**
 * If `value` is a base64 data URL and S3 is configured, uploads it to S3 under `folder`
 * and returns the short media URL (`/api/v1/public/media/<key>` or `S3_PUBLIC_URL/<key>`).
 * Otherwise returns `value` unchanged.
 */
export async function storeImage(value, folder) {
  if (!value || typeof value !== 'string') return value ?? null;
  if (!value.startsWith('data:image/')) return value;
  const s3 = getClient();
  if (!s3) return value;

  const match = value.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return value;
  const contentType = match[1].toLowerCase();
  const ext = MIME_TO_EXT[contentType] || 'png';
  const buffer = Buffer.from(match[2], 'base64');
  const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
  const key = `${cleanFolder}/${crypto.randomUUID()}.${ext}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: config.S3_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );

  if (config.S3_PUBLIC_URL) {
    return `${config.S3_PUBLIC_URL.replace(/\/+$/, '')}/${key}`;
  }
  return `/api/v1/public/media/${key}`;
}

export async function getMediaObject(key) {
  const s3 = getClient();
  if (!s3 || !key) return null;
  const res = await s3.send(new GetObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
  return res;
}

export async function deleteS3Prefix(prefix) {
  const s3 = getClient();
  if (!s3 || !prefix) return;
  const cleanPrefix = prefix.replace(/^\/+/, '');
  let token;
  do {
    const listed = await s3.send(
      new ListObjectsV2Command({
        Bucket: config.S3_BUCKET,
        Prefix: cleanPrefix,
        ContinuationToken: token,
      }),
    );
    const keys = (listed.Contents || []).map((o) => ({ Key: o.Key }));
    if (keys.length > 0) {
      await s3.send(
        new DeleteObjectsCommand({
          Bucket: config.S3_BUCKET,
          Delete: { Objects: keys, Quiet: true },
        }),
      );
    }
    token = listed.IsTruncated ? listed.NextContinuationToken : undefined;
  } while (token);
}
