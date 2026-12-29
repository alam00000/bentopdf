/**
 * LibreOffice WASM Converter Wrapper
 *
 * Uses @matbee/libreoffice-converter package for document conversion.
 * Handles progress tracking and provides simpler API.
 */

import { WorkerBrowserConverter } from '@matbee/libreoffice-converter/browser';
import type {
  ConversionResult,
  InputFormat,
} from '@matbee/libreoffice-converter/browser';

import { removeOleObjects } from './docx-ole.js';

import { trText } from '../i18n/i18n.js';

const LIBREOFFICE_LOCAL_PATH = import.meta.env.BASE_URL + 'libreoffice-wasm/';
const SOFFICE_JS_VERSION = '2';
const ENGINE_TIMEOUT_MS = 2 * 60 * 1000;
const ENGINE_CRASH_PATTERN =
  /unreachable|out of bounds|out of memory|bad_alloc|null function|indirect call|table index|aborted/i;

export interface LoadProgress {
  phase: 'loading' | 'initializing' | 'converting' | 'complete' | 'ready';
  percent: number;
  message: string;
}

export type ProgressCallback = (progress: LoadProgress) => void;

// Singleton for converter instance
let converterInstance: LibreOfficeConverter | null = null;

class EngineTimeoutError extends Error {}

function withTimeout<T>(task: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new EngineTimeoutError('LibreOffice stopped responding')),
      timeoutMs
    );
    task.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

async function retryOnTimeout<T>(
  attempt: (timeoutMs?: number) => Promise<T>
): Promise<T> {
  try {
    return await attempt(ENGINE_TIMEOUT_MS);
  } catch (error) {
    if (!(error instanceof EngineTimeoutError)) throw error;
    console.warn('[LibreOffice] Engine stopped responding, retrying once');
    return attempt();
  }
}

function isEngineCrash(error: unknown): boolean {
  return ENGINE_CRASH_PATTERN.test(
    error instanceof Error ? error.message : String(error)
  );
}

const GZIP_MAGIC_FIRST = 0x1f;
const GZIP_MAGIC_SECOND = 0x8b;

async function fetchAsDecompressedUrl(
  url: string,
  mimeType: string
): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      trText('Failed to fetch {{url}}: HTTP {{status}}', {
        url,
        status: response.status,
      })
    );
  }

  let blob = await response.blob();
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === GZIP_MAGIC_FIRST && head[1] === GZIP_MAGIC_SECOND) {
    const decompressed = blob
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    blob = await new Response(decompressed).blob();
  }

  return URL.createObjectURL(new Blob([blob], { type: mimeType }));
}

async function isStreamedByServiceWorker(basePath: string): Promise<boolean> {
  if (!navigator.serviceWorker?.controller) return false;
  try {
    const response = await fetch(`${basePath}soffice.wasm`, { method: 'HEAD' });
    return response.headers.has('X-Engine-Stream');
  } catch {
    return false;
  }
}

export class LibreOfficeConverter {
  private converter: WorkerBrowserConverter | null = null;
  private initialized = false;
  private initializing = false;
  private basePath: string;
  private assetUrls: Promise<[string, string]> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(basePath?: string) {
    this.basePath = basePath || LIBREOFFICE_LOCAL_PATH;
  }

  async initialize(onProgress?: ProgressCallback): Promise<void> {
    if (this.initialized) return;

    if (this.initializing) {
      while (this.initializing) {
        await new Promise((r) => setTimeout(r, 100));
      }
      return;
    }

    this.initializing = true;
    let progressCallback = onProgress; // Store original callback

    try {
      progressCallback?.({
        phase: 'loading',
        percent: 0,
        message: trText('Loading conversion engine...'),
      });

      const [sofficeWasmUrl, sofficeDataUrl] = await this.loadAssets();

      await retryOnTimeout(async (timeoutMs) => {
        const converter = new WorkerBrowserConverter({
          sofficeJs: `${this.basePath}soffice.js?v=${SOFFICE_JS_VERSION}`,
          sofficeWasm: sofficeWasmUrl,
          sofficeData: sofficeDataUrl,
          sofficeWorkerJs: `${this.basePath}soffice.worker.js`,
          browserWorkerJs: `${this.basePath}browser.worker.global.js`,
          verbose: false,
          onProgress: (info: {
            phase: string;
            percent: number;
            message: string;
          }) => {
            if (progressCallback && !this.initialized) {
              const simplifiedMessage = trText(
                'Loading conversion engine ({{percent}}%)...',
                { percent: Math.round(info.percent) }
              );
              progressCallback({
                phase: info.phase as LoadProgress['phase'],
                percent: info.percent,
                message: simplifiedMessage,
              });
            }
          },
          onReady: () => {
            console.log('[LibreOffice] Ready!');
          },
          onError: (error: Error) => {
            console.error('[LibreOffice] Error:', error);
          },
        });
        this.converter = converter;

        try {
          const ready = converter.initialize();
          await (timeoutMs ? withTimeout(ready, timeoutMs) : ready);
        } catch (error) {
          this.stopEngine();
          throw error;
        }
      });
      this.initialized = true;

      // Call completion message
      progressCallback?.({
        phase: 'ready',
        percent: 100,
        message: trText('Conversion engine ready!'),
      });

      // Null out the callback to prevent any late-firing progress updates
      progressCallback = undefined;
    } finally {
      this.initializing = false;
    }
  }

