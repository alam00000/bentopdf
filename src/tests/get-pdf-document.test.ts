import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetDocument = vi.fn();

vi.mock('pdfjs-dist', async (importOriginal) => {
  const actual = await importOriginal<typeof import('pdfjs-dist')>();
  return {
    ...actual,
    getDocument: (...args: unknown[]) => mockGetDocument(...args),
  };
});

import { getPDFDocument } from '../js/utils/helpers';

const base = import.meta.env.BASE_URL;

describe('getPDFDocument', () => {
  beforeEach(() => {
    mockGetDocument.mockReset();
  });

  it('passes the bundled CMap and standard font data locations', () => {
    const data = new Uint8Array([1, 2, 3]);
    getPDFDocument(data);

    expect(mockGetDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        data,
        cMapUrl: base + 'pdfjs-viewer/cmaps/',
        cMapPacked: true,
        standardFontDataUrl: base + 'pdfjs-viewer/standard_fonts/',
        wasmUrl: base + 'pdfjs-viewer/wasm/',
      })
    );
  });

  it('wraps a URL string into the url parameter', () => {
    getPDFDocument('/sample.pdf');

    expect(mockGetDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/sample.pdf',
        cMapUrl: base + 'pdfjs-viewer/cmaps/',
      })
    );
  });

  it('lets callers override the CMap settings', () => {
    getPDFDocument({
      data: new Uint8Array([1]),
      cMapUrl: '/custom/cmaps/',
      cMapPacked: false,
    });

    expect(mockGetDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        cMapUrl: '/custom/cmaps/',
        cMapPacked: false,
      })
    );
  });
});
