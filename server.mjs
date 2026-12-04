import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { get, put } from '@vercel/blob';

const CHANNEL_IDS = [
  'ray-prime',
  'ray-toons',
  'solar-plex',
  'ray-action',
  'ray-holiday',
];
const SESSION_COOKIE = 'raytv_admin';
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const DEFAULT_DATA_DIR = resolve(process.cwd(), 'data');

function defaultProgramme() {
  return Object.fromEntries(
    CHANNEL_IDS.map((id) => [
      id,
      {
        mode: 'auto',
        customQueue: [],
        disabledShows: [],
        extraShows: [],
        shuffleNonce: 0,
        manualOffsetSec: 0,
      },
    ])
  );
}

function json(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(JSON.stringify(body));
}

function parseCookies(header = '') {
  return Object.fromEntries(
    header
      .split(';')
      .map((part) => part.trim().split(/=(.*)/s, 2))
      .filter(([name, value]) => name && value !== undefined)
      .map(([name, value]) => [name, decodeURIComponent(value)])
  );
}

function validProgramme(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return CHANNEL_IDS.every((id) => {
    const config = value[id];
    return (
      config &&
      typeof config === 'object' &&
      (config.mode === 'auto' || config.mode === 'custom') &&
      Array.isArray(config.customQueue) &&
      config.customQueue.length <= 1000 &&
      Array.isArray(config.disabledShows) &&
      config.disabledShows.length <= 1000 &&
      Array.isArray(config.extraShows) &&
      config.extraShows.length <= 1000 &&
      Number.isFinite(config.shuffleNonce) &&
      Number.isFinite(config.manualOffsetSec)
    );
  });
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin || !host) return false;
  try {
    const originUrl = new URL(origin);
    const forwardedProto = req.headers['x-forwarded-proto']?.split(',')[0]?.trim();
    const expectedProtocol = forwardedProto
      ? `${forwardedProto}:`
      : req.socket.encrypted
        ? 'https:'
        : 'http:';
    return originUrl.host === host && originUrl.protocol === expectedProtocol;
  } catch {
    return false;
  }
}

