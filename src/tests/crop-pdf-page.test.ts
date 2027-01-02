import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { resetState } from '../js/logic/crop-pdf-page.ts';

const mocks = vi.hoisted(() => ({
  showAlert: vi.fn(),
  downloadFile: vi.fn(),
  loadPdfWithPasswordPrompt: vi.fn(),
  cropData: { x: 0, y: 0, width: 0, height: 0 },
}));

const page = vi.hoisted(() => ({ ready: null as (() => void) | null }));

vi.mock('../js/i18n/i18n.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../js/i18n/i18n.js')>()),
  onPageReady: (callback: () => void) => {
    page.ready = callback;
  },
}));

vi.mock('../js/ui.js', () => ({
  showLoader: vi.fn(),
  hideLoader: vi.fn(),
  showAlert: mocks.showAlert,
}));

vi.mock('../js/utils/helpers.js', () => ({
  downloadFile: mocks.downloadFile,
  formatBytes: (bytes: number) => `${bytes} B`,
}));

vi.mock('../js/utils/load-pdf-document.js', async () => {
  const { PDFDocument: Doc } = await import('pdf-lib');
  return { loadPdfDocument: (bytes: ArrayBuffer) => Doc.load(bytes) };
});

vi.mock('../js/utils/password-prompt.js', () => ({
  loadPdfWithPasswordPrompt: mocks.loadPdfWithPasswordPrompt,
}));

vi.mock('cropperjs', () => ({
  default: class {
    private image: HTMLImageElement;
    constructor(image: HTMLImageElement) {
      this.image = image;
    }
    getData() {
      return mocks.cropData;
    }
    getImageData() {
      return {
        naturalWidth: Number(this.image.dataset.width),
        naturalHeight: Number(this.image.dataset.height),
      };
    }
    setData() {}
    destroy() {}
  },
}));

// Test resetState function for cropping
describe('resetState', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  it('scrolls the page to the top after resetting', () => {
    resetState();

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 0,
      behavior: 'smooth',
    });
  });
});

// Smallest JPEG header pdf-lib's embedJpg accepts: SOI, a 1x1 grayscale
// SOF0 segment, EOI.
const JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01,
  0x11, 0x00, 0xff, 0xd9,
]);

const PAGE_WIDTH = 200;
const PAGE_HEIGHT = 300;

const pageMarkup = `
  <button id="back-to-tools"></button>
  <div id="drop-zone"><input type="file" id="file-input" /></div>
  <div id="file-display-area"></div>
  <div id="cropper-editor" class="hidden">
    <button id="prev-page"></button>
    <span id="page-info"></span>
    <button id="next-page"></button>
    <input type="checkbox" id="destructive-crop-toggle" />
    <input type="checkbox" id="apply-to-all-toggle" />
    <div id="cropper-container"></div>
    <button id="crop-button" disabled></button>
  </div>`;

function fakePdfJsDocument() {
  return {
    numPages: 2,
    getPage: async () => ({
      getViewport: ({ scale }: { scale: number }) => ({
        width: PAGE_WIDTH * scale,
        height: PAGE_HEIGHT * scale,
      }),
      render: () => ({ promise: Promise.resolve() }),
    }),
  };
}

async function openPage(): Promise<void> {
  const parsed = new DOMParser().parseFromString(pageMarkup, 'text/html');
  document.body.replaceChildren(...Array.from(parsed.body.childNodes));
  vi.resetModules();
  page.ready = null;
  await import('../js/logic/crop-pdf-page');
  if (!page.ready) throw new Error('page did not start');
  page.ready();
}

async function loadTwoPagePdf(): Promise<void> {
  const source = await PDFDocument.create();
  source.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  source.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const bytes = new Uint8Array(await source.save());
  const file = new File([bytes], 'doc.pdf', { type: 'application/pdf' });
  mocks.loadPdfWithPasswordPrompt.mockResolvedValue({
    file,
    bytes: bytes.buffer,
    pdf: fakePdfJsDocument(),
  });

  const input = document.getElementById('file-input') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));

  const image = await vi.waitFor(() => {
    const img = document.querySelector<HTMLImageElement>(
      '#cropper-container img'
    );
    if (!img) throw new Error('page image not rendered yet');
    return img;
  });
  image.dataset.width = String(PAGE_WIDTH * 2.5);
  image.dataset.height = String(PAGE_HEIGHT * 2.5);
  image.onload?.(new Event('load'));
}

describe('Crop PDF page, flattening crop', () => {
  beforeEach(async () => {
    for (const mock of [
      mocks.showAlert,
      mocks.downloadFile,
      mocks.loadPdfWithPasswordPrompt,
    ])
      mock.mockReset();

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,'
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      (callback, type) => {
        expect(type).toBe('image/jpeg');
        callback(new Blob([JPEG_BYTES], { type: 'image/jpeg' }));
      }
    );

    await openPage();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exports the cropped page as an image at its size in points', async () => {
    // Keep the top-left quarter of page 1 (crop data is in 2.5x pixels).
    mocks.cropData = {
      x: 0,
      y: 0,
      width: (PAGE_WIDTH * 2.5) / 2,
      height: (PAGE_HEIGHT * 2.5) / 2,
    };
    await loadTwoPagePdf();

    (
      document.getElementById('destructive-crop-toggle') as HTMLInputElement
    ).checked = true;
    document.getElementById('crop-button')!.click();

    await vi.waitFor(() => expect(mocks.showAlert).toHaveBeenCalled());
    expect(mocks.showAlert.mock.calls[0]?.[0]).toBe('Success');
    expect(mocks.downloadFile).toHaveBeenCalledTimes(1);

    const blob = mocks.downloadFile.mock.calls[0][0] as Blob;
    const output = await PDFDocument.load(await blob.arrayBuffer());
    const [cropped, untouched] = output.getPages();
    expect(cropped.getSize()).toEqual({
      width: PAGE_WIDTH / 2,
      height: PAGE_HEIGHT / 2,
    });
    expect(untouched.getSize()).toEqual({
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
    });
  });
});
