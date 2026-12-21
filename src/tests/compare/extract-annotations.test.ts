import { describe, expect, it } from 'vitest';

import { extractPageModel } from '@/js/compare/engine/extract-page-model.ts';
import { comparePageModels } from '@/js/compare/engine/compare-page-models.ts';

function mockPage(annotations: Array<Record<string, unknown>>) {
  return {
    pageNumber: 1,
    getTextContent: async () => ({ items: [] as unknown[], styles: {} }),
    getAnnotations: async () => annotations,
    getOperatorList: async () => ({
      fnArray: [] as number[],
      argsArray: [] as unknown[][],
    }),
    commonObjs: { has: () => false, get: (): null => null },
  };
}

const viewport = {
  width: 600,
  height: 800,
  convertToViewportPoint: (x: number, y: number) => [x, 800 - y],
};

async function model(annotations: Array<Record<string, unknown>>) {
  return extractPageModel(mockPage(annotations) as never, viewport as never);
}

describe('compare annotation extraction', () => {
  it('reads contents and title from pdfjs v5 contentsObj/titleObj', async () => {
    const result = await model([
      {
        subtype: 'Text',
        rect: [100, 600, 124, 624],
        contentsObj: { str: ' Original note ', dir: 'ltr' },
        titleObj: { str: 'Alice', dir: 'ltr' },
      },
    ]);

    expect(result.annotations?.[0]).toMatchObject({
      contents: 'Original note',
      title: 'Alice',
    });
  });

  it('detects added highlights and edited sticky notes', async () => {
    const left = await model([
      {
        subtype: 'Text',
        rect: [100, 600, 124, 624],
        contentsObj: { str: 'Original sticky note text', dir: 'ltr' },
        titleObj: { str: 'Alice', dir: 'ltr' },
      },
    ]);
    const right = await model([
      {
        subtype: 'Text',
        rect: [100, 600, 124, 624],
        contentsObj: { str: 'Completely rewritten comment!', dir: 'ltr' },
        titleObj: { str: 'Carol', dir: 'ltr' },
      },
      {
        subtype: 'Highlight',
        rect: [72, 600, 250, 620],
        contentsObj: { str: 'New added highlight', dir: 'ltr' },
        titleObj: { str: 'Bob', dir: 'ltr' },
      },
    ]);

    const result = comparePageModels(left, right);

    expect(result.status).toBe('changed');
    expect(result.categorySummary.annotation).toBe(3);
    expect(result.changes.map((change) => change.description)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Completely rewritten comment!'),
        expect.stringContaining('New added highlight'),
      ])
    );
  });
});
