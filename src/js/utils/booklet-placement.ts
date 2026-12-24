import { degrees, type PDFPage } from 'pdf-lib';

interface BookletSlot {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function drawBookletPage(
  outputPage: PDFPage,
  sourcePage: PDFPage,
  slot: BookletSlot,
  additionalRotation = 0
): Promise<void> {
  const embeddedPage = await outputPage.doc.embedPage(sourcePage);
  const sourceRotation = sourcePage.getRotation().angle;
  const pageRotation = sourceRotation % 90 === 0 ? sourceRotation : 0;
  const clockwiseAngle =
    (((pageRotation + additionalRotation) % 360) + 360) % 360;

  const { width: sourceWidth, height: sourceHeight } = embeddedPage;
  const swapsDimensions = clockwiseAngle === 90 || clockwiseAngle === 270;
  const rotatedWidth = swapsDimensions ? sourceHeight : sourceWidth;
  const rotatedHeight = swapsDimensions ? sourceWidth : sourceHeight;
  const scale = Math.min(
    slot.width / rotatedWidth,
    slot.height / rotatedHeight
  );
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  let x = slot.x + (slot.width - rotatedWidth * scale) / 2;
  let y = slot.y + (slot.height - rotatedHeight * scale) / 2;

  switch (clockwiseAngle) {
    case 90:
      y += width;
      break;
    case 180:
      x += width;
      y += height;
      break;
    case 270:
      x += height;
      break;
  }

  outputPage.drawPage(embeddedPage, {
    x,
    y,
    width,
    height,
    rotate: degrees(-clockwiseAngle),
  });
}
