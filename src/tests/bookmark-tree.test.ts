import { describe, expect, it } from 'vitest';

import {
  findBookmark,
  moveBookmark,
  repairImportedTree,
} from '../js/utils/bookmark-tree';
import type { BookmarkDropTarget, BookmarkNode, BookmarkTree } from '@/types';

function node(id: number, ...children: BookmarkNode[]): BookmarkNode {
  return {
    id,
    title: `Bookmark ${id}`,
    page: id,
    children,
    color: null,
    style: null,
    destX: null,
    destY: null,
    zoom: null,
  };
}

function outline(tree: BookmarkTree | null): string {
  return (tree ?? [])
    .map(({ id, children }) =>
      children.length ? `${id}(${outline(children)})` : `${id}`
    )
    .join(' ');
}

function countIds(tree: BookmarkTree): number[] {
  return tree.flatMap(({ id, children }) => [id, ...countIds(children)]);
}

const tree = () => [node(1, node(11, node(111)), node(12)), node(2), node(3)];
const nowhere: BookmarkDropTarget = {
  parentId: null,
  previousId: null,
  nextId: null,
};

describe('moveBookmark', () => {
  it('moves a bookmark into one without children', () => {
    const moved = moveBookmark(tree(), 3, { ...nowhere, parentId: 2 });
    expect(outline(moved)).toBe('1(11(111) 12) 2(3)');
  });

  it('moves a nested bookmark to the top level with its children', () => {
    const moved = moveBookmark(tree(), 11, { ...nowhere, nextId: 2 });
    expect(outline(moved)).toBe('1(12) 11(111) 2 3');
  });

  it('moves a bookmark between parents and across several levels', () => {
    const moved = moveBookmark(tree(), 2, {
      parentId: 11,
      previousId: 111,
      nextId: null,
    });
    expect(outline(moved)).toBe('1(11(111 2) 12) 3');
  });

  it('reorders in both directions within a level', () => {
    const down = moveBookmark(tree(), 1, { ...nowhere, previousId: 3 });
    expect(outline(down)).toBe('2 3 1(11(111) 12)');
    const up = moveBookmark(tree(), 3, { ...nowhere, nextId: 1 });
    expect(outline(up)).toBe('3 1(11(111) 12) 2');
  });

  it('stays next to the visible neighbour when others are hidden', () => {
    const moved = moveBookmark(tree(), 3, { ...nowhere, previousId: 1 });
    expect(outline(moved)).toBe('1(11(111) 12) 3 2');
  });

  it('refuses to move a bookmark into itself or its own children', () => {
    expect(moveBookmark(tree(), 1, { ...nowhere, parentId: 1 })).toBeNull();
    expect(moveBookmark(tree(), 1, { ...nowhere, parentId: 111 })).toBeNull();
  });

  it('refuses unknown bookmarks and parents', () => {
    expect(moveBookmark(tree(), 99, nowhere)).toBeNull();
    expect(moveBookmark(tree(), 1, { ...nowhere, parentId: 99 })).toBeNull();
  });

  it('leaves the original tree untouched', () => {
    const original = tree();
    moveBookmark(original, 11, { ...nowhere, parentId: 3 });
    expect(outline(original)).toBe(outline(tree()));
  });

  it('never loses or duplicates bookmarks in thousands of random moves', () => {
    let seed = 7;
    const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
    let current: BookmarkTree = Array.from({ length: 40 }, (_, i) =>
      node(i + 1)
    );
    const ids = countIds(current);
    let applied = 0;
    for (let i = 0; i < 5000; i++) {
      const id = ids[random(ids.length)];
      const parentId = random(4) ? ids[random(ids.length)] : null;
      const siblings =
        parentId === null ? current : findBookmark(current, parentId)!.children;
      const neighbour = siblings[random(siblings.length + 1)]?.id ?? null;
      const inside = countIds([findBookmark(current, id)!]);
      const moved = moveBookmark(current, id, {
        ...nowhere,
        parentId,
        nextId: neighbour,
      });
      expect(moved === null).toBe(
        parentId !== null && inside.includes(parentId)
      );
      if (!moved) continue;
      applied++;
      current = moved;
      expect(countIds(current).sort((a, b) => a - b)).toEqual(ids);
    }
    expect(applied).toBeGreaterThan(2000);
  });
});

describe('repairImportedTree', () => {
  it('gives every bookmark a unique id and a children list', () => {
    const imported = JSON.parse(
      '[{"id":1,"title":"a"},{"id":1,"children":[{"id":"x"},{}]},{"id":0,"children":null}]'
    ) as BookmarkTree;
    const ids = countIds(repairImportedTree(imported));
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
    expect(ids[0]).toBe(1);
    expect(ids.every((id) => typeof id === 'number' && id > 0)).toBe(true);
  });
});
