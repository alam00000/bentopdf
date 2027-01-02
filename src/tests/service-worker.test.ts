import { readFileSync } from 'fs';
import { join } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type FetchListener = (event: {
  request: Request;
  respondWith: (response: Promise<Response>) => void;
}) => void;

const source = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf-8');
const PACKAGE_URL =
  'https://cdn.jsdelivr.net/npm/@bentopdf/pymupdf-wasm@0.11.16/assets/pymupdf.whl';

const cache = {
  match: vi.fn(),
  put: vi.fn(),
  keys: vi.fn(),
  delete: vi.fn(),
};
const caches = { open: vi.fn(), match: vi.fn() };
const network = vi.fn();

function request(url: string): Promise<Response> {
  const listeners = new Map<string, FetchListener>();
  const location = new URL('https://example.com/sw.js');
  const worker = {
    location,
    addEventListener: (type: string, listener: FetchListener) =>
      listeners.set(type, listener),
  };
  new Function('self', 'caches', 'fetch', 'location', source)(
    worker,
    caches,
    network,
    location
  );
  return new Promise((resolve, reject) => {
    listeners.get('fetch')!({
      request: new Request(url),
      respondWith: (response) => response.then(resolve, reject),
    });
  });
}

describe('service worker', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    caches.open.mockResolvedValue(cache);
    cache.keys.mockResolvedValue([]);
    network.mockImplementation(async () => new Response('file'));
  });

  it('saves a downloaded file', async () => {
    expect(await (await request(PACKAGE_URL)).text()).toBe('file');
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it('returns a saved file without downloading it', async () => {
    cache.match.mockResolvedValue(new Response('saved'));
    expect(await (await request(PACKAGE_URL)).text()).toBe('saved');
    expect(network).not.toHaveBeenCalled();
  });

  it.each([PACKAGE_URL, 'https://example.com/assets/main.js'])(
    'still returns %s when storage is full',
    async (url) => {
      cache.put.mockRejectedValue(new Error('QuotaExceededError'));
      expect(await (await request(url)).text()).toBe('file');
    }
  );

  it('still returns the file when storage cannot be opened', async () => {
    caches.open.mockRejectedValue(new Error('UnknownError'));
    expect(await (await request(PACKAGE_URL)).text()).toBe('file');
  });

  it('still returns a page when storage cannot be opened', async () => {
    caches.open.mockRejectedValue(new Error('UnknownError'));
    const page = await request('https://example.com/jpg-to-pdf.html');
    expect(await page.text()).toBe('file');
  });

  it('reports a failed download', async () => {
    network.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(request(PACKAGE_URL)).rejects.toThrow('Failed to fetch');
  });
});
