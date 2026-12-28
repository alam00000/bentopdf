import { describe, it, expect } from 'vitest';
import {
  PDFDocument,
  PDFName,
  PDFRawStream,
  PageSizes,
  StandardFonts,
  degrees,
} from 'pdf-lib';
import {
  computePosterTiles,
  posterizePdf,
  normalizeRotation,
  type PosterizePageGeometry,
  type PosterizeTile,
} from '../js/utils/posterize';

const [A4_W, A4_H] = PageSizes.A4;

function apply(m: PosterizeTile['matrix'], [p, q]: [number, number]) {
  return [m[0] * p + m[2] * q + m[4], m[1] * p + m[3] * q + m[5]];
}

function geometry(
  rotation: number,
  width = 400,
  height = 600
): PosterizePageGeometry {
  return { x: 10, y: 20, width, height, rotation };
}

// Corners of the page as displayed, in the embedded page's form space
// (origin at the CropBox lower-left corner, unrotated). /Rotate turns the
// page clockwise, so e.g. at 90 deg the displayed top-left corner is the
// unrotated bottom-left corner.
function visualCorners(rotation: number, w: number, h: number) {
  const corners: Record<number, { topLeft: number[]; bottomRight: number[] }> =
    {
      0: { topLeft: [0, h], bottomRight: [w, 0] },
      90: { topLeft: [0, 0], bottomRight: [w, h] },
      180: { topLeft: [w, 0], bottomRight: [0, h] },
      270: { topLeft: [w, h], bottomRight: [0, 0] },
    };
  return corners[rotation];
}

async function sourcePdf(
  pages: { size: [number, number]; rotation?: number }[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const { size, rotation } of pages) {
    const page = doc.addPage(size);
    page.drawText('Vector text', { x: 50, y: 50, size: 24, font });
    if (rotation) page.setRotation(degrees(rotation));
  }
  return new Uint8Array(await doc.save());
}

function countStreams(doc: PDFDocument, subtype: string): number {
  let count = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (
      obj instanceof PDFRawStream &&
      obj.dict.get(PDFName.of('Subtype')) === PDFName.of(subtype)
    ) {
      count++;
    }
  }
  return count;
}

describe('normalizeRotation', () => {
  it('maps any multiple of 90 to 0..270', () => {
    expect(normalizeRotation(0)).toBe(0);
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(540)).toBe(180);
  });
});

describe('computePosterTiles', () => {
  for (const rotation of [0, 90, 180, 270]) {
    it(`puts the displayed corners of a page rotated ${rotation} deg on the outer tile corners`, () => {
      const page = geometry(rotation);
      const tiles = computePosterTiles(page, {
        rows: 2,
        cols: 3,
        sheetSize: [A4_W, A4_H],
      });
      expect(tiles).toHaveLength(6);

      const corners = visualCorners(rotation, page.width, page.height);
      const first = tiles[0];
      const last = tiles[tiles.length - 1];

      // Displayed top-left corner -> top-left of the first tile's cell.
      const [x0, y0] = apply(first.matrix, corners.topLeft as [number, number]);
      expect(x0).toBeCloseTo(first.clip[0]);
      expect(y0).toBeCloseTo(first.clip[1] + first.clip[3]);

      // Displayed bottom-right corner -> bottom-right of the last tile's cell.
      const [x1, y1] = apply(
        last.matrix,
        corners.bottomRight as [number, number]
      );
      expect(x1).toBeCloseTo(last.clip[0] + last.clip[2]);
      expect(y1).toBeCloseTo(last.clip[1]);
    });
  }

  it('uses the same magnification for every tile, overlap included', () => {
    // Middle tiles have two overlap strips and edge tiles one: they used to
    // be scaled differently, so the printed sheets did not line up.
    const tiles = computePosterTiles(geometry(0), {
      rows: 3,
      cols: 3,
      sheetSize: [A4_W, A4_H],
      overlap: 20,
    });
    const scales = tiles.map((t) => Math.hypot(t.matrix[0], t.matrix[1]));
    for (const s of scales) expect(s).toBeCloseTo(scales[0]);
  });

  it('expresses the overlap on the printed sheet and keeps it inside it', () => {
    const overlap = 20;
    const tiles = computePosterTiles(geometry(0), {
      rows: 1,
      cols: 3,
      sheetSize: [A4_W, A4_H],
      overlap,
    });
    const scale = tiles[0].matrix[0];
    const cellWidth = (400 / 3) * scale;
    // Edge tiles extend into one neighbour, the middle tile into two.
    expect(tiles[0].clip[2]).toBeCloseTo(cellWidth + overlap);
    expect(tiles[1].clip[2]).toBeCloseTo(cellWidth + 2 * overlap);
    expect(tiles[2].clip[2]).toBeCloseTo(cellWidth + overlap);
    for (const tile of tiles) {
      expect(tile.clip[2]).toBeLessThanOrEqual(tile.sheetWidth + 1e-6);
      expect(tile.clip[3]).toBeLessThanOrEqual(tile.sheetHeight + 1e-6);
    }
  });

  it('rejects an overlap that leaves no room for the page', () => {
    expect(() =>
      computePosterTiles(geometry(0), {
        rows: 1,
        cols: 3,
        sheetSize: [100, 100],
        overlap: 60,
      })
    ).toThrow();
  });

  it('follows the displayed page orientation in auto mode', () => {
    // A portrait page rotated 90 deg is displayed as landscape.
    const [tile] = computePosterTiles(geometry(90), {
      rows: 1,
      cols: 1,
      sheetSize: [A4_W, A4_H],
      orientation: 'auto',
    });
    expect(tile.sheetWidth).toBeGreaterThan(tile.sheetHeight);
  });

  it('keeps the natural tile size when no sheet size is given', () => {
    const tiles = computePosterTiles(geometry(0, A4_W, A4_H), {
      rows: 2,
      cols: 2,
    });
    for (const tile of tiles) {
      expect(tile.sheetWidth).toBeCloseTo(A4_W / 2);
      expect(tile.sheetHeight).toBeCloseTo(A4_H / 2);
      expect(tile.matrix[0]).toBe(1);
    }
  });
});

describe('posterizePdf', () => {
  it('produces vector tiles instead of bitmaps', async () => {
    const bytes = await sourcePdf([{ size: [A4_W, A4_H] }]);
    const doc = await posterizePdf(bytes, {
      rows: 2,
      cols: 2,
      sheetSize: [A4_W, A4_H],
    });

    expect(doc.getPageCount()).toBe(4);
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      expect(width).toBeCloseTo(A4_W);
      expect(height).toBeCloseTo(A4_H);
    }
    // The page is embedded once as a Form XObject shared by the 4 tiles,
    // and no tile is a rasterized image.
    const saved = await PDFDocument.load(await doc.save());
    expect(countStreams(saved, 'Form')).toBe(1);
    expect(countStreams(saved, 'Image')).toBe(0);
  });

  it('only posterizes the requested pages', async () => {
    const bytes = await sourcePdf([
      { size: [A4_W, A4_H] },
      { size: [A4_W, A4_H], rotation: 90 },
      { size: [A4_W, A4_H] },
    ]);
    const doc = await posterizePdf(bytes, {
      rows: 2,
      cols: 2,
      pageIndices: [1],
      sheetSize: [A4_W, A4_H],
    });
    expect(doc.getPageCount()).toBe(4);
    // Page 2 is displayed as landscape, so are its sheets.
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeGreaterThan(height);
  });
});
