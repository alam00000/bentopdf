import { readFileSync } from 'fs';
import { gzipSync } from 'zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://pdf.example.com';
const ENGINE = new Uint8Array([0, 97, 115, 109, 1, 2, 3, 4]);

type FetchHandler = (event: {
  request: Request;
  respondWith: (response: Promise<Response>) => void;
}) => void;

const network = vi.fn<(request: Request) => Promise<Response>>();
const put = vi.fn<() => Promise<void>>();

async function request(path: string, init?: RequestInit): Promise<Response> {
  const handlers = new Map<string, unknown>();
  const cache = {
    match: () => Promise.resolve(undefined),
    keys: () => Promise.resolve([]),
    put,
  };
  const worker = {
    location: { origin: ORIGIN, href: `${ORIGIN}/sw.js` },
    registration: { scope: `${ORIGIN}/` },
    addEventListener: (type: string, handler: unknown) =>
      handlers.set(type, handler),
  };
  const source = readFileSync('public/sw.js', 'utf8');
  new Function('self', 'location', 'caches', 'fetch', source)(
    worker,
    worker.location,
    { open: () => Promise.resolve(cache) },
    network
  );

  let response: Promise<Response> | undefined;
  (handlers.get('fetch') as FetchHandler)({
    request: new Request(`${ORIGIN}${path}`, init),
    respondWith: (value) => (response = value),
  });
  if (!response) throw new Error('The service worker ignored the request');
  return response;
}

beforeEach(() => {
  put.mockReset().mockResolvedValue(undefined);
  network
    .mockReset()
    .mockImplementation(() => Promise.resolve(new Response(gzipSync(ENGINE))));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('service worker', () => {
  it('still answers when the browser has no storage left', async () => {
    put.mockRejectedValue(new DOMException('full', 'QuotaExceededError'));
    const response = await request('/libreoffice-wasm/soffice.wasm.gz');
    expect(put).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);
  });

  it('serves the engine unpacked from its .gz file', async () => {
    const response = await request('/libreoffice-wasm/soffice.wasm');
    expect(network.mock.calls[0][0].url).toBe(
      `${ORIGIN}/libreoffice-wasm/soffice.wasm.gz`
    );
    expect(response.headers.get('Content-Type')).toBe('application/wasm');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(ENGINE);
  });

  it('answers the engine probe without a download', async () => {
    const response = await request('/libreoffice-wasm/soffice.wasm', {
      method: 'HEAD',
    });
    expect(response.headers.has('X-Engine-Stream')).toBe(true);
    expect(network).not.toHaveBeenCalled();
  });
});
