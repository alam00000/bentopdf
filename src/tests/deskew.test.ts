import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import type { PyMuPDFDeskewOptions, PyMuPDFInstance } from '@/types';
import type { PDFData } from '../js/workflow/types';

const { loadPdfDocument, loadPyMuPDF } = vi.hoisted(() => ({
  loadPdfDocument: vi.fn(),
  loadPyMuPDF: vi.fn(),
}));

vi.mock('../js/utils/load-pdf-document.js', () => ({ loadPdfDocument }));
vi.mock('../js/utils/pymupdf-loader.js', () => ({ loadPyMuPDF }));

const { planDeskewBatches, deskewPdfInBatches } =
  await import('../js/utils/deskew');
const { DeskewNode } = await import('../js/workflow/nodes/deskew-node');

const A4 = { width: 595, height: 842 };
const OPTIONS = { threshold: 0.5, dpi: 300 };

async function createPdf(pageCount: number): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    doc.addPage([A4.width + i, A4.height]);
  }
  return new Uint8Array(await doc.save());
}

function toBlob(bytes: Uint8Array<ArrayBuffer>): Blob {
  return new Blob([bytes], { type: 'application/pdf' });
}

// Page widths and angles both encode the source page index.
async function fakeDeskewPdf(file: Blob, options?: PyMuPDFDeskewOptions) {
  const source = await PDFDocument.load(await file.arrayBuffer());
  const pages = options?.pages ?? source.getPageIndices();
  const output = await PDFDocument.create();
  for (const index of pages) {
    const { width, height } = source.getPage(index).getSize();
    output.addPage([width, height]);
  }
  const corrected = pages.map((index) => index % 2 === 1);
  return {
    pdf: toBlob(new Uint8Array(await output.save())),
    result: {
      totalPages: pages.length,
      correctedPages: corrected.filter(Boolean).length,
      angles: pages.map((index) => index / 10),
      corrected,
    },
  };
}

function createEngine() {
  const deskewPdf = vi.fn(fakeDeskewPdf);
  return { deskewPdf, engine: { deskewPdf } as unknown as PyMuPDFInstance };
}

async function pageWidths(bytes: ArrayBuffer | Uint8Array): Promise<number[]> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => page.getWidth());
}

beforeEach(() => {
  loadPyMuPDF.mockReset();
  loadPdfDocument.mockReset();
  loadPdfDocument.mockImplementation((bytes: Uint8Array) =>
    PDFDocument.load(bytes)
  );
});

describe('planDeskewBatches', () => {
  it('covers every page once and in order', () => {
    const batches = planDeskewBatches(Array(200).fill(A4), 300);

    expect(batches.length).toBeGreaterThan(1);
    expect(batches.flat()).toEqual(Array.from({ length: 200 }, (_, i) => i));
  });

  it('keeps the uncompressed images of a batch within 256 MB', () => {
    const bytesPerPage = (595 / 72) * 300 * ((842 / 72) * 300) * 3;

    for (const batch of planDeskewBatches(Array(200).fill(A4), 300)) {
      expect(batch.length * bytesPerPage).toBeLessThanOrEqual(256 * 1024 ** 2);
    }
  });

  it('fits more pages in a batch at a lower DPI', () => {
    const pages = Array(200).fill(A4);

    expect(planDeskewBatches(pages, 100)[0].length).toBeGreaterThan(
      planDeskewBatches(pages, 300)[0].length
    );
  });

  it('gives a page larger than the budget its own batch', () => {
    const poster = { width: 5000, height: 5000 };

    expect(planDeskewBatches([A4, poster, A4], 300)).toEqual([[0], [1], [2]]);
  });
});

describe('deskewPdfInBatches', () => {
  it('processes a small file in one call without a page list', async () => {
    const { deskewPdf, engine } = createEngine();
    const file = toBlob(await createPdf(2));

    const { result } = await deskewPdfInBatches(engine, file, OPTIONS);

    expect(deskewPdf.mock.calls).toEqual([[file, OPTIONS]]);
    expect(result.totalPages).toBe(2);
  });

  it('merges the batches of a large file in page order', async () => {
    const { deskewPdf, engine } = createEngine();
    const indices = Array.from({ length: 45 }, (_, i) => i);

    const { pdf, result } = await deskewPdfInBatches(
      engine,
      toBlob(await createPdf(45)),
      OPTIONS
    );

    expect(deskewPdf.mock.calls.length).toBeGreaterThan(1);
    expect(pdf.type).toBe('application/pdf');
    expect(await pageWidths(await pdf.arrayBuffer())).toEqual(
      indices.map((i) => A4.width + i)
    );
    expect(result).toEqual({
      totalPages: 45,
      correctedPages: 22,
      angles: indices.map((i) => i / 10),
      corrected: indices.map((i) => i % 2 === 1),
    });
  });

  it('rejects when a batch returns fewer pages than requested', async () => {
    const { deskewPdf, engine } = createEngine();
    deskewPdf.mockImplementationOnce((file, options) =>
      fakeDeskewPdf(file, { ...options, pages: options?.pages?.slice(1) })
    );

    await expect(
      deskewPdfInBatches(engine, toBlob(await createPdf(45)), OPTIONS)
    ).rejects.toThrow('Some pages could not be processed. Please try again.');
  });

  it('rejects when a batch fails', async () => {
    const { deskewPdf, engine } = createEngine();
    deskewPdf
      .mockImplementationOnce(fakeDeskewPdf)
      .mockRejectedValueOnce(new Error('malloc failed'));

    await expect(
      deskewPdfInBatches(engine, toBlob(await createPdf(45)), OPTIONS)
    ).rejects.toThrow('malloc failed');
  });

  it('falls back to a single call when page sizes cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
    loadPdfDocument.mockRejectedValueOnce(new Error('unreadable'));
    const { deskewPdf, engine } = createEngine();
    const file = toBlob(await createPdf(45));

    await deskewPdfInBatches(engine, file, OPTIONS);

    expect(deskewPdf.mock.calls).toEqual([[file, OPTIONS]]);
  });
});

describe('DeskewNode', () => {
  it('deskews a large file in batches', async () => {
    const { deskewPdf, engine } = createEngine();
    loadPyMuPDF.mockResolvedValue(engine);
    const bytes = await createPdf(100);
    const input: PDFData = {
      type: 'pdf',
      document: await PDFDocument.load(bytes),
      bytes,
      filename: 'scan.pdf',
    };

    const output = await new DeskewNode().data({ pdf: [input] });
    const pdf = output.pdf as PDFData;

    expect(deskewPdf.mock.calls.length).toBeGreaterThan(1);
    expect(pdf.filename).toBe('scan_deskewed.pdf');
    expect(await pageWidths(pdf.bytes)).toHaveLength(100);
  });
});
