export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const cells = (n: number): string => `calc(var(--k) * ${n})`;

/** Positions an element on the stage grid. Sizes and positions are in cells. */
export function place(node: HTMLElement, x: number, y: number, w?: number, h?: number): void {
  node.style.left = cells(x);
  node.style.top = cells(y);
  if (w !== undefined) node.style.width = cells(w);
  if (h !== undefined) node.style.height = cells(h);
}

/** Centres an element on a point on the stage grid. */
export function placeCenter(node: HTMLElement, cx: number, cy: number, w?: number, h?: number): void {
  place(node, cx, cy, w, h);
  node.classList.add('centered');
}

/** A font size in cells. Press Start 2P stays sharp when its size is a multiple of a cell. */
export function fontCells(node: HTMLElement, n: number): void {
  node.style.fontSize = cells(n);
}
