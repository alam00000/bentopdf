import {
  PDFDocument,
  PDFPage,
  clip,
  concatTransformationMatrix,
  drawObject,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
} from 'pdf-lib';
import { loadPdfDocument } from './load-pdf-document.js';
import {
  flattenAnnotations,
  flattenFormsInDoc,
} from './flatten-annotations.js';
import { trText } from '../i18n/i18n.js';

/*
 * Posterize: split each page into a rows x cols grid and put every cell on its
 * own sheet, so a page can be printed large over several sheets.
 *
 * The tiles are vector copies of the source page, not screenshots: the source
 * page is embedded once per page as a Form XObject and every tile draws that
 * same XObject, scaled and translated so its cell lands on the sheet, with a
 * clip rectangle hiding the rest of the page. Text and vector art therefore
 * stay sharp at any magnification, and the output weighs about as much as the
 * source instead of carrying one big bitmap per tile.
 *
 * Coordinates: the grid is defined on the page as the user sees it (the
 * "visual" page, i.e. the CropBox with /Rotate applied, exactly what pdf.js
 * renders in the preview), with u going right and v going down from the
 * visual top-left corner. The helpers below convert that to PDF space.
 */

export type PosterizeOrientation = 'auto' | 'portrait' | 'landscape';
export type PosterizeScalingMode = 'fit' | 'fill';

export interface PosterizeOptions {
  rows: number;
  cols: number;
  /** 0-based indices of the pages to posterize. Defaults to every page. */
  pageIndices?: number[];
  /**
   * Output sheet [width, height] in points. When omitted, every sheet is
   * exactly the size of its tile and nothing is scaled.
   */
  sheetSize?: [number, number];
  /** Only used with sheetSize. Defaults to 'auto' (follows the page). */
  orientation?: PosterizeOrientation;
  /** Only used with sheetSize. Defaults to 'fit'. */
  scalingMode?: PosterizeScalingMode;
  /**
   * How far, in points measured on the printed sheet, each tile extends into
   * each neighbouring tile, so adjacent sheets share a strip for gluing.
   * Outer edges of the page get no overlap. Defaults to 0.
   */
  overlap?: number;
}

/** Visible area of a source page, in PDF user space, plus its /Rotate. */
export interface PosterizePageGeometry {
  /** CropBox lower-left corner and size, in unrotated PDF user space. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** /Rotate normalized to 0, 90, 180 or 270 (clockwise, as in the spec). */
  rotation: number;
}

export interface PosterizeTile {
  row: number;
  col: number;
  sheetWidth: number;
  sheetHeight: number;
  /**
   * PDF matrix [a, b, c, d, e, f] mapping the embedded page's form space
   * (origin at the CropBox lower-left corner, unrotated) onto the sheet.
   */
  matrix: [number, number, number, number, number, number];
  /** Rectangle of the sheet where this tile's cell is drawn: x, y, w, h. */
  clip: [number, number, number, number];
}

export function normalizeRotation(angle: number): number {
  // /Rotate must be a multiple of 90 but may be negative or >= 360.
  return (((Math.round(angle / 90) * 90) % 360) + 360) % 360;
}

/**
 * Computes the sheet size, placement matrix and clip of every tile of one
 * page. Pure geometry, no PDF objects, so it can be unit tested directly.
 */
export function computePosterTiles(
  page: PosterizePageGeometry,
  options: PosterizeOptions
): PosterizeTile[] {
  const rows = Math.max(1, Math.floor(options.rows));
  const cols = Math.max(1, Math.floor(options.cols));
  const overlap = Math.max(0, options.overlap ?? 0);
  const rotation = normalizeRotation(page.rotation);
  const { width: w, height: h } = page;

  // Size of the page as displayed: a quarter turn swaps width and height.
  const sideways = rotation === 90 || rotation === 270;
  const visualW = sideways ? h : w;
  const visualH = sideways ? w : h;
  const cellW = visualW / cols;
  const cellH = visualH / rows;

  // Number of neighbours a tile can have along each axis (0, 1 or 2). The
  // widest tile along an axis carries that many overlap strips.
  const maxStripsX = Math.min(cols - 1, 2);
  const maxStripsY = Math.min(rows - 1, 2);

  let sheetW: number | null = null;
  let sheetH: number | null = null;
  let scale = 1;

  if (options.sheetSize) {
    [sheetW, sheetH] = options.sheetSize;
    let orientation = options.orientation ?? 'auto';
    if (orientation === 'auto') {
      orientation = visualW > visualH ? 'landscape' : 'portrait';
    }
    if (
      (orientation === 'landscape' && sheetW < sheetH) ||
      (orientation === 'portrait' && sheetW > sheetH)
    ) {
      [sheetW, sheetH] = [sheetH, sheetW];
    }

    // One scale for every tile of the page, otherwise tiles with more overlap
    // strips (middle ones) would be shrunk more than edge ones and the
    // printed sheets would not line up. The overlap is expressed on the
    // printed sheet, so it is subtracted before scaling the cell:
    //   scale * cellW + maxStripsX * overlap <= sheetW  (same for height)
    const availW = sheetW - maxStripsX * overlap;
    const availH = sheetH - maxStripsY * overlap;
    if (availW <= 0 || availH <= 0) {
      throw new Error(
        trText('The overlap is too large for the selected page size.')
      );
    }
    const scaleX = availW / cellW;
    const scaleY = availH / cellH;
    scale =
      (options.scalingMode ?? 'fit') === 'fill'
        ? Math.max(scaleX, scaleY)
        : Math.min(scaleX, scaleY);
  }

  // Overlap converted back to source page units.
  const overlapSrc = overlap / scale;

  const tiles: PosterizeTile[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // Cell rectangle on the visual page (u right, v down), grown by the
      // overlap on every side that has a neighbour and kept inside the page.
      const u0 = Math.max(0, col * cellW - (col > 0 ? overlapSrc : 0));
      const u1 = Math.min(
        visualW,
        (col + 1) * cellW + (col < cols - 1 ? overlapSrc : 0)
      );
      const v0 = Math.max(0, row * cellH - (row > 0 ? overlapSrc : 0));
      const v1 = Math.min(
        visualH,
        (row + 1) * cellH + (row < rows - 1 ? overlapSrc : 0)
      );

      const drawnW = (u1 - u0) * scale;
      const drawnH = (v1 - v0) * scale;
      const tileSheetW = sheetW ?? drawnW;
      const tileSheetH = sheetH ?? drawnH;

      // Lower-left corner of the cell on the sheet (centered on the sheet).
      const clipX = (tileSheetW - drawnW) / 2;
      const clipY = (tileSheetH - drawnH) / 2;

      // Where the visual page's lower-left corner must go so that the cell
      // lands on [clipX, clipY]. In visual space with y going up, the cell's
      // lower-left corner is (u0, visualH - v1).
      const px = clipX - u0 * scale;
      const py = clipY - (visualH - v1) * scale;

      tiles.push({
        row,
        col,
        sheetWidth: tileSheetW,
        sheetHeight: tileSheetH,
        matrix: formToSheetMatrix(rotation, w, h, scale, px, py),
        clip: [clipX, clipY, drawnW, drawnH],
      });
    }
  }
  return tiles;
}

