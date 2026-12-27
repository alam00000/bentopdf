import type { BookmarkDropTarget, BookmarkNode, BookmarkTree } from '@/types';

function findSiblings(
  nodes: BookmarkNode[],
  id: number
): BookmarkNode[] | null {
  if (nodes.some((node) => node.id === id)) return nodes;
  for (const node of nodes) {
    const siblings = findSiblings(node.children, id);
    if (siblings) return siblings;
  }
  return null;
}

export function findBookmark(
  tree: BookmarkTree,
  id: number
): BookmarkNode | null {
  return findSiblings(tree, id)?.find((node) => node.id === id) ?? null;
}

export function moveBookmark(
  tree: BookmarkTree,
  id: number,
  { parentId, previousId, nextId }: BookmarkDropTarget
): BookmarkTree | null {
  const moved: BookmarkTree = structuredClone(tree);
  const source = findSiblings(moved, id);
  if (!source) return null;

  const [node] = source.splice(
    source.findIndex((sibling) => sibling.id === id),
    1
  );
  const target =
    parentId === null ? moved : findBookmark(moved, parentId)?.children;
  if (!target) return null;

  const next = target.findIndex((sibling) => sibling.id === nextId);
  const previous = target.findIndex((sibling) => sibling.id === previousId);
  const index =
    next !== -1 ? next : previous !== -1 ? previous + 1 : target.length;
  target.splice(index, 0, node);
  return moved;
}

export function repairImportedTree(
  nodes: BookmarkTree,
  usedIds = new Set<number>()
): BookmarkTree {
  for (const node of nodes) {
    if (!Number.isFinite(node.id) || !node.id || usedIds.has(node.id)) {
      node.id = Date.now() + Math.random();
    }
    usedIds.add(node.id);
    node.children = Array.isArray(node.children) ? node.children : [];
    repairImportedTree(node.children, usedIds);
  }
  return nodes;
}
