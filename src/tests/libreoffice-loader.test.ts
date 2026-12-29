import { readFileSync } from 'fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';

const { convert, terminate, engines } = vi.hoisted(() => ({
  convert: vi.fn(),
  terminate: vi.fn(),
  engines: { started: 0, options: {} as Record<string, unknown> },
}));

vi.mock('@matbee/libreoffice-converter/browser', () => ({
  WorkerBrowserConverter: class {
    worker = new Worker('engine.js');
    constructor(options: Record<string, unknown>) {
      engines.started++;
      engines.options = options;
    }
    initialize = () => Promise.resolve();
    convert = convert;
  },
}));

const { LibreOfficeConverter } = await import('../js/utils/libreoffice-loader');
const { csvToXlsx } = await import('../js/utils/csv-to-xlsx');
const { removeOleObjects } = await import('../js/utils/docx-ole');

const PDF = { data: new Uint8Array([1, 2, 3]), mimeType: 'application/pdf' };
const PICTURE = '<v:shape><v:imagedata r:id="rId1"/></v:shape>';

async function createDocx(body: string): Promise<Uint8Array<ArrayBuffer>> {
  const zip = new JSZip();
  zip.file('word/document.xml', body);
  return new Uint8Array(await zip.generateAsync({ type: 'uint8array' }));
}

async function documentXml(docx: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(docx);
  return zip.file('word/document.xml')!.async('string');
}

beforeEach(() => {
  engines.started = 0;
  convert.mockReset();
  terminate.mockReset();
  vi.stubGlobal(
    'Worker',
    class {
      terminate = terminate;
    }
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(new Uint8Array([0, 0]))))
  );
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:engine');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('soffice.js', () => {
  it('keeps a thread pool large enough to avoid deadlocks', () => {
    const source = readFileSync('public/libreoffice-wasm/soffice.js', 'utf8');
    const pool = source.match(/var pthreadPoolSize=(\d+);/);
    expect(Number(pool?.[1])).toBeGreaterThanOrEqual(8);
  });

  it('lets a blocked main thread serve file reads immediately', () => {
    const source = readFileSync('public/libreoffice-wasm/soffice.js', 'utf8');
    expect(source).toContain('__emscripten_thread_init(tb,1,1,0,');
  });
});