/**
 * Matrix mapping a point (p, q) of the embedded page (unrotated, origin at
 * the CropBox lower-left corner, size w x h) to the sheet, given that the
 * visual page, scaled by `s`, has its lower-left corner at (px, py).
 *
 * /Rotate turns the page clockwise for display, so the visual lower-left
 * corner is the form's (0, 0) at 0 deg, (w, 0) at 90, (w, h) at 180 and
 * (0, h) at 270. Each case is that rotation plus scale and translation.
 */
function formToSheetMatrix(
  rotation: number,
  w: number,
  h: number,
  s: number,
  px: number,
  py: number
): [number, number, number, number, number, number] {
  switch (rotation) {
    case 90:
      return [0, -s, s, 0, px, py + s * w];
    case 180:
      return [-s, 0, 0, -s, px + s * w, py + s * h];
    case 270:
      return [0, s, -s, 0, px + s * h, py];
    default:
      return [s, 0, 0, s, px, py];
  }
}

export function getPosterizePageGeometry(
  page: PDFPage
): PosterizePageGeometry {
  const crop = page.getCropBox();
  return {
    x: crop.x,
    y: crop.y,
    width: crop.width,
    height: crop.height,
    rotation: normalizeRotation(page.getRotation().angle),
  };
}

/**
 * Builds the posterized document. Returns the pdf-lib document so callers can
 * either save it or keep working on it.
 */
export async function posterizePdf(
  pdfBytes: Uint8Array | ArrayBuffer,
  options: PosterizeOptions
): Promise<PDFDocument> {
  const sourceDoc = await loadPdfDocument(pdfBytes);

  // embedPage only copies the page content stream, while the old raster
  // version (pdf.js) also painted annotation appearances such as filled form
  // fields, stamps or highlights. Flattening them into the content first keeps
  // the printed result identical to what the preview shows. Both steps are
  // best effort, as in the Flatten tool: a broken form must not block the
  // poster.
  try {
    flattenFormsInDoc(sourceDoc);
  } catch (e) {
    console.warn('[posterize] Could not flatten form fields:', e);
  }
  try {
    flattenAnnotations(sourceDoc);
  } catch (e) {
    console.warn('[posterize] Could not flatten annotations:', e);
  }

  const sourcePages = sourceDoc.getPages();
  const pageIndices =
    options.pageIndices ?? sourcePages.map((_, index) => index);
  const outputDoc = await PDFDocument.create();

  for (const pageIndex of pageIndices) {
    const sourcePage = sourcePages[pageIndex];
    if (!sourcePage) continue;
    const geometry = getPosterizePageGeometry(sourcePage);

    // Embedded once and shared by all the tiles of this page, so the content
    // and its fonts/images are stored a single time in the output.
    const embedded = await outputDoc.embedPage(sourcePage, {
      left: geometry.x,
      bottom: geometry.y,
      right: geometry.x + geometry.width,
      top: geometry.y + geometry.height,
    });

    for (const tile of computePosterTiles(geometry, options)) {
      const sheet = outputDoc.addPage([tile.sheetWidth, tile.sheetHeight]);
      // Same registration drawPage() does, but drawPage() cannot express a
      // clip, hence the raw operators: q, clip to the cell, cm, Do, Q.
      const xObjectName = sheet.node.newXObject(
        'EmbeddedPdfPage',
        embedded.ref
      );
      sheet.pushOperators(
        pushGraphicsState(),
        rectangle(...tile.clip),
        clip(),
        endPath(),
        concatTransformationMatrix(...tile.matrix),
        drawObject(xObjectName),
        popGraphicsState()
      );
    }
  }

  return outputDoc;
}
