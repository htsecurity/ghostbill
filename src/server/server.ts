import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import type { App } from '../core/app.ts';
import { configSchema } from '../core/config.ts';

const MAX_BODY_BYTES = 16 * 1024;
/** Repeated dashboard polls within this window reuse the last scan. */
const REFRESH_MIN_AGE_MS = 5000;
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

function hostname(value: string | undefined): string | null {
  if (value === undefined) return null;
  try {
    return new URL(`http://${value}`).hostname;
  } catch {
    return null;
  }
}

/** Blocks DNS-rebinding and cross-site requests: only pages served from localhost may talk to the API. */
function isLocalRequest(req: IncomingMessage): boolean {
  const host = hostname(req.headers.host);
  if (host === null || !LOCAL_HOSTS.has(host)) return false;
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  try {
    return LOCAL_HOSTS.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > MAX_BODY_BYTES) throw new Error('Request body too large');
    chunks.push(buf);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}

async function serveStatic(res: ServerResponse, webDir: string, urlPath: string): Promise<void> {
  const relative = normalize(decodeURIComponent(urlPath)).replace(/^([/\\])+/, '');
  let file = join(webDir, relative);
  if (!file.startsWith(webDir + sep) && file !== webDir) {
    send(res, 403, { error: 'Forbidden' });
    return;
  }
  try {
    if (!(await stat(file)).isFile()) file = join(webDir, 'index.html');
  } catch {
    file = join(webDir, 'index.html');
  }
  try {
    const body = await readFile(file);
    const isAsset = file.includes(`${sep}assets${sep}`);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Dashboard not built. Run `pnpm build`, or use `pnpm dev` and open http://localhost:5173');
  }
}

async function handleApi(app: App, req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const route = `${req.method ?? 'GET'} ${url.pathname}`;
  switch (route) {
    case 'GET /api/status':
      send(res, 200, app.status());
      return;
    case 'GET /api/report': {
      const wantsFresh = url.searchParams.get('refresh') === '1';
      const current = app.report();
      if (current === null || wantsFresh) {
        const pending = app.refresh(REFRESH_MIN_AGE_MS);
        if (current === null) {
          void pending.catch(() => undefined);
          send(res, 202, app.status());
          return;
        }
        send(res, 200, await pending);
        return;
      }
      send(res, 200, current);
      return;
    }
    case 'GET /api/config':
      send(res, 200, await app.config());
      return;
    case 'PUT /api/config': {
      if (!(req.headers['content-type'] ?? '').startsWith('application/json')) {
        send(res, 415, { error: 'Expected application/json' });
        return;
      }
      let body: unknown;
      try {
        body = await readBody(req);
      } catch (error) {
        send(res, 400, { error: error instanceof Error ? error.message : 'Invalid JSON' });
        return;
      }
      const parsed = configSchema.safeParse(body);
      if (!parsed.success) {
        send(res, 400, { error: 'Invalid settings', issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
        return;
      }
      send(res, 200, await app.saveConfig(parsed.data));
      return;
    }
    default:
      send(res, 404, { error: 'Not found' });
  }
}

export function createDashboardServer(app: App, webDir: string): Server {
  return createServer((req, res) => {
    if (!isLocalRequest(req)) {
      send(res, 403, { error: 'ghostbill only answers requests from localhost' });
      return;
    }
    const url = new URL(req.url ?? '/', 'http://localhost');
    const work = url.pathname.startsWith('/api/') ? handleApi(app, req, res, url) : serveStatic(res, webDir, url.pathname);
    work.catch((error: unknown) => {
      console.error('ghostbill:', error);
      if (!res.headersSent) send(res, 500, { error: error instanceof Error ? error.message : 'Internal error' });
      else res.end();
    });
  });
}

export function listen(server: Server, port: number, attempts = 20): Promise<number> {
  return new Promise((resolve, reject) => {
    const tryPort = (p: number, left: number): void => {
      const onError = (error: NodeJS.ErrnoException): void => {
        server.off('listening', onListening);
        if (error.code === 'EADDRINUSE' && left > 0) tryPort(p + 1, left - 1);
        else reject(error);
      };
      const onListening = (): void => {
        server.off('error', onError);
        resolve(p);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(p, '127.0.0.1');
    };
    tryPort(port, attempts);
  });
}
