import { describe, expect, it } from 'vitest';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFString,
} from 'pdf-lib';

import {
  cleanCroppedPage,
  getCropPlacement,
  removeCroppedPageData,
  replacePageWithImage,
} from '../js/utils/flatten-crop';

const JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x01, 0x00, 0x01, 0x03, 0x01,
  0x11, 0x00, 0x02, 0x11, 0x00, 0x03, 0x11, 0x00, 0xff, 0xd9,
]).buffer;
const CROP = { x: 0.1, y: 0.2, width: 0.5, height: 0.3 };
const name = (key: string) => PDFName.of(key);

function placement(
  rotation: number,
  [x0, y0, x1, y1] = [0, 0, 200, 400],
  userUnit = 1
) {
  const points: Record<number, (x: number, y: number) => [number, number]> = {
    0: (x, y) => [x0 + x, y1 - y],
    90: (x, y) => [x0 + y, y0 + x],
    180: (x, y) => [x1 - x, y0 + y],
    270: (x, y) => [x1 - y, y1 - x],
  };
  const size = [(x1 - x0) * userUnit, (y1 - y0) * userUnit];
  const [width, height] = rotation % 180 ? size.reverse() : size;
  return getCropPlacement(
    {
      width,
      height,
      convertToPdfPoint: (x: number, y: number) =>
        points[rotation](x / userUnit, y / userUnit),
    },
    CROP
  );
}

function expectNumbers(actual: number[], expected: number[]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 6));
}

function isReachable(pdf: PDFDocument, needle: string): boolean {
  const seen = new Set<string>();
  const queue: unknown[] = [pdf.catalog];
  while (queue.length) {
    const object = queue.pop();
    if (object instanceof PDFRef) {
      if (seen.has(object.toString())) continue;
      seen.add(object.toString());
      queue.push(pdf.context.lookup(object));
    } else if (object instanceof PDFDict) queue.push(...object.values());
    else if (object instanceof PDFArray) queue.push(...object.asArray());
    else if (object instanceof PDFString && object.asString() === needle)
      return true;
  }
  return false;
}

describe('getCropPlacement', () => {
  it('places the image upright for every page rotation', () => {
    const cases: [number, number[], number[]][] = [
      [0, [20, 200, 100, 120], [100, 0, 0, 120, 20, 200]],
      [90, [40, 40, 60, 200], [0, 200, -60, 0, 100, 40]],
      [180, [80, 80, 100, 120], [-100, 0, 0, -120, 180, 200]],
      [270, [100, 160, 60, 200], [0, -200, 60, 0, 100, 360]],
    ];
    for (const [rotation, box, matrix] of cases) {
      const actual = placement(rotation);
      expectNumbers(Object.values(actual.box), box);
      expectNumbers(actual.matrix, matrix);
    }
  });

  it('follows the page origin and ignores UserUnit scaling', () => {
    const { box } = placement(0, [50, -30, 250, 370], 3);
    expectNumbers(Object.values(box), [70, 170, 100, 120]);
  });
});

