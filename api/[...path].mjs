import { createApiHandler } from '../server.mjs';

const handleApi = createApiHandler({
  requireBlobStorage: true,
});

export default async function handler(req, res) {
  const pathname = new URL(req.url || '/', 'https://raytv.invalid').pathname;
  if (pathname === '/api/yt-search') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ items: [] }));
    return;
  }
  await handleApi(req, res);
}
