// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PDFDocument, PDFHexString } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  createEngine,
  modelOf,
  paragraphText,
  allText,
  runsFrom,
  type Engine,
} from './helpers/editcore-harness';
import { twoParagraphPdf, A_TEXT, B_TEXT } from './helpers/editcore-fixtures';
import { consolidateContentArrays } from '../js/editcore/type3surgery.js';

describe('vendored editcore engine', () => {
  let engine: Engine;

  beforeAll(async () => {
    engine = await createEngine();
  });

  afterAll(() => {
    engine.close();
  });

  it('loads the vendored wasm and builds a page model', () => {
    const model = modelOf(engine, twoParagraphPdf());
    expect(model).toHaveLength(2);
    expect(paragraphText(model[0])).toBe(A_TEXT);
    expect(paragraphText(model[1])).toBe(B_TEXT);
  });

  it('reports paragraphs as editable', () => {
    for (const p of modelOf(engine, twoParagraphPdf())) {
      expect(p.editable).toBe(true);
      expect(p.lockReason).toBe(0);
    }
  });

  it('commits an edit into the page model', () => {
    const model = modelOf(engine, twoParagraphPdf());
    const target = model[0];
    engine.commitParagraph(
      target.id,
      runsFrom(target, paragraphText(target).replace('quick', 'quicks')),
      target.format
    );
    const after = engine.buildModel();
    expect(paragraphText(after[0])).toBe(A_TEXT.replace('quick', 'quicks'));
    expect(paragraphText(after[1])).toBe(B_TEXT);
  });

  it('splices an edit back into a re-openable document', async () => {
    const model = modelOf(engine, twoParagraphPdf());
    const target = model[0];
    engine.commitParagraph(
      target.id,
      runsFrom(target, paragraphText(target).replace('quick', 'quicks')),
      target.format
    );

    const saved = await engine.saveSpliced();
    expect(saved).toBeTruthy();
    expect(saved!.length).toBeGreaterThan(0);
    expect(new TextDecoder().decode(saved!.subarray(0, 5))).toBe('%PDF-');

    const text = allText(modelOf(engine, saved!));
    expect(text).toContain('The quicks brown fox');
    expect(text).toContain(B_TEXT);
  });

  it('splices a deletion back into the document', async () => {
    const model = modelOf(engine, twoParagraphPdf());
    engine.deleteParagraph(model[0].id);
    const saved = await engine.saveSpliced();
    expect(saved).toBeTruthy();

    const text = allText(modelOf(engine, saved!));
    expect(text).toContain(B_TEXT);
    expect(text).not.toContain('The quick brown fox');
  });

  it.each([
    ['table', false, false],
    ['stream', true, false],
    ['stream and two content streams', true, true],
  ])(
    'keeps the document info and ID when appending to a file with a cross-reference %s',
    async (_style, useObjectStreams, twoStreams) => {
      const doc = await PDFDocument.load(twoParagraphPdf());
      doc.setTitle('Annual report');
      doc.setAuthor('Jane Doe');
      const id = PDFHexString.of('00112233445566778899aabbccddeeff');
      doc.context.trailerInfo.ID = doc.context.obj([id, id]);
      if (twoStreams) {
        const { context } = doc;
        const extra = context.register(context.stream('q Q'));
        doc.getPage(0).node.addContentStream(extra);
      }
      const file = await doc.save({ useObjectStreams });
      // Opening a file joins its content streams before any edit.
      const joined = await consolidateContentArrays(file);
      expect(joined !== null).toBe(twoStreams);
      const original = joined ?? file;

      const editor = await createEngine();
      const [target] = modelOf(editor, original);
      editor.editStep('delete', () => editor.deleteParagraph(target.id));
      const saved = (await editor.saveSpliced())!;
      editor.close();
      expect(Buffer.from(saved).indexOf(original)).toBe(0);

      const reader = await getDocument({ data: saved }).promise;
      expect((await reader.getMetadata()).info).toMatchObject({
        Title: 'Annual report',
        Author: 'Jane Doe',
      });
      const [permanentId, changingId] = reader.fingerprints;
      expect(permanentId).toBe('00112233445566778899aabbccddeeff');
      expect(changingId).toMatch(/^[0-9a-f]{32}$/);
      expect(changingId).not.toBe(permanentId);
    }
  );
});