describe('flattening a cropped page', () => {
  async function createDocument() {
    const pdf = await PDFDocument.create();
    const pages = [pdf.addPage([200, 400]), pdf.addPage([200, 400])];
    const { context } = pdf;
    const form = pdf.getForm();
    for (const [field, targets] of [
      ['first', [0]],
      ['second', [1]],
      ['both', [0, 1]],
    ] as const) {
      const text = form.createTextField(field);
      text.setText(`value-${field}`);
      targets.forEach((i) => text.addToPage(pages[i], { x: 10, y: 10 }));
    }
    const secret = () => PDFString.of('secret');
    const [cropped, kept] = pages.map((page) => page.node);
    for (const key of ['Thumb', 'PieceInfo', 'Metadata', 'AF', 'AA'])
      cropped.set(name(key), context.obj({ Data: secret() }));
    cropped.set(name('TrimBox'), context.obj([0, 0, 200, 400]));
    cropped.set(name('UserUnit'), PDFNumber.of(2));
    cropped.Parent()!.set(name('Rotate'), PDFNumber.of(90));
    cropped.Parent()!.set(name('CropBox'), context.obj([0, 0, 200, 400]));
    const note = context.register(context.obj({ Contents: secret() }));
    cropped.addAnnot(note);
    kept.addAnnot(
      context.register(
        context.obj({ Dest: [pages[0].ref, 'Fit'], A: { S: 'Hide', T: note } })
      )
    );
    pdf.catalog.set(name('StructTreeRoot'), context.obj({ Alt: secret() }));
    form.acroForm.dict.set(name('XFA'), secret());
    form.acroForm.dict.set(
      name('CO'),
      context.obj(['first', 'second'].map((f) => form.getTextField(f).ref))
    );
    return { pdf, pages };
  }

  it('leaves nothing of the original page reachable', async () => {
    const { pdf, pages } = await createDocument();
    expect(isReachable(pdf, 'secret')).toBe(true);
    await replacePageWithImage(pdf, 0, JPEG, placement(90));
    removeCroppedPageData(pdf);

    expect(isReachable(pdf, 'secret')).toBe(false);
    expect(
      pages[0].node
        .keys()
        .map((key) => key.decodeText())
        .sort()
    ).toEqual([
      'Contents',
      'CropBox',
      'MediaBox',
      'Parent',
      'Resources',
      'Type',
      'UserUnit',
    ]);
    expect(pages[0].getRotation().angle).toBe(90);
    expectNumbers(Object.values(pages[0].getCropBox()), [40, 40, 60, 200]);
    expectNumbers(Object.values(pages[0].getMediaBox()), [40, 40, 60, 200]);
  });

  it('keeps links and form fields of the other pages working', async () => {
    const { pdf, pages } = await createDocument();
    await replacePageWithImage(pdf, 0, JPEG, placement(90));
    removeCroppedPageData(pdf);

    const saved = await PDFDocument.load(await pdf.save());
    const form = saved.getForm();
    expect(form.getFields().map((field) => field.getName())).toEqual([
      'second',
      'both',
    ]);
    expect(form.getTextField('both').acroField.getWidgets()).toHaveLength(1);
    expect(form.acroForm.dict.lookup(name('CO'), PDFArray).size()).toBe(1);
    expect(pages[1].node.Annots()!.size()).toBe(3);
    expect(saved.getPageCount()).toBe(2);
  });

  it('removes the form when no fields are left', async () => {
    const { pdf } = await createDocument();
    await replacePageWithImage(pdf, 0, JPEG, placement(90));
    await replacePageWithImage(pdf, 1, JPEG, placement(90));
    removeCroppedPageData(pdf);
    expect(pdf.catalog.has(name('AcroForm'))).toBe(false);
  });

  it('removes only the comments and fields outside the kept area', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([200, 400]);
    const form = pdf.getForm();
    for (const [field, y] of [
      ['inside', 150],
      ['outside', 350],
    ] as const) {
      const text = form.createTextField(field);
      text.setText(`value-${field}`);
      text.addToPage(page, { x: 50, y, width: 50, height: 20 });
    }
    const note = (contents: string, rect: number[]) => {
      const popup = pdf.context.register(
        pdf.context.obj({ Contents: PDFString.of(contents) })
      );
      page.node.addAnnot(
        pdf.context.register(
          pdf.context.obj({
            Rect: rect,
            Contents: PDFString.of(contents),
            Popup: popup,
          })
        )
      );
    };
    note('secret', [190, 395, 150, 350]);
    note('crossing', [140, 190, 180, 260]);
    page.node.set(name('StructParents'), PDFNumber.of(0));

    const box = { x: 20, y: 100, width: 150, height: 100 };
    cleanCroppedPage(pdf, { pageIndex: 0, box });
    removeCroppedPageData(pdf);

    expect(isReachable(pdf, 'secret')).toBe(false);
    expect(isReachable(pdf, 'crossing')).toBe(true);
    expect(page.node.has(name('StructParents'))).toBe(false);
    const saved = await PDFDocument.load(await pdf.save());
    expect(
      saved
        .getForm()
        .getFields()
        .map((field) => field.getName())
    ).toEqual(['inside']);
  });
});
