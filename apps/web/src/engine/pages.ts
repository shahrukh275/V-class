/**
 * Pages over a scrolling board. A teacher thinks in pages ("page 3 of the lesson"), but the board is one tall
 * surface: a page is therefore a **break line** at a y coordinate, and everything above the first break is page
 * one. Breaks are saved in the class, so a restored lesson keeps its pages.
 */
export interface BoardPage {
  index: number;
  from: number;
  to: number;
  count: number;
}

type Box = { geometry: { y: number; h: number } };

/** Breaks that survive a save/load: finite, positive, whole, sorted, unique. */
export function cleanBreaks(breaks: unknown): number[] {
  if (!Array.isArray(breaks)) return [];
  const seen = new Set<number>();
  for (const value of breaks) {
    const y = Math.round(Number(value));
    if (!Number.isFinite(y) || y <= 0) continue;
    seen.add(y);
  }
  return [...seen].sort((a, b) => a - b);
}

/** The pages a board has, with what each one holds. `bottom` is the end of the written page. */
export function pagesOf(objects: Box[], breaks: number[], bottom: number): BoardPage[] {
  const lines = cleanBreaks(breaks).filter((y) => y < bottom);
  const tops = objects.map((object) => object.geometry.y);
  return lines
    .concat(bottom)
    .map((edge, index) => {
      const from = index === 0 ? 0 : lines[index - 1];
      return {
        index,
        from,
        to: edge,
        count: tops.filter((y) => y >= from && y < edge).length,
      };
    })
    .filter((page) => page.to > page.from);
}

/** Which page an object's top belongs to, or -1 for an object that is not on the written page. */
export function pageAt(breaks: number[], bottom: number, y: number): number {
  const lines = cleanBreaks(breaks).filter((edge) => edge < bottom);
  let index = 0;
  for (const edge of lines) {
    if (y < edge) return index;
    index += 1;
  }
  return y < bottom ? index : -1;
}

export function addBreak(breaks: unknown, y: number): number[] {
  const line = Math.round(y);
  if (!Number.isFinite(line) || line <= 0) return cleanBreaks(breaks);
  return cleanBreaks([...cleanBreaks(breaks), line]);
}

export function removeBreak(breaks: unknown, index: number): number[] {
  const lines = cleanBreaks(breaks);
  if (index < 0 || index >= lines.length) return lines;
  return lines.filter((_, position) => position !== index);
}

export interface PageMovePlan {
  breaks: number[];
  /** how far an object at this y has to move to follow its page */
  shift: (y: number) => number;
}

/**
 * Move a page to another slot — one block past its neighbours instead of only trading with the one below.
 * The pages keep their heights and only the order changes, so the last seam still ends at `bottom` and no
 * object is lost: every object of page `p` moves by the distance between its old and its new top.
 */
export function movePagePlan(breaks: unknown, from: number, to: number, bottom: number): PageMovePlan | null {
  const seams = cleanBreaks(breaks);
  const lines = seams.filter((edge) => edge < bottom);
  const count = lines.length + 1;
  if (!Number.isInteger(from) || !Number.isInteger(to)) return null;
  if (from < 0 || from >= count || to < 0 || to >= count || from === to) return null;
  const tops = [0, ...lines];
  const heights = tops.map((top, index) => (index + 1 < count ? tops[index + 1] : bottom) - top);
  if (heights.some((height) => height <= 0)) return null;

  const order = tops.map((_, index) => index);
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  const newTops = new Map<number, number>();
  let cursor = 0;
  for (const page of order) {
    newTops.set(page, cursor);
    cursor += heights[page];
  }
  const next = order.slice(0, count - 1).map((page) => newTops.get(page)! + heights[page]);

  return {
    breaks: next.concat(seams.filter((edge) => edge >= bottom)),
    shift: (y: number) => {
      const page = tops.findIndex((top, index) => y >= top && y < (index + 1 < count ? tops[index + 1] : bottom));
      if (page < 0) return 0;
      return newTops.get(page)! - tops[page];
    },
  };
}

/**
 * Swap two adjacent pages. Page `index` and page `index + 1` trade places, so every object of the upper page
 * drops by the lower page's height and every object of the lower one rises by the upper page's height. Only the
 * break between them stays; the breaks further down follow the new heights.
 */
export function swapPages(
  breaks: unknown,
  index: number,
  bottom: number,
): { breaks: number[]; shift: (y: number) => number } | null {
  const lines = cleanBreaks(breaks).filter((edge) => edge < bottom);
  if (index < 0 || index >= lines.length) return null;
  const fromA = index === 0 ? 0 : lines[index - 1];
  const edge = lines[index];
  const fromB = edge;
  const toB = lines[index + 1] ?? bottom;
  const heightA = edge - fromA;
  const heightB = toB - fromB;
  if (heightA <= 0 || heightB <= 0) return null;

  const next = cleanBreaks(breaks).map((line, position) => {
    if (position < index) return line;
    if (position === index) return fromA + heightB;
    return line + heightB - heightA;
  });

  return {
    breaks: next,
    shift: (y: number) => {
      const page = y >= fromA && y < edge ? 0 : y >= fromB && y < toB ? 1 : -1;
      if (page === 0) return heightB;
      if (page === 1) return -heightA;
      return 0;
    },
  };
}

/** The part of the board one page covers, in board units, as an SVG `viewBox` needs it. */
export interface PageSlice {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A page as a picture. The board is `BOARD_WIDTH` wide, so a page slice is the whole width between its two seams —
 * the same edges `pagesOf` uses, which is what makes an exported page match the one the teacher moved.
 */
export function pageSlice(page: { from: number; to: number }, width: number): PageSlice {
  return { x: 0, y: page.from, w: width, h: Math.max(1, page.to - page.from) };
}

/** "পাতা ২ / ৫" or "page 2 / 5", written into the corner of an exported page. */
export function pageLabel(index: number, count: number, bn: boolean): string {
  const page = Math.max(1, Math.round(index) + 1);
  const total = Math.max(page, Math.round(count));
  return bn ? `পাতা ${page} / ${total}` : `page ${page} / ${total}`;
}
