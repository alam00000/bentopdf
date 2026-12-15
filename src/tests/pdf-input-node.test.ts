import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { PDFDocument } from 'pdf-lib';
import type { QpdfInstanceExtended } from '@/types';

const engine = vi.hoisted(() => ({
  qpdf: null as QpdfInstanceExtended | null,
}));

vi.mock('../js/utils/helpers.js', async () => {
  const { default: createModule } = await import('@neslinesli93/qpdf-wasm');
  const wasmPath = resolve(
    'node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm'
  );
  const options = {
    locateFile: () => wasmPath,
    wasmBinary: readFileSync(wasmPath),
    print: () => {},
    printErr: () => {},
  };
  const qpdf = await createModule(options);
  engine.qpdf = qpdf as unknown as QpdfInstanceExtended;
  return {
    initializeQpdf: async () => qpdf,
    readFileAsArrayBuffer: (file: File) => file.arrayBuffer(),
  };
});

vi.mock('rete', () => ({
  ClassicPreset: {
    Input: class {},
    Output: class {},
  },
}));

vi.mock('@/js/workflow/sockets', () => ({ pdfSocket: {} }));

vi.mock('@/js/workflow/nodes/base-node', () => ({
  BaseWorkflowNode: class {
    addInput() {}
    addOutput() {}
  },
}));

const { PDFInputNode, EncryptedPDFError } =
  await import('../js/workflow/nodes/pdf-input-node');

async function plainPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([200, 300]);
  return doc.save();
}

async function encryptedPdf(userPassword: string): Promise<Uint8Array> {
  const qpdf = engine.qpdf!;
  qpdf.FS.writeFile('/plain.pdf', await plainPdf());
  qpdf.callMain([
    '/plain.pdf',
    '--encrypt',
    userPassword,
    'owner-secret',
    '256',
    '--',
    '/encrypted.pdf',
  ]);
  const bytes = qpdf.FS.readFile('/encrypted.pdf', { encoding: 'binary' });
  qpdf.FS.unlink('/plain.pdf');
  qpdf.FS.unlink('/encrypted.pdf');
  return bytes;
}

function pdfFile(bytes: Uint8Array, name: string): File {
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('PDFInputNode.addFile', () => {
  it('adds an unencrypted PDF', async () => {
    const node = new PDFInputNode();
    await node.addFile(pdfFile(await plainPdf(), 'plain.pdf'));
    expect(node.getFilenames()).toEqual(['plain.pdf']);
  });

  it('asks for a password when the PDF needs one to open', async () => {
    const node = new PDFInputNode();
    const file = pdfFile(await encryptedPdf('user-secret'), 'locked.pdf');

    await expect(node.addFile(file)).rejects.toBeInstanceOf(EncryptedPDFError);
    expect(node.getFileCount()).toBe(0);
  });

  it('adds a PDF that only has an owner password without asking', async () => {
    const node = new PDFInputNode();
    await node.addFile(pdfFile(await encryptedPdf(''), 'owner-only.pdf'));
    expect(node.getFilenames()).toEqual(['owner-only.pdf']);
  });
});
