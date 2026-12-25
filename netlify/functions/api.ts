import serverless from 'serverless-http';
import type { IncomingMessage } from 'http';
import { createAdwafaApp } from '../../server/app.ts';

// Ensure serverless runtime guards activate even if invoked by local test harnesses
if (!process.env.NETLIFY && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  process.env.NETLIFY = 'true';
}

const app = createAdwafaApp();

const FN_PREFIX = '/.netlify/functions/api';

function normalizeEventPath(rawPath: string | undefined): string {
  let p = rawPath || '/';
  if (p.startsWith(FN_PREFIX)) {
    p = p.slice(FN_PREFIX.length) || '/';
  }
  if (p.startsWith('/api/api/')) {
    p = p.slice('/api'.length);
  }
  if (p === '/health' || p === '/health/') {
    return '/health';
  }
  if (!p.startsWith('/api/') && p !== '/api' && !p.startsWith('/uploads/')) {
    return `/api${p.startsWith('/') ? p : `/${p}`}`;
  }
  return p;
}

const serverlessHandler = serverless(app, {
  binary: [
    'image/*',
    'video/*',
    'application/octet-stream',
    'multipart/form-data',
  ],
  request(request: IncomingMessage & { rawBody?: Buffer }, event: { body?: string | null; isBase64Encoded?: boolean }) {
    if (event && typeof event.body === 'string') {
      request.rawBody = Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf-8');
    }
  },
});

export interface NetlifyEvent {
  path?: string;
  rawPath?: string;
  rawUrl?: string;
  httpMethod?: string;
  headers: Record<string, string | undefined>;
  multiValueHeaders?: Record<string, string[]>;
  queryStringParameters?: Record<string, string | undefined> | null;
  multiValueQueryStringParameters?: Record<string, string[]> | null;
  body?: string | null;
  isBase64Encoded?: boolean;
}

export interface NetlifyContext {
  callbackWaitsForEmptyEventLoop?: boolean;
  [key: string]: unknown;
}

export async function handler(event: NetlifyEvent, context: NetlifyContext) {
  if (context) {
    context.callbackWaitsForEmptyEventLoop = false;
  }

  const normalizedPath = normalizeEventPath(event.path || event.rawPath);
  const patchedEvent: NetlifyEvent = {
    ...event,
    path: normalizedPath,
  };
  if (patchedEvent.rawPath !== undefined) {
    patchedEvent.rawPath = normalizedPath;
  }

  if (patchedEvent.rawUrl) {
    try {
      const parsed = new URL(patchedEvent.rawUrl);
      parsed.pathname = normalizedPath;
      patchedEvent.rawUrl = parsed.toString();
    } catch {
      // Leave rawUrl unchanged if malformed
    }
  }

  try {
    return await serverlessHandler(patchedEvent, context);
  } catch (err) {
    console.error('Netlify function error:', err instanceof Error ? err.message : err);
    return {
      statusCode: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({ error: 'ADWAFA API encountered an unexpected error. Please retry shortly.' }),
    };
  }
}
