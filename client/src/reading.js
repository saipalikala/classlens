const CONTEXT_CHARS = 400; // text sent from before and after the highlight

const blockOf = (node) => (node.nodeType === 1 ? node : node.parentElement)?.closest("[data-block]");

// PDF text comes in many small pieces, so join them with spaces.
function textOf(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts = [];
  while (walker.nextNode()) parts.push(walker.currentNode.data);
  return parts.join(" ").replace(/\s+/g, " ");
}

/** Where the highlight is, and the text around it. */
export function describeText(range, text) {
  const first = blockOf(range.startContainer);
  const last = blockOf(range.endContainer) ?? first;
  if (!first) return { context: text, place: "" };

  const before = document.createRange();
  before.setStart(first, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const after = document.createRange();
  after.setStart(range.endContainer, range.endOffset);
  after.setEnd(last, last.childNodes.length);

  // Short paragraphs say little on their own, so include the neighbours too.
  const neighbour = (el) => (el?.matches("[data-block]") ? textOf(el) : "");
  const left = `${neighbour(first.previousElementSibling)} ${textOf(before.cloneContents())}`.slice(-CONTEXT_CHARS);
  const right = `${textOf(after.cloneContents())} ${neighbour(last.nextElementSibling)}`.slice(0, CONTEXT_CHARS);
  return { place: first.dataset.place, context: `${left} ${text.slice(0, 600)} ${right}`.trim() };
}

/** The text on screen, for questions typed without highlighting anything. */
export function readScreen(container) {
  const view = container.getBoundingClientRect();
  const visible = [...container.querySelectorAll("[data-block]")].filter((el) => {
    const box = el.getBoundingClientRect();
    return box.height > 0 && box.bottom > view.top + 40 && box.top < view.bottom - 40;
  });
  // The block that fills most of the screen is the one being read.
  const shown = (el) =>
    Math.min(el.getBoundingClientRect().bottom, view.bottom) - Math.max(el.getBoundingClientRect().top, view.top);
  const main = visible.reduce((best, el) => (!best || shown(el) > shown(best) ? el : best), null);
  return { place: main?.dataset.place ?? "", context: visible.map(textOf).join("\n").slice(0, 3000) };
}
