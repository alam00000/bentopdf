import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const engine = vi.hoisted(() => ({
  url: 'data:text/javascript,export class PyMuPDF { load() { return globalThis.loadTestEngine(); } }//',
  load: vi.fn(),
}));

vi.mock('../js/utils/wasm-provider', () => ({
  WasmProvider: { isConfigured: () => true, getUrl: () => engine.url },
}));

vi.stubGlobal('loadTestEngine', engine.load);

const { loadPyMuPDF, clearPyMuPDFCache } =
  await import('../js/utils/pymupdf-loader');

const MISSING_PACKAGE = new Error(
  "Traceback (most recent call last):\nModuleNotFoundError: No module named 'pymupdf'"
);

describe('loadPyMuPDF', () => {
  beforeEach(() => {
    clearPyMuPDFCache();
    engine.load.mockReset();
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('loads the engine again after a failed download', async () => {
    engine.load.mockRejectedValueOnce(MISSING_PACKAGE);
    await expect(loadPyMuPDF()).rejects.toThrow(
      'The engine could not be downloaded. Check your connection and try again.'
    );

    engine.load.mockResolvedValue(undefined);
    const instance = await loadPyMuPDF();
    expect(engine.load).toHaveBeenCalledTimes(2);
    expect(await loadPyMuPDF()).toBe(instance);
    expect(engine.load).toHaveBeenCalledTimes(2);
  });

  it('makes a second caller wait until the engine is ready', async () => {
    let finish = () => {};
    engine.load.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      })
    );
    const first = loadPyMuPDF();
    await vi.waitFor(() => expect(engine.load).toHaveBeenCalled());

    let ready = false;
    const second = loadPyMuPDF().then((instance) => {
      ready = true;
      return instance;
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(ready).toBe(false);

    finish();
    expect(await second).toBe(await first);
    expect(engine.load).toHaveBeenCalledTimes(1);
  });

  it('keeps the details of other errors', async () => {
    engine.load.mockRejectedValueOnce(new Error('out of memory'));
    await expect(loadPyMuPDF()).rejects.toThrow('out of memory');
  });
});
