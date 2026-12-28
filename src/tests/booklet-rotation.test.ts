import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  degrees,
  PDFDocument,
  PDFName,
  PDFNumber,
  StandardFonts,
} from 'pdf-lib';
import { getDocument, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expect, it, vi } from 'vitest';
import { BookletNode } from '../js/workflow/nodes/booklet-node';

const page = vi.hoisted(() => ({
  ready: null as (() => void) | null,
  download: vi.fn<(blob: Blob, filename: string) => void>(),
  loadWithPasswordPrompt: vi.fn(),
}));

vi.mock('../js/i18n/i18n.js', () => ({
  onPageReady: (callback: () => void) => {
    page.ready = callback;
  },
  trText: (text: string) => text,
  trHtml: (text: string) => text,
}));
vi.mock('../js/ui.js', () => ({
  showLoader: vi.fn(),
  hideLoader: vi.fn(),
  showAlert: vi.fn(),
}));
vi.mock('../js/utils/helpers.js', () => ({
  downloadFile: page.download,
  formatBytes: (bytes: number) => `${bytes} B`,
}));
vi.mock('../js/utils/password-prompt.js', () => ({
  loadPdfWithPasswordPrompt: page.loadWithPasswordPrompt,
}));
vi.mock('../js/utils/load-pdf-document.js', async () => {
  const { PDFDocument } = await import('pdf-lib');
  return { loadPdfDocument: PDFDocument.load };
});
vi.mock('../js/utils/setup-pdf-worker.js', () => ({}));

async function rotationFixture() {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  document.catalog.Pages().set(PDFName.of('Rotate'), PDFNumber.of(270));

  for (const [index, angle] of [0, 90, 180, null].entries()) {
    const sourcePage = document.addPage([200, 400]);
    if (angle !== null) sourcePage.setRotation(degrees(angle));
    sourcePage.drawText(`Page ${index + 1}`, {
      x: 100,
      y: 200,
      size: 20,
      font,
    });
  }

  return { document, bytes: await document.save() };
}

async function expectBooklet(bytes: Uint8Array, rotations: number[]) {
  const pdf = await getDocument({
    data: bytes,
    standardFontDataUrl: `${resolve('node_modules/pdfjs-dist/standard_fonts')}/`,
  }).promise;
  try {
    expect(pdf.numPages).toBe(2);

    for (const [sheetIndex, pageNumbers] of [
      [4, 1],
      [2, 3],
    ].entries()) {
      const sheet = await pdf.getPage(sheetIndex + 1);
      const viewport = sheet.getViewport({ scale: 1 });
      expect([viewport.width, viewport.height]).toEqual([792, 612]);
      const { items } = await sheet.getTextContent();
      for (const [slot, pageNumber] of pageNumbers.entries()) {
        const marker = items.find(
          (item) => 'str' in item && item.str === `Page ${pageNumber}`
        );
        if (!marker || !('transform' in marker)) {
          throw new Error(`Page ${pageNumber} is missing from the booklet`);
        }

        const [a, b, , , x, y] = Util.transform(
          viewport.transform,
          marker.transform
        );
        const angle = Math.round((Math.atan2(b, a) * 180) / Math.PI);
        expect((angle + 360) % 360, `Page ${pageNumber} rotation`).toBe(
          rotations[pageNumber - 1]
        );
        expect(x, `Page ${pageNumber} horizontal center`).toBeCloseTo(
          198 + 396 * slot
        );
        expect(y, `Page ${pageNumber} vertical center`).toBeCloseTo(306);
        const fillsSlotWidth = rotations[pageNumber - 1] % 180 !== 0;
        expect(
          Math.hypot(a, b),
          `Page ${pageNumber} fitted font size`
        ).toBeCloseTo(fillsSlotWidth ? 18.8 : 29.6);
      }
    }
  } finally {
    await pdf.destroy();
  }
}

it('preserves source page rotation in the workflow Booklet node', async () => {
  const fixture = await rotationFixture();
  const output = await new BookletNode().data({
    pdf: [{ type: 'pdf', filename: 'source.pdf', ...fixture }],
  });
  if (output.pdf.type !== 'pdf') throw new Error('Expected a single PDF');

  await expectBooklet(output.pdf.bytes, [0, 90, 180, 270]);
});

it.each([
  { mode: 'none', rotations: [0, 90, 180, 270] },
  { mode: '90cw', rotations: [90, 180, 270, 0] },
  { mode: '90ccw', rotations: [270, 0, 90, 180] },
  { mode: 'alternate', rotations: [90, 0, 270, 180] },
])(
  'exports rotation mode $mode from the standalone tool',
  async ({ mode, rotations }) => {
    const markup = readFileSync(resolve('src/pages/pdf-booklet.html'), 'utf8');
    const parsed = new DOMParser().parseFromString(markup, 'text/html');
    document.body.replaceChildren(...parsed.body.childNodes);

    page.download.mockClear();
    await import('../js/logic/pdf-booklet-page');
    if (!page.ready) throw new Error('Booklet page did not start');
    page.ready();

    const { bytes } = await rotationFixture();
    const file = new File([new Uint8Array(bytes)], 'source.pdf', {
      type: 'application/pdf',
    });
    page.loadWithPasswordPrompt.mockResolvedValue({ file, bytes });

    const input = document.querySelector<HTMLInputElement>('#file-input')!;
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() =>
      expect(
        document.getElementById('tool-options')!.classList.contains('hidden')
      ).toBe(false)
    );

    document.querySelector<HTMLInputElement>(
      `input[name="rotation"][value="${mode}"]`
    )!.checked = true;
    const download =
      document.querySelector<HTMLButtonElement>('#download-btn')!;
    download.disabled = false;
    download.click();
    await vi.waitFor(() => expect(page.download).toHaveBeenCalledOnce());

    const [[blob]] = page.download.mock.calls;
    const bytesFromDownload = await new Promise<Uint8Array>(
      (accept, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          accept(new Uint8Array(reader.result as ArrayBuffer));
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(blob);
      }
    );
    await expectBooklet(bytesFromDownload, rotations);
  }
);
