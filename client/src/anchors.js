// An anchor remembers where a highlight is, in a form that can be saved:
// { view, start: { block, offset }, end: { block, offset }, y }
// "block" counts paragraphs, PDF pages or code lines; "offset" counts characters inside it;
// "y" is how far down the first block it sits (0-1), which works even before a PDF page is drawn.

const BLOCKS = "[data-block], [data-line]";

export const blocksIn = (root) => [...root.querySelectorAll(BLOCKS)];

const blockOf = (node) => (node.nodeType === 1 ? node : node.parentElement)?.closest(BLOCKS);

function offsetIn(block, node, offset) {
  const before = document.createRange();
  before.setStart(block, 0);
  before.setEnd(node, offset);
  return before.toString().length;
}

/** Highlighted text -> anchor */
export function toAnchor(range, root, view) {
  const blocks = blocksIn(root);
  const first = blockOf(range.startContainer);
  const last = blockOf(range.endContainer) ?? first;
  if (!first) return undefined;
  const box = first.getBoundingClientRect();
  const line = range.getClientRects()[0] ?? range.getBoundingClientRect();
  return {
    view,
    start: { block: blocks.indexOf(first), offset: offsetIn(first, range.startContainer, range.startOffset) },
    end: { block: blocks.indexOf(last), offset: offsetIn(last, range.endContainer, range.endOffset) },
    y: Math.min(Math.max((line.top - box.top) / box.height, 0), 1),
  };
}

/** A place in the margin, with nothing highlighted -> anchor */
export function anchorAt(clientY, root, view) {
  const blocks = blocksIn(root);
  const found = blocks.findIndex((b) => b.getBoundingClientRect().bottom > clientY);
  const block = found === -1 ? Math.max(blocks.length - 1, 0) : found;
  const box = blocks[block]?.getBoundingClientRect();
  const y = box?.height ? Math.min(Math.max((clientY - box.top) / box.height, 0), 1) : 0;
  return { view, start: { block, offset: 0 }, end: { block, offset: 0 }, y };
}

function locate(block, offset) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let left = offset;
  while (walker.nextNode()) {
    const { length } = walker.currentNode.data;
    if (left <= length) return [walker.currentNode, left];
    left -= length;
  }
  return null;
}

const letters = (text) => text.replace(/\s+/g, "");

/** Anchor -> highlighted text, or null when that text isn't on the page (not drawn yet, or changed since). */
export function toRange({ anchor, selection, general }, blocks) {
  if (!anchor || general) return null;
  const start = blocks[anchor.start.block] && locate(blocks[anchor.start.block], anchor.start.offset);
  const end = blocks[anchor.end.block] && locate(blocks[anchor.end.block], anchor.end.offset);
  if (!start || !end) return null;
  const range = document.createRange();
  range.setStart(...start);
  range.setEnd(...end);
  return letters(range.toString()) === letters(selection) ? range : null;
}

/** How far down the page an anchor is, in pixels from the top of `origin`. */
export function topOf(anchor, blocks, origin) {
  const box = blocks[anchor?.start.block]?.getBoundingClientRect();
  return box ? box.top - origin.getBoundingClientRect().top + box.height * anchor.y : 0;
}
