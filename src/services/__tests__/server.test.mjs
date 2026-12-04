import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiHandler } from '../../../server.mjs';

describe('server authorization', () => {
  let server;
  let baseUrl;
  let dataDir;
  const previousEnvironment = {};

  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'raytv-test-'));
    for (const name of [
      'RAYTV_DATA_DIR',
      'RAYTV_ADMIN_PASSWORD',
      'RAYTV_SESSION_SECRET',
      'BLOB_READ_WRITE_TOKEN',
      'YOUTUBE_API_KEY',
      'NODE_ENV',
    ]) {
      previousEnvironment[name] = process.env[name];
    }
    process.env.RAYTV_DATA_DIR = dataDir;
    process.env.RAYTV_ADMIN_PASSWORD = 'owner-password-for-test';
    process.env.RAYTV_SESSION_SECRET = 'test-session-signing-secret';
    process.env.YOUTUBE_API_KEY = 'test-youtube-secret';
    delete process.env.NODE_ENV;
    delete process.env.BLOB_READ_WRITE_TOKEN;

    server = createServer(async (req, res) => {
      await createApiHandler()(req, res);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterEach(async () => {
    server.close();
    await once(server, 'close');
    await rm(dataDir, { recursive: true, force: true });
    for (const [name, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
      delete previousEnvironment[name];
    }
  });

  it('allows programme reads but rejects unsigned changes', async () => {
    const programme = await fetch(`${baseUrl}/api/programme`).then((res) =>
      res.json()
    );
    programme['ray-prime'].mode = 'custom';

    const response = await fetch(`${baseUrl}/api/programme`, {
      method: 'PUT',
      headers: {
        Origin: baseUrl,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(programme),
    });
    expect(response.status).toBe(401);
  });

  it('persists programme changes only with an authenticated admin cookie', async () => {
    const login = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: 'owner-password-for-test' }),
    });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie').split(';', 1)[0];

    const programme = await fetch(`${baseUrl}/api/programme`).then((res) =>
      res.json()
    );
    programme['ray-prime'].mode = 'custom';
    programme['ray-prime'].customQueue = [{ id: 'public-item' }];
    const save = await fetch(`${baseUrl}/api/programme`, {
      method: 'PUT',
      headers: {
        Origin: baseUrl,
        Cookie: cookie,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(programme),
    });
    expect(save.status).toBe(200);

    const saved = await fetch(`${baseUrl}/api/programme`).then((res) =>
      res.json()
    );
    expect(saved['ray-prime'].customQueue).toEqual([{ id: 'public-item' }]);
  });

  it('does not expose the YouTube API proxy to anonymous visitors', async () => {
    const response = await fetch(
      `${baseUrl}/api/youtube?endpoint=search&part=snippet&q=cartoons`
    );
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain('test-youtube-secret');
  });

  it('requires persistent Blob storage for Vercel deployments', () => {
    expect(() =>
      createApiHandler({
        requireProductionSecrets: true,
        requireBlobStorage: true,
      })
    ).toThrow('Connect a Vercel Blob store before deploying RayTV.');
  });
});
