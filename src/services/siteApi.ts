import type { DiscoverySnapshot } from './discovery/dailyProgrammer';
import type { ProgrammeConfigMap } from './programmeStore';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(body?.error || `Request failed (${response.status}).`);
  }
  return (await response.json()) as T;
}

export async function fetchProgramme(): Promise<ProgrammeConfigMap> {
  return request<ProgrammeConfigMap>('/api/programme');
}

let programmeSaveQueue: Promise<void> = Promise.resolve();
export async function saveProgramme(
  programme: ProgrammeConfigMap
): Promise<void> {
  const nextSave = programmeSaveQueue.then(async () => {
    await request<{ saved: boolean }>('/api/programme', {
      method: 'PUT',
      body: JSON.stringify(programme),
    });
  });
  programmeSaveQueue = nextSave.catch(() => undefined);
  return nextSave;
}

export async function fetchDiscovery(): Promise<DiscoverySnapshot> {
  return request<DiscoverySnapshot>('/api/discovery');
}

let discoverySaveQueue: Promise<void> = Promise.resolve();
export async function saveDiscovery(
  discovery: DiscoverySnapshot
): Promise<void> {
  const nextSave = discoverySaveQueue.then(async () => {
    await request<{ saved: boolean }>('/api/discovery', {
      method: 'PUT',
      body: JSON.stringify(discovery),
    });
  });
  discoverySaveQueue = nextSave.catch(() => undefined);
  return nextSave;
}

export async function fetchAdminSession(): Promise<boolean> {
  const result = await request<{ authenticated: boolean }>('/api/admin/session');
  return result.authenticated;
}

export async function signInAsAdmin(password: string): Promise<void> {
  await request('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function signOutAdmin(): Promise<void> {
  await request('/api/admin/logout', { method: 'POST' });
}

export async function fetchApiStatus(): Promise<{
  youtubeConfigured: boolean;
  tmdbConfigured: boolean;
}> {
  return request('/api/status');
}
