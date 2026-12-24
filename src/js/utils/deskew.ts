import type { PyMuPDFDeskewOptions, PyMuPDFInstance } from '@/types';
import { loadPdfDocument } from './load-pdf-document.js';
import { mergePdfs } from './pdf-operations.js';

import { trText } from '../i18n/i18n.js';

type DeskewOutput = Awaited<ReturnType<PyMuPDFInstance['deskewPdf']>>;

interface PageSize {
  width: number;
  height: number;
}

// PyMuPDF keeps every page image uncompressed until the output is saved, so a
// long scan can exhaust the 4 GB WASM heap unless it is split into batches.
const MAX_BATCH_BYTES = 256 * 1024 * 1024;
const POINTS_PER_INCH = 72;
const BYTES_PER_PIXEL = 3;

export function planDeskewBatches(
  pageSizes: PageSize[],
  dpi: number
): number[][] {
  const scale = dpi / POINTS_PER_INCH;
  const batches: number[][] = [];
  let batchBytes = 0;

  pageSizes.forEach(({ width, height }, index) => {
    const pageBytes = width * scale * (height * scale) * BYTES_PER_PIXEL;
    if (batches.length === 0 || batchBytes + pageBytes > MAX_BATCH_BYTES) {
      batches.push([]);
      batchBytes = 0;
    }
    batches[batches.length - 1].push(index);
    batchBytes += pageBytes;
  });

  return batches;
}

async function readPageSizes(file: Blob): Promise<PageSize[]> {
  try {
    const doc = await loadPdfDocument(new Uint8Array(await file.arrayBuffer()));
    return doc.getPages().map((page) => page.getSize());
  } catch (error) {
    console.warn(
      '[deskew] Could not read page sizes, skipping batches:',
      error
    );
    return [];
  }
}

export async function deskewPdfInBatches(
  pymupdf: PyMuPDFInstance,
  file: Blob,
  options: Required<Pick<PyMuPDFDeskewOptions, 'threshold' | 'dpi'>>
): Promise<DeskewOutput> {
  const batches = planDeskewBatches(await readPageSizes(file), options.dpi);
  if (batches.length <= 1) {
    return pymupdf.deskewPdf(file, options);
  }

  const parts: Uint8Array[] = [];
  const result: DeskewOutput['result'] = {
    totalPages: 0,
    correctedPages: 0,
    angles: [],
    corrected: [],
  };

  for (const pages of batches) {
    const batch = await pymupdf.deskewPdf(file, { ...options, pages });
    if (batch.result.totalPages !== pages.length) {
      throw new Error(
        trText('Some pages could not be processed. Please try again.')
      );
    }
    parts.push(new Uint8Array(await batch.pdf.arrayBuffer()));
    result.totalPages += batch.result.totalPages;
    result.correctedPages += batch.result.correctedPages;
    result.angles.push(...batch.result.angles);
    result.corrected.push(...batch.result.corrected);
  }

  const merged = await mergePdfs(parts);
  return {
    pdf: new Blob([new Uint8Array(merged)], { type: 'application/pdf' }),
    result,
  };
}
