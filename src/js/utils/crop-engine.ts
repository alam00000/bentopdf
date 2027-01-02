import type { PageCrop } from '@/types';

const NO_INCREMENTAL_SAVE = 2;

interface CropEngine {
  HEAPU8: Uint8Array;
  HEAPU32: Uint32Array;
  _malloc: (size: number) => number;
  _free: (pointer: number) => void;
  _FPDF_InitLibraryWithConfig: (config: number) => void;
  _FPDF_LoadMemDocument64: (
    data: number,
    size: number,
    password: number
  ) => number;
  _FPDF_LoadPage: (document: number, index: number) => number;
  _FPDF_ClosePage: (page: number) => void;
  _EPDFPage_KeepOnly: (
    page: number,
    left: number,
    bottom: number,
    right: number,
    top: number
  ) => number;
  _EPDF_SaveDocumentToOwnedBuffer: (
    document: number,
    flags: number,
    size: number
  ) => number;
}

async function loadEngine(): Promise<CropEngine> {
  const { createEngineModule } =
    (await import('../editcore/engine-loader.js')) as {
      createEngineModule: () => Promise<CropEngine>;
    };
  const engine = await createEngineModule();
  const configSize = 48;
  const config = engine._malloc(configSize);
  engine.HEAPU8.fill(0, config, config + configSize);
  engine.HEAPU32[config >> 2] = 2;
  engine._FPDF_InitLibraryWithConfig(config);
  engine._free(config);
  return engine;
}

export async function deleteCroppedContent(
  pdf: Uint8Array,
  crops: PageCrop[]
): Promise<Uint8Array> {
  const engine = await loadEngine();
  const data = engine._malloc(pdf.length);
  engine.HEAPU8.set(pdf, data);
  const document = engine._FPDF_LoadMemDocument64(data, pdf.length, 0);
  if (!document) throw new Error('The PDF could not be opened for cropping');

  for (const { pageIndex, box } of crops) {
    const page = engine._FPDF_LoadPage(document, pageIndex);
    const isCropped =
      page &&
      engine._EPDFPage_KeepOnly(
        page,
        box.x,
        box.y,
        box.x + box.width,
        box.y + box.height
      );
    if (!isCropped) {
      throw new Error(`Page ${pageIndex + 1} could not be cropped`);
    }
    engine._FPDF_ClosePage(page);
  }

  const sizePointer = engine._malloc(4);
  const saved = engine._EPDF_SaveDocumentToOwnedBuffer(
    document,
    NO_INCREMENTAL_SAVE,
    sizePointer
  );
  const size = engine.HEAPU32[sizePointer >> 2];
  if (!saved || !size) throw new Error('The cropped PDF could not be saved');
  return engine.HEAPU8.slice(saved, saved + size);
}