describe('removeOleObjects', () => {
  it('drops embedded objects and keeps their preview pictures', async () => {
    const docx = await createDocx(
      `<w:p><w:object>${PICTURE}<o:OLEObject Type="Embed" r:id="rId2"/></w:object></w:p>` +
        `<w:p>text</w:p>` +
        `<w:object>${PICTURE}<o:OLEObject Type="Link"><o:LinkType>Picture</o:LinkType></o:OLEObject></w:object>`
    );
    const result = await removeOleObjects(docx);
    expect(await documentXml(result!)).toBe(
      `<w:p><w:object>${PICTURE}</w:object></w:p><w:p>text</w:p><w:object>${PICTURE}</w:object>`
    );
  });

  it('returns null when there is nothing to remove', async () => {
    expect(await removeOleObjects(await createDocx('<w:p/>'))).toBeNull();
    expect(await removeOleObjects(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe('csvToXlsx', () => {
  function cells(csv: string | Uint8Array): XLSX.CellObject[][] {
    const bytes = typeof csv === 'string' ? new TextEncoder().encode(csv) : csv;
    const book = XLSX.read(csvToXlsx(bytes));
    const sheet = book.Sheets[book.SheetNames[0]];
    const range = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1');
    return Array.from({ length: range.e.r + 1 }, (_, r) =>
      Array.from(
        { length: range.e.c + 1 },
        (_, c): XLSX.CellObject => sheet[XLSX.utils.encode_cell({ r, c })]
      )
    );
  }
  const text = (csv: string | Uint8Array) =>
    cells(csv).map((row) => row.map((cell) => cell.w ?? cell.v));

  it('keeps every value exactly as written', () => {
    const row = ['007', '1.20', '-5', '1e5', '=1+1', '12345678901234567890'];
    expect(text(row.join(','))).toEqual([row]);
  });

  it('stores plain numbers as numbers and everything else as text', () => {
    const [row] = cells('1.20,007,=1+1,2026-01-02');
    expect(row.map((cell) => cell.t)).toEqual(['n', 's', 's', 's']);
  });

  it('handles semicolons, tabs, quotes and line breaks', () => {
    expect(text('a;b\n1,5;"x;y"')).toEqual([
      ['a', 'b'],
      ['1,5', 'x;y'],
    ]);
    expect(text('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(text('a,b\n"say ""hi""","two\nlines"')[1]).toEqual([
      'say "hi"',
      'two lines',
    ]);
  });

  it('reads UTF-8, UTF-16 and Windows-1252 files', () => {
    expect(text('\uFEFFÜber,Привет')).toEqual([['Über', 'Привет']]);
    const utf16 = new Uint8Array(
      new Uint16Array([0xfeff, 0xe9, 0x2c, 0x62]).buffer
    );
    expect(text(utf16)).toEqual([['é', 'b']]);
    expect(text(new Uint8Array([0xe9, 0x2c, 0x62]))).toEqual([['é', 'b']]);
  });

  it('rejects an empty file', () => {
    expect(() => csvToXlsx(new Uint8Array())).toThrow('CSV file is empty');
  });
});

describe('LibreOfficeConverter', () => {
  it('sends CSV files to the engine as spreadsheets', async () => {
    convert.mockResolvedValueOnce(PDF);
    await new LibreOfficeConverter().convertToPdf(new File(['a,b'], 'T.CSV'));
    expect(convert.mock.calls[0][1].inputFormat).toBe('xlsx');
  });

  it('restarts the engine after a failed conversion', async () => {
    const converter = new LibreOfficeConverter();
    convert.mockRejectedValueOnce(new Error('unreachable'));
    convert.mockResolvedValueOnce(PDF);

    await expect(
      converter.convertToPdf(new File(['x'], 'bad.doc'))
    ).rejects.toThrow('too large or complex');
    expect(terminate).toHaveBeenCalledTimes(1);

    const pdf = await converter.convertToPdf(new File(['x'], 'good.doc'));
    expect(pdf.type).toBe('application/pdf');
    expect(engines.started).toBe(2);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('uses the engine files streamed by the service worker', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { controller: {} },
    });
    vi.mocked(fetch).mockResolvedValue(
      new Response(null, { headers: { 'X-Engine-Stream': '1' } })
    );

    try {
      await new LibreOfficeConverter('/base/').initialize();
    } finally {
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }

    expect(engines.options.sofficeWasm).toBe('/base/soffice.wasm');
    expect(engines.options.sofficeData).toBe('/base/soffice.data');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('unpacks the engine itself when the service worker is older', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { controller: {} },
    });

    try {
      await new LibreOfficeConverter('/base/').initialize();
    } finally {
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }

    expect(engines.options.sofficeWasm).toBe('blob:engine');
  });

  it('retries a crashed docx without its embedded objects', async () => {
    const converter = new LibreOfficeConverter();
    const docx = await createDocx(`${PICTURE}<o:OLEObject r:id="rId2"/>`);
    convert.mockRejectedValueOnce(new Error('unreachable executed'));
    convert.mockResolvedValueOnce(PDF);

    await converter.convertToPdf(new File([docx], 'spec.docx'));

    expect(convert).toHaveBeenCalledTimes(2);
    expect(await documentXml(convert.mock.calls[1][0])).toBe(PICTURE);
  });

  it('keeps the original error when the engine did not crash', async () => {
    const converter = new LibreOfficeConverter();
    const docx = await createDocx('<o:OLEObject r:id="rId2"/>');
    convert.mockRejectedValue(new Error('Failed to load document'));

    await expect(
      converter.convertToPdf(new File([docx], 'locked.docx'))
    ).rejects.toThrow('Failed to load document');
    expect(convert).toHaveBeenCalledTimes(1);
  });

  it('restarts a stuck engine once and then waits without a limit', async () => {
    const converter = new LibreOfficeConverter();
    await converter.initialize();
    vi.useFakeTimers();
    let finish: (result: typeof PDF) => void = () => {};
    convert.mockReturnValueOnce(new Promise(() => {}));
    convert.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));

    const pdf = converter.convertToPdf(new File(['x'], 'slow.odt'));
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    expect(convert).toHaveBeenCalledTimes(2);
    expect(terminate).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    finish(PDF);
    expect((await pdf).size).toBe(3);
    expect(convert).toHaveBeenCalledTimes(2);
  });

  it('runs conversions one at a time', async () => {
    const converter = new LibreOfficeConverter();
    let finish: (result: typeof PDF) => void = () => {};
    convert.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    convert.mockResolvedValueOnce(PDF);

    const first = converter.convertToPdf(new File(['a'], 'a.odt'));
    const second = converter.convertToPdf(new File(['b'], 'b.odt'));
    await vi.waitFor(() => expect(convert).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(convert).toHaveBeenCalledTimes(1);

    finish(PDF);
    await Promise.all([first, second]);
    expect(convert).toHaveBeenCalledTimes(2);
  });
});
