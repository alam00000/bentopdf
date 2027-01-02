import {
  concatTransformationMatrix,
  drawObject,
  PDFArray,
  PDFContentStream,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFOperator,
  PDFPageLeaf,
  PDFRef,
  popGraphicsState,
  pushGraphicsState,
} from 'pdf-lib';
import type { PageViewport } from 'pdfjs-dist';
import type { CropPercentages, PageCrop, PageCropPlacement } from '@/types';

const KEPT_PAGE_KEYS = new Set([
  'Type',
  'Parent',
  'Rotate',
  'UserUnit',
  'Dur',
  'Trans',
  'B',
  'DPart',
]);
const REMOVED_CATALOG_KEYS = [
  'StructTreeRoot',
  'MarkInfo',
  'Metadata',
  'PieceInfo',
];
const IMAGE_NAME = 'CroppedPage';

export function getCropPlacement(
  viewport: Pick<PageViewport, 'width' | 'height' | 'convertToPdfPoint'>,
  crop: CropPercentages
): PageCropPlacement {
  const toPdf = (x: number, y: number): [number, number] => {
    const [pdfX, pdfY] = viewport.convertToPdfPoint(
      viewport.width * x,
      viewport.height * y
    );
    return [pdfX, pdfY];
  };
  const bottom = crop.y + crop.height;
  const [originX, originY] = toPdf(crop.x, bottom);
  const [rightX, rightY] = toPdf(crop.x + crop.width, bottom);
  const [topX, topY] = toPdf(crop.x, crop.y);
  const [oppositeX, oppositeY] = toPdf(crop.x + crop.width, crop.y);

  return {
    box: {
      x: Math.min(originX, oppositeX),
      y: Math.min(originY, oppositeY),
      width: Math.abs(oppositeX - originX),
      height: Math.abs(oppositeY - originY),
    },
    matrix: [
      rightX - originX,
      rightY - originY,
      topX - originX,
      topY - originY,
      originX,
      originY,
    ],
  };
}

function pruneDeletedFields(pdf: PDFDocument, fields: PDFArray): void {
  for (let i = fields.size() - 1; i >= 0; i--) {
    const field = fields.lookup(i);
    const ref = fields.get(i);
    if (field instanceof PDFDict) {
      const kids = field.lookup(PDFName.of('Kids'));
      if (!(kids instanceof PDFArray)) continue;
      pruneDeletedFields(pdf, kids);
      if (kids.size() > 0) continue;
    }
    fields.remove(i);
    if (ref instanceof PDFRef) pdf.context.delete(ref);
  }
}

function cleanForm(pdf: PDFDocument): void {
  const form = pdf.catalog.lookup(PDFName.of('AcroForm'));
  if (!(form instanceof PDFDict)) return;

  form.delete(PDFName.of('XFA'));
  const fields = form.lookup(PDFName.of('Fields'));
  if (fields instanceof PDFArray) pruneDeletedFields(pdf, fields);
  if (!(fields instanceof PDFArray) || fields.size() === 0) {
    pdf.catalog.delete(PDFName.of('AcroForm'));
    return;
  }

  const calculationOrder = form.lookup(PDFName.of('CO'));
  if (calculationOrder instanceof PDFArray) {
    for (let i = calculationOrder.size() - 1; i >= 0; i--) {
      if (!calculationOrder.lookup(i)) calculationOrder.remove(i);
    }
  }
}

function isOutside(annotation: PDFDict, box: CropPercentages): boolean {
  const rect = annotation.lookup(PDFName.of('Rect'));
  if (!(rect instanceof PDFArray) || rect.size() !== 4) return true;
  const { x, y, width, height } = rect.asRectangle();
  const [left, right] = [Math.min(x, x + width), Math.max(x, x + width)];
  const [bottom, top] = [Math.min(y, y + height), Math.max(y, y + height)];
  return (
    right <= box.x ||
    left >= box.x + box.width ||
    top <= box.y ||
    bottom >= box.y + box.height
  );
}

function removeAnnotations(
  pdf: PDFDocument,
  page: PDFPageLeaf,
  keptBox?: CropPercentages
): void {
  const annotations = page.lookup(PDFName.of('Annots'));
  if (!(annotations instanceof PDFArray)) return;

  for (let i = annotations.size() - 1; i >= 0; i--) {
    const annotation = annotations.lookup(i);
    if (
      keptBox &&
      annotation instanceof PDFDict &&
      !isOutside(annotation, keptBox)
    ) {
      continue;
    }
    const popup =
      annotation instanceof PDFDict && annotation.get(PDFName.of('Popup'));
    if (popup instanceof PDFRef) pdf.context.delete(popup);
    const ref = annotations.get(i);
    if (ref instanceof PDFRef) pdf.context.delete(ref);
    annotations.remove(i);
  }
}

export function cleanCroppedPage(
  pdf: PDFDocument,
  { pageIndex, box }: PageCrop
): void {
  const { node } = pdf.getPage(pageIndex);
  removeAnnotations(pdf, node, box);
  for (const key of ['StructParents', 'AF']) node.delete(PDFName.of(key));
}

export async function replacePageWithImage(
  pdf: PDFDocument,
  pageIndex: number,
  jpegBytes: ArrayBuffer,
  { box, matrix }: PageCropPlacement
): Promise<void> {
  const { node } = pdf.getPage(pageIndex);
  const { context } = pdf;
  const image = await pdf.embedJpg(jpegBytes);

  removeAnnotations(pdf, node);
  for (const key of node.keys()) {
    if (!KEPT_PAGE_KEYS.has(key.decodeText())) node.delete(key);
  }

  const pageBox = context.obj([
    box.x,
    box.y,
    box.x + box.width,
    box.y + box.height,
  ]);
  const operators: PDFOperator[] = [
    pushGraphicsState(),
    concatTransformationMatrix(...matrix),
    drawObject(IMAGE_NAME),
    popGraphicsState(),
  ];
  const content = PDFContentStream.of(context.obj({}), operators);
  node.set(PDFName.of('MediaBox'), pageBox);
  node.set(PDFName.of('CropBox'), pageBox);
  node.set(
    PDFName.of('Resources'),
    context.obj({ XObject: { [IMAGE_NAME]: image.ref } })
  );
  node.set(PDFName.of('Contents'), context.register(content));
}

export function removeCroppedPageData(pdf: PDFDocument): void {
  cleanForm(pdf);
  for (const key of REMOVED_CATALOG_KEYS) pdf.catalog.delete(PDFName.of(key));
}
