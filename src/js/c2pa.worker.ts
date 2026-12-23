import init, { WasmReader } from '@contentauth/c2pa-wasm';
import wasmUrl from '@contentauth/c2pa-wasm/c2pa.wasm?url';
import { sniffFormat, stripImageStore } from './utils/c2pa';

const settings = JSON.stringify({
  verify: {
    remote_manifest_fetch: false,
    ocsp_fetch: false,
    verify_after_reading: true,
  },
});

async function read(format: string, data: Uint8Array) {
  try {
    const reader = await WasmReader.fromBytes(format, data, settings);
    try {
      return { status: 'found', report: reader.json() };
    } finally {
      reader.free();
    }
  } catch (error) {
    const message = String(error);
    if (message === 'C2pa(JumbfNotFound)') return { status: 'absent' };
    if (message.startsWith('C2pa(RemoteManifestUrl('))
      return { status: 'remote' };
    return { status: 'unreadable' };
  }
}

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const format = sniffFormat(data);
    if (!format) return self.postMessage({ status: 'unsupported' });
    await init({ module_or_path: wasmUrl });
    // This single-use worker must never follow URLs from the document or certificates.
    self.fetch = async () => {
      throw new Error('Offline inspection');
    };
    const result = await read(format, data);
    let copy: Blob | undefined;
    if (result.report) {
      const stripped = stripImageStore(data);
      if (stripped && (await read(format, stripped)).status === 'absent') {
        copy = new Blob([stripped], { type: format });
      }
    }
    self.postMessage({ ...result, format, copy });
  } catch {
    self.postMessage({ status: 'error' });
  }
};