function safeEqual(left, right) {
  const leftHash = createHash('sha256').update(left).digest();
  const rightHash = createHash('sha256').update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

function limited(requests, key, limit, windowMs) {
  const now = Date.now();
  if (requests.size > 5000) {
    for (const [requestKey, record] of requests) {
      if (now - record.start >= windowMs) requests.delete(requestKey);
    }
  }
  const previous = requests.get(key);
  if (!previous || now - previous.start >= windowMs) {
    requests.set(key, { start: now, count: 1 });
    return true;
  }
  previous.count += 1;
  return previous.count <= limit;
}

async function readBody(req, maxBytes = 1_000_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Request body too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function createFileDataStore(dataDir) {
  return {
    async read(filename) {
      try {
        return JSON.parse(await readFile(join(dataDir, filename), 'utf8'));
      } catch (error) {
        if (error?.code === 'ENOENT') return null;
        throw error;
      }
    },
    async write(filename, value) {
      await mkdir(dataDir, { recursive: true });
      const filePath = join(dataDir, filename);
      const tempPath = `${filePath}.${randomBytes(8).toString('hex')}.tmp`;
      await writeFile(tempPath, JSON.stringify(value), { mode: 0o600 });
      await rename(tempPath, filePath);
    },
  };
}

function createBlobDataStore() {
  return {
    async read(filename) {
      const blob = await get(`raytv/${filename}`, { access: 'private' });
      if (!blob) return null;
      return JSON.parse(await new Response(blob.stream).text());
    },
    async write(filename, value) {
      await put(`raytv/${filename}`, JSON.stringify(value), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
      });
    },
  };
}

export function createApiHandler({
  requireProductionSecrets = false,
  requireBlobStorage = false,
  storage,
} = {}) {
  const dataDir = resolve(process.env.RAYTV_DATA_DIR || DEFAULT_DATA_DIR);
  const dataStore =
    storage ??
    (process.env.BLOB_READ_WRITE_TOKEN
      ? createBlobDataStore()
      : createFileDataStore(dataDir));
  const adminPassword = process.env.RAYTV_ADMIN_PASSWORD || '';
  const sessionSecret =
    process.env.RAYTV_SESSION_SECRET ||
    (process.env.NODE_ENV === 'production' ? '' : randomBytes(32).toString('hex'));
  const youtubeApiKey = process.env.YOUTUBE_API_KEY || '';
  const tmdbApiKey = process.env.TMDB_API_KEY || '';
  const loginAttempts = new Map();
  const apiRequests = new Map();

  if (requireProductionSecrets && (!adminPassword || !sessionSecret)) {
    throw new Error('Set RAYTV_ADMIN_PASSWORD and RAYTV_SESSION_SECRET in production.');
  }
  if (requireBlobStorage && !process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('Connect a Vercel Blob store before deploying RayTV.');
  }

  function signSession(expiresAt) {
    const payload = String(expiresAt);
    const signature = createHmac('sha256', sessionSecret)
      .update(payload)
      .digest('base64url');
    return `${payload}.${signature}`;
  }

  function isAdmin(req) {
    if (!sessionSecret) return false;
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (!token) return false;
    const [expiresAt, signature] = token.split('.');
    if (!expiresAt || !signature || Number(expiresAt) <= Date.now()) return false;
    const expected = signSession(Number(expiresAt)).split('.')[1];
    return safeEqual(signature, expected);
  }

  function cookie(value, maxAge) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
  }

  async function loadProgramme() {
    const saved = await dataStore.read('programme.json');
    return validProgramme(saved) ? saved : defaultProgramme();
  }

  async function loadDiscovery() {
    const saved = await dataStore.read('discovery.json');
    return saved &&
        saved.byShow &&
        !Array.isArray(saved.byShow) &&
        saved.playlistByChannel &&
        !Array.isArray(saved.playlistByChannel)
      ? saved
      : { byShow: {}, playlistByChannel: {} };
  }

  async function proxyYoutube(req, url, res) {
    if (!youtubeApiKey) return json(res, 503, { error: 'YouTube API is not configured.' });
    const ip = req.socket.remoteAddress || 'unknown';
    if (!limited(apiRequests, `youtube:${ip}`, 120, 60_000)) {
      return json(res, 429, { error: 'Too many YouTube requests. Try again shortly.' });
    }

    const incoming = url.searchParams;
    const endpoint = incoming.get('endpoint');
    const allowed = {
      search: ['part', 'type', 'videoEmbeddable', 'maxResults', 'q', 'eventType', 'videoDuration'],
      videos: ['part', 'id'],
      playlistItems: ['part', 'playlistId', 'maxResults'],
    };
    if (!Object.hasOwn(allowed, endpoint)) {
      return json(res, 400, { error: 'Unsupported YouTube API endpoint.' });
    }

    const params = new URLSearchParams();
    for (const name of allowed[endpoint]) {
      const value = incoming.get(name);
      if (value) params.set(name, value);
    }
    if (
      (params.has('q') && params.get('q').length > 200) ||
      (params.has('playlistId') && params.get('playlistId').length > 128) ||
      (params.has('id') && params.get('id').length > 600) ||
      (params.has('maxResults') &&
        (!/^\d+$/.test(params.get('maxResults')) ||
          Number(params.get('maxResults')) < 1 ||
          Number(params.get('maxResults')) > 50))
    ) {
      return json(res, 400, { error: 'Invalid YouTube API parameters.' });
    }

    params.set('key', youtubeApiKey);
    const upstream = await fetch(
      `https://www.googleapis.com/youtube/v3/${endpoint}?${params.toString()}`
    );
    const data = await upstream.json();
    return json(res, upstream.status, data);
  }

  async function proxyTmdb(url, res) {
    if (!tmdbApiKey) return json(res, 503, { error: 'TMDB API is not configured.' });
    const ip = res.socket.remoteAddress || 'unknown';
    if (!limited(apiRequests, `tmdb:${ip}`, 120, 60_000)) {
      return json(res, 429, { error: 'Too many metadata requests. Try again shortly.' });
    }
    const path = url.searchParams.get('path') || '';
    if (
      !/^\/(?:tv|movie)\/\d+(?:\/season\/\d+\/episode\/\d+)?$/.test(path) &&
      !/^\/search\/(?:tv|movie)$/.test(path)
    ) {
      return json(res, 400, { error: 'Unsupported TMDB API path.' });
    }
    const params = new URLSearchParams(url.searchParams);
    params.delete('path');
    const headers = { Accept: 'application/json' };
    if (tmdbApiKey.startsWith('eyJ') || tmdbApiKey.length > 60) {
      headers.Authorization = `Bearer ${tmdbApiKey}`;
    } else {
      params.set('api_key', tmdbApiKey);
    }
    const target = new URL(`https://api.themoviedb.org/3${path}`);
    target.search = params.toString();
    const upstream = await fetch(target, { headers });
    const data = await upstream.json();
    return json(res, upstream.status, data);
  }

  return async function handleApi(req, res) {
    const url = new URL(req.url || '/', 'http://localhost');
    if (!url.pathname.startsWith('/api/')) return false;
    if (url.pathname === '/api/yt-search') return false;

    try {
      if (req.method === 'GET' && url.pathname === '/api/admin/session') {
        json(res, 200, { authenticated: isAdmin(req) });
      } else if (req.method === 'GET' && url.pathname === '/api/status') {
        json(res, 200, {
          youtubeConfigured: Boolean(youtubeApiKey),
          tmdbConfigured: Boolean(tmdbApiKey),
        });
      } else if (req.method === 'GET' && url.pathname === '/api/programme') {
        json(res, 200, await loadProgramme());
      } else if (req.method === 'GET' && url.pathname === '/api/discovery') {
        json(res, 200, await loadDiscovery());
      } else if (req.method === 'POST' && url.pathname === '/api/admin/login') {
        if (!isSameOrigin(req)) return json(res, 403, { error: 'Request origin rejected.' });
        if (!adminPassword || !sessionSecret) {
          return json(res, 503, { error: 'Administrator sign-in is not configured.' });
        }
        const address = req.socket.remoteAddress || 'unknown';
        if (!limited(loginAttempts, address, 8, 15 * 60_000)) {
          return json(res, 429, { error: 'Too many sign-in attempts. Try again later.' });
        }
        const body = await readBody(req, 4096);
        if (!adminPassword || typeof body.password !== 'string' || !safeEqual(body.password, adminPassword)) {
          return json(res, 401, { error: 'Incorrect password.' });
        }
        const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;
        json(
          res,
          200,
          { authenticated: true },
          { 'Set-Cookie': cookie(signSession(expiresAt), SESSION_TTL_SECONDS) }
        );
      } else if (req.method === 'POST' && url.pathname === '/api/admin/logout') {
        if (!isSameOrigin(req)) return json(res, 403, { error: 'Request origin rejected.' });
        json(res, 200, { authenticated: false }, { 'Set-Cookie': cookie('', 0) });
      } else if (req.method === 'PUT' && url.pathname === '/api/programme') {
        if (!isSameOrigin(req)) return json(res, 403, { error: 'Request origin rejected.' });
        if (!isAdmin(req)) return json(res, 401, { error: 'Sign in required.' });
        const programme = await readBody(req);
        if (!validProgramme(programme)) {
          return json(res, 400, { error: 'Invalid programme configuration.' });
        }
        await dataStore.write('programme.json', programme);
        json(res, 200, { saved: true });
      } else if (req.method === 'PUT' && url.pathname === '/api/discovery') {
        if (!isSameOrigin(req)) return json(res, 403, { error: 'Request origin rejected.' });
        if (!isAdmin(req)) return json(res, 401, { error: 'Sign in required.' });
        const discovery = await readBody(req, 10_000_000);
        if (
          !discovery ||
          !discovery.byShow ||
          typeof discovery.byShow !== 'object' ||
          Array.isArray(discovery.byShow) ||
          !discovery.playlistByChannel ||
          typeof discovery.playlistByChannel !== 'object' ||
          Array.isArray(discovery.playlistByChannel) ||
          Object.keys(discovery.byShow).length > 500 ||
          Object.values(discovery.byShow).some((items) => !Array.isArray(items)) ||
          Object.values(discovery.playlistByChannel).some((items) => !Array.isArray(items))
        ) {
          return json(res, 400, { error: 'Invalid discovery data.' });
        }
        await dataStore.write('discovery.json', discovery);
        json(res, 200, { saved: true });
      } else if (req.method === 'GET' && url.pathname === '/api/youtube') {
        if (!isAdmin(req)) return json(res, 401, { error: 'Sign in required.' });
        await proxyYoutube(req, url, res);
      } else if (req.method === 'GET' && url.pathname === '/api/tmdb') {
        await proxyTmdb(url, res);
      } else {
        json(res, 404, { error: 'Not found.' });
      }
    } catch {
      if (!res.headersSent) json(res, 500, { error: 'The request could not be completed.' });
      else res.end();
    }
    return true;
  };
}

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const handleApi = createApiHandler({ requireProductionSecrets: true });
  const distDir = resolve(process.env.RAYTV_DIST_DIR || 'dist');
  createServer(async (req, res) => {
    if (await handleApi(req, res)) return;
    if (new URL(req.url || '/', 'http://localhost').pathname === '/api/yt-search') {
      json(res, 200, { items: [] });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      json(res, 405, { error: 'Method not allowed.' });
      return;
    }
    let requestedPath;
    try {
      requestedPath = decodeURIComponent(
        new URL(req.url || '/', 'http://localhost').pathname
      );
    } catch {
      json(res, 400, { error: 'Invalid path.' });
      return;
    }
    let filePath =
      requestedPath === '/'
        ? join(distDir, 'index.html')
        : resolve(distDir, `.${requestedPath}`);
    if (!filePath.startsWith(`${distDir}${sep}`) && filePath !== distDir) {
      json(res, 400, { error: 'Invalid path.' });
      return;
    }
    try {
      let contents;
      try {
        contents = await readFile(filePath);
      } catch {
        filePath = join(distDir, 'index.html');
        contents = await readFile(filePath);
      }
      res.writeHead(200, {
        'Content-Type': mimeTypes[extname(filePath)] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : contents);
    } catch {
      if (res.headersSent) {
        if (!res.writableEnded) res.end();
      } else {
        json(res, 500, { error: 'Site files are unavailable. Run the production build first.' });
      }
    }
  }).listen(Number(process.env.PORT || 4173));
}
