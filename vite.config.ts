import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin, type ViteDevServer, type PreviewServer } from 'vite';
import { createApiHandler } from './server.mjs';

interface ParsedYtItem {
  videoId: string;
  title: string;
  channelTitle: string;
  durationSec: number;
  isLive: boolean;
}

function parseClockDuration(label: string): number {
  const parts = label
    .trim()
    .split(':')
    .map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

function collectVideoRenderers(
  node: unknown,
  out: ParsedYtItem[],
  seen: Set<string>
): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) collectVideoRenderers(child, out, seen);
    return;
  }

  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    const vr = obj.videoRenderer as Record<string, unknown>;
    const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      const titleObj = vr.title as
        | { runs?: Array<{ text?: string }>; simpleText?: string }
        | undefined;
      const title =
        titleObj?.simpleText ??
        (titleObj?.runs ?? []).map((r) => r.text ?? '').join('') ??
        '';

      const ownerObj = vr.ownerText as
        | { runs?: Array<{ text?: string }>; simpleText?: string }
        | undefined;
      const channelTitle =
        ownerObj?.simpleText ??
        (ownerObj?.runs ?? []).map((r) => r.text ?? '').join('') ??
        '';

      const lengthObj = vr.lengthText as { simpleText?: string } | undefined;
      const durationSec = lengthObj?.simpleText
        ? parseClockDuration(lengthObj.simpleText)
        : 0;

      const badges = Array.isArray(vr.badges) ? vr.badges : [];
      const hasLiveBadge = badges.some((b) => {
        const meta = (b as { metadataBadgeRenderer?: { style?: string; label?: string } })
          ?.metadataBadgeRenderer;
        return (
          meta?.style === 'BADGE_STYLE_TYPE_LIVE_NOW' ||
          meta?.label?.toUpperCase() === 'LIVE'
        );
      });

      const overlays = Array.isArray(vr.thumbnailOverlays)
        ? vr.thumbnailOverlays
        : [];
      const hasLiveOverlay = overlays.some((ov) => {
        const st = (
          ov as { thumbnailOverlayTimeStatusRenderer?: { style?: string } }
        )?.thumbnailOverlayTimeStatusRenderer?.style;
        return st === 'LIVE';
      });

      const isLive = hasLiveBadge || hasLiveOverlay || durationSec === 0;

      if (title) {
        out.push({
          videoId,
          title,
          channelTitle,
          durationSec,
          isLive,
        });
      }
    }
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      collectVideoRenderers(val, out, seen);
    }
  }
}

async function handleYoutubeSearch(
  query: string,
  mode: string
): Promise<ParsedYtItem[]> {
  const params = new URLSearchParams({ search_query: query });
  if (mode === 'live') {
    params.set('sp', 'EgJAAQ==');
  } else if (mode === 'long') {
    params.set('sp', 'EgIYAg==');
  } else if (mode === 'medium') {
    params.set('sp', 'EgIYAw==');
  }

  const res = await fetch(
    `https://www.youtube.com/results?${params.toString()}`,
    {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    }
  );
  if (!res.ok) return [];
  const html = await res.text();
  const match = /var ytInitialData = (\{[\s\S]*?\});<\/script>/.exec(html);
  if (!match) return [];

  const data = JSON.parse(match[1]) as unknown;
  const items: ParsedYtItem[] = [];
  collectVideoRenderers(data, items, new Set());
  return items.slice(0, 20);
}

function attachYoutubeMiddleware(server: ViteDevServer | PreviewServer) {
  server.middlewares.use(async (req, res, next) => {
    const reqUrl = req.url ?? '';
    if (!reqUrl.startsWith('/api/yt-search')) {
      next();
      return;
    }

    try {
      const parsed = new URL(reqUrl, 'http://localhost');
      const q = (parsed.searchParams.get('q') ?? '').trim();
      const mode = (parsed.searchParams.get('mode') ?? 'regular').trim();
      if (!q) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ items: [] }));
        return;
      }

      const items = await handleYoutubeSearch(q, mode);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ items }));
    } catch {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ items: [] }));
    }
  });
}

function raytvYoutubeSearchPlugin(): Plugin {
  const handleApi = createApiHandler();
  return {
    name: 'raytv-youtube-search-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!(await handleApi(req, res))) next();
      });
      attachYoutubeMiddleware(server);
    },
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!(await handleApi(req, res))) next();
      });
      attachYoutubeMiddleware(server);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const name of [
    'RAYTV_ADMIN_PASSWORD',
    'RAYTV_SESSION_SECRET',
    'YOUTUBE_API_KEY',
    'TMDB_API_KEY',
    'RAYTV_DATA_DIR',
  ]) {
    if (!process.env[name] && env[name]) process.env[name] = env[name];
  }
  return {
    plugins: [react(), raytvYoutubeSearchPlugin()],
    test: {
      globals: true,
      environment: 'jsdom',
    },
  };
});