  private async loadAssets(): Promise<[string, string]> {
    if (await isStreamedByServiceWorker(this.basePath)) {
      return [`${this.basePath}soffice.wasm`, `${this.basePath}soffice.data`];
    }
    return this.unpackAssets();
  }

  private unpackAssets(): Promise<[string, string]> {
    this.assetUrls ??= Promise.all([
      fetchAsDecompressedUrl(
        `${this.basePath}soffice.wasm.gz`,
        'application/wasm'
      ),
      fetchAsDecompressedUrl(
        `${this.basePath}soffice.data.gz`,
        'application/octet-stream'
      ),
    ]).catch((error: unknown) => {
      this.assetUrls = null;
      throw error;
    });
    return this.assetUrls;
  }

  private stopEngine(): void {
    if (this.converter) {
      const worker: unknown = Reflect.get(this.converter, 'worker');
      if (worker instanceof Worker) worker.terminate();
    }
    this.converter = null;
    this.initialized = false;
  }

  isReady(): boolean {
    return this.initialized && this.converter !== null;
  }

  convertToPdf(file: File): Promise<Blob> {
    const conversion = this.queue.then(() => this.convertFile(file));
    this.queue = conversion.catch(() => {});
    return conversion;
  }

  private async convertFile(file: File): Promise<Blob> {
    console.log(
      `[LibreOffice] Converting ${file.name} to PDF (${file.size} bytes)...`
    );
    const startTime = Date.now();

    try {
      let input: Uint8Array = new Uint8Array(await file.arrayBuffer());
      let fileName = file.name;
      if (/\.csv$/i.test(fileName)) {
        const { csvToXlsx } = await import('./csv-to-xlsx.js');
        input = csvToXlsx(input);
        fileName = fileName.replace(/\.csv$/i, '.xlsx');
      }
      const result = await this.convertWithRecovery(input, fileName);
      console.log(
        `[LibreOffice] Conversion complete! Duration: ${Date.now() - startTime}ms, Size: ${result.data.length} bytes`
      );

      // Create a copy to avoid SharedArrayBuffer type issues
      const data = new Uint8Array(result.data);
      return new Blob([data], { type: result.mimeType });
    } catch (error) {
      console.error(`[LibreOffice] Conversion FAILED for ${file.name}:`, error);
      if (isEngineCrash(error)) {
        throw new Error(
          trText(
            'This document is too large or complex to convert in the browser.'
          ),
          { cause: error }
        );
      }
      throw error;
    }
  }

  private async convertWithRecovery(
    input: Uint8Array,
    fileName: string
  ): Promise<ConversionResult> {
    try {
      return await this.runConversion(input, fileName);
    } catch (error) {
      if (!isEngineCrash(error) || !/\.docx$/i.test(fileName)) throw error;

      const simplified = await removeOleObjects(input);
      if (!simplified) throw error;

      console.warn(
        `[LibreOffice] Engine crashed on ${fileName}, retrying without embedded objects`
      );
      return this.runConversion(simplified, fileName);
    }
  }

  private runConversion(
    input: Uint8Array,
    fileName: string
  ): Promise<ConversionResult> {
    // Detect input format - critical for CSV to apply import filters
    const ext = fileName.split('.').pop()?.toLowerCase() || '';

    return retryOnTimeout(async (timeoutMs) => {
      await this.initialize();
      if (!this.converter) {
        throw new Error(trText('Converter not initialized'));
      }

      try {
        const conversion = this.converter.convert(
          input,
          { outputFormat: 'pdf', inputFormat: ext as InputFormat },
          fileName
        );
        return await (timeoutMs
          ? withTimeout(conversion, timeoutMs)
          : conversion);
      } catch (error) {
        this.stopEngine();
        throw error;
      }
    });
  }

  async wordToPdf(file: File): Promise<Blob> {
    return this.convertToPdf(file);
  }

  async pptToPdf(file: File): Promise<Blob> {
    return this.convertToPdf(file);
  }

  async excelToPdf(file: File): Promise<Blob> {
    return this.convertToPdf(file);
  }

  async destroy(): Promise<void> {
    if (this.converter) {
      await this.converter.destroy();
    }
    this.converter = null;
    this.initialized = false;
  }
}

export function getLibreOfficeConverter(
  basePath?: string
): LibreOfficeConverter {
  if (!converterInstance) {
    converterInstance = new LibreOfficeConverter(basePath);
  }
  return converterInstance;
}
