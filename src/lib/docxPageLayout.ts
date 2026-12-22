import { FLOAT_MARK, type FloatDrawing, type FloatItem, type FloatPara } from "./docxFloats";

/**
 * Page layout for a rendered Word file.
 *
 * The browser renderer starts a new page only at explicit breaks, so a text
 * that simply runs on to a second page in Word came out as one long page.
 * `paginateWordPages` cuts every page at the height its section defines
 * (page size and margins from sectPr), repeating the header and footer.
 * `placeFloats` then draws the floating objects of headers, footers and body
 * at the page positions Word stores.
 */

const cssPx = (v: string) => {
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return 0;
  return /pt$/.test(v) ? (n * 96) / 72 : /in$/.test(v) ? n * 96 : /cm$/.test(v) ? (n * 96) / 2.54 : /mm$/.test(v) ? (n * 96) / 25.4 : n;
};

const pageHeight = (page: HTMLElement) => cssPx(page.style.minHeight);
const overflows = (page: HTMLElement, limit: number) => page.offsetHeight > limit + 1;
const rowsOf = (table: HTMLTableElement) => Array.from(table.rows);

/** A table with the same look and columns but no rows, to continue a table on the next page. */
const emptyCopy = (table: HTMLTableElement) => {
  const copy = table.cloneNode(false) as HTMLTableElement;
  table.querySelectorAll(":scope > colgroup").forEach((c) => copy.appendChild(c.cloneNode(true)));
  return copy;
};
const addRow = (table: HTMLTableElement, row: HTMLElement, first = false) => {
  const from = row.parentElement!;
  let host: HTMLElement = table;
  if (from.tagName !== "TABLE") {
    host = (table.querySelector(`:scope > ${from.tagName.toLowerCase()}`) as HTMLElement) ?? table.appendChild(from.cloneNode(false) as HTMLElement);
  }
  if (first) host.insertBefore(row, host.firstChild); else host.appendChild(row);
};

export interface PageEdges { header?: HTMLElement | null; footer?: HTMLElement | null }

/** Splits one over-long page; returns the page that received the rest, or null when nothing more can move. */
function splitPage(page: HTMLElement, laterEdges?: PageEdges): HTMLElement | null {
  const limit = pageHeight(page);
  if (!limit || !overflows(page, limit)) return null;
  const articles = Array.from(page.children).filter((c): c is HTMLElement => c.tagName === "ARTICLE");
  if (!articles.length) return null;
  const tails: HTMLElement[] = [];
  let moved = 0;
  let crossing: HTMLElement | undefined; // the block that did not fit (first block of the next page)
  let home: HTMLElement | undefined; // the article it came from
  let done = false;
  for (let ai = articles.length - 1; ai >= 0 && !done; ai--) {
    const art = articles[ai];
    const tail = art.cloneNode(false) as HTMLElement;
    tails.unshift(tail);
    while (art.lastElementChild) {
      const isFirstBlock = ai === 0 && art.children.length === 1;
      if (isFirstBlock) { done = true; break; }
      const child = art.lastElementChild as HTMLElement;
      tail.insertBefore(child, tail.firstChild);
      moved++;
      crossing = child; home = art;
      if (!overflows(page, limit)) { done = true; break; }
    }
    if (!art.children.length && !done) art.remove();
  }
  // Fill the rest of the page with the rows of a table that crossed the edge.
  if (crossing instanceof HTMLTableElement && home && !overflows(page, limit) && rowsOf(crossing).length > 1) {
    const head = emptyCopy(crossing);
    home.appendChild(head);
    while (rowsOf(crossing).length > 1) {
      const row = rowsOf(crossing)[0];
      addRow(head, row);
      if (overflows(page, limit)) { addRow(crossing, row, true); break; }
    }
    if (!rowsOf(head).length) head.remove();
  }
  // A single table taller than the page: continue its last rows on the next page.
  if (overflows(page, limit)) {
    const only = articles[0].lastElementChild;
    if (only instanceof HTMLTableElement && rowsOf(only).length > 1) {
      const rest = emptyCopy(only);
      while (overflows(page, limit) && rowsOf(only).length > 1) {
        const rows = rowsOf(only);
        addRow(rest, rows[rows.length - 1], true);
        moved++;
      }
      tails[0].insertBefore(rest, tails[0].firstChild);
    }
  }
  if (!moved) return null;
  const next = page.cloneNode(false) as HTMLElement;
  const header = laterEdges ? laterEdges.header : page.querySelector<HTMLElement>(":scope > header");
  const footer = laterEdges ? laterEdges.footer : page.querySelector<HTMLElement>(":scope > footer");
  if (header) next.appendChild(header.cloneNode(true));
  tails.filter((t) => t.children.length).forEach((t) => next.appendChild(t));
  if (footer) next.appendChild(footer.cloneNode(true));
  page.after(next);
  return next;
}

/**
 * Cuts over-long pages to their real height. `later` gives, per rendered page,
 * the header/footer for continuation pages when the first page of a section
 * has its own ("different first page").
 */
export function paginateWordPages(container: HTMLElement, className: string, later?: PageEdges[]) {
  const pages = Array.from(container.querySelectorAll<HTMLElement>(`section.${className}`));
  pages.forEach((first, i) => {
    let page: HTMLElement | null = first;
    for (let guard = 0; page && guard < 500; guard++) page = splitPage(page, later?.[i]);
  });
  return container.querySelectorAll(`section.${className}`).length;
}

// ---------- floating objects ----------
const px = (n: number) => `${+n.toFixed(2)}px`;

function textBlock(paras: FloatPara[], item: FloatItem) {
  const box = document.createElement("div");
  const [l, t, r, b] = item.inset ?? [0, 0, 0, 0];
  Object.assign(box.style, {
    position: "absolute", inset: "0", boxSizing: "border-box", padding: `${px(t)} ${px(r)} ${px(b)} ${px(l)}`,
    display: "flex", flexDirection: "column", justifyContent: item.vAlign === "center" ? "center" : item.vAlign === "bottom" ? "flex-end" : "flex-start",
    color: "#000", fontFamily: "Arial, sans-serif", textIndent: "0", overflow: "visible",
  });
  for (const p of paras) {
    const el = document.createElement("div");
    el.dir = p.rtl ? "rtl" : "ltr";
    Object.assign(el.style, {
      margin: `${p.before}pt 0 ${p.after}pt`, textAlign: p.align, whiteSpace: "pre-wrap", overflowWrap: "break-word",
      lineHeight: p.lineHeight ?? "normal", minHeight: `${(p.runs.find((r) => r.size)?.size ?? 10) * 1.15}pt`,
    });
    for (const r of p.runs) {
      if (r.image) {
        const img = document.createElement("img");
        img.src = r.image.src;
        Object.assign(img.style, { display: "inline-block", width: px(r.image.w), height: px(r.image.h), maxWidth: "none", verticalAlign: "bottom" });
        el.appendChild(img);
        continue;
      }
      const span = document.createElement("span");
      if (r.br) span.appendChild(document.createElement("br"));
      else span.textContent = r.text ?? "";
      Object.assign(span.style, {
        fontSize: `${r.size ?? 10}pt`, fontWeight: r.bold ? "700" : "400", fontStyle: r.italic ? "italic" : "normal",
        textDecoration: r.underline ? "underline" : "none", color: r.color ?? "inherit", backgroundColor: r.highlight ?? "",
      });
      if (r.font) span.style.fontFamily = `"${r.font.replace(/"/g, "")}", Arial, sans-serif`;
      el.appendChild(span);
    }
    box.appendChild(el);
  }
  return box;
}

function drawItem(it: FloatItem) {
  const el = document.createElement("div");
  Object.assign(el.style, { position: "absolute", left: px(it.x), top: px(it.y), width: px(it.w), height: px(it.h), boxSizing: "border-box" });
  if (it.shape === "line") {
    const weight = Math.max(1, it.strokeW ?? 1);
    const length = Math.hypot(it.w, it.h);
    const angle = (Math.atan2(it.flipV ? -it.h : it.h, it.flipH ? -it.w : it.w) * 180) / Math.PI;
    const x0 = it.flipH ? it.x + it.w : it.x, y0 = it.flipV ? it.y + it.h : it.y;
    Object.assign(el.style, { left: px(x0), top: px(y0 - weight / 2), width: px(length), height: px(weight), background: it.stroke ?? "#000", transformOrigin: `0 ${px(weight / 2)}` });
    if (Math.abs(angle) > 0.01) el.style.transform = `rotate(${+angle.toFixed(3)}deg)`;
    return el;
  }
  const transform = [it.rot ? `rotate(${it.rot}deg)` : "", it.flipH ? "scaleX(-1)" : "", it.flipV ? "scaleY(-1)" : ""].filter(Boolean).join(" ");
  if (transform) el.style.transform = transform;
  if (it.shape === "ellipse") el.style.borderRadius = "50%";
  if (it.shape === "round") el.style.borderRadius = px(Math.min(it.w, it.h) / 6);
  if (it.fill) el.style.background = it.fill;
  if (it.stroke) el.style.border = `${px(Math.max(1, it.strokeW ?? 1))} solid ${it.stroke}`;
  if (it.image) {
    const [l, t, r, b] = it.crop ?? [0, 0, 0, 0];
    const sx = 1 / Math.max(0.01, 1 - l - r), sy = 1 / Math.max(0.01, 1 - t - b);
    const img = document.createElement("img");
    img.src = it.image;
    img.alt = "";
    Object.assign(img.style, {
      position: "absolute", left: `${-l * sx * 100}%`, top: `${-t * sy * 100}%`, width: `${sx * 100}%`, height: `${sy * 100}%`,
      maxWidth: "none", maxHeight: "none", display: "block",
    });
    el.style.overflow = "hidden";
    el.appendChild(img);
  }
  if (it.text?.length) el.appendChild(textBlock(it.text, it));
  return el;
}

/** Where a floating object sits on its page, in page pixels. */
export function floatPosition(
  d: Pick<FloatDrawing, "relH" | "relV" | "offX" | "offY" | "alignH" | "alignV" | "w" | "h">,
  page: { w: number; h: number; left: number; right: number; top: number; bottom: number },
  anchor: { x: number; lineTop: number; column?: { left: number; width: number } },
) {
  const text = anchor.column ?? { left: page.left, width: page.w - page.left - page.right };
  const hArea = d.relH === "page" ? { left: 0, width: page.w }
    : d.relH === "leftMargin" || d.relH === "insideMargin" ? { left: 0, width: page.left }
    : d.relH === "rightMargin" || d.relH === "outsideMargin" ? { left: page.w - page.right, width: page.right }
    : d.relH === "character" ? { left: anchor.x, width: 0 }
    : d.relH === "margin" ? { left: page.left, width: page.w - page.left - page.right }
    : text;
  const vArea = d.relV === "page" ? { top: 0, height: page.h }
    : d.relV === "margin" ? { top: page.top, height: page.h - page.top - page.bottom }
    : d.relV === "topMargin" ? { top: 0, height: page.top }
    : d.relV === "bottomMargin" ? { top: page.h - page.bottom, height: page.bottom }
    : { top: anchor.lineTop, height: 0 };
  const x = d.alignH === "center" ? hArea.left + (hArea.width - d.w) / 2
    : d.alignH === "right" || d.alignH === "outside" ? hArea.left + hArea.width - d.w
    : d.alignH === "left" || d.alignH === "inside" ? hArea.left
    : hArea.left + d.offX;
  const y = d.alignV === "center" ? vArea.top + (vArea.height - d.h) / 2
    : d.alignV === "bottom" || d.alignV === "outside" ? vArea.top + vArea.height - d.h
    : d.alignV === "top" || d.alignV === "inside" ? vArea.top
    : vArea.top + d.offY;
  return { x, y };
}

/** Replaces the anchor markers left by the prep step with the real drawings. */
export function placeFloats(container: HTMLElement, floats: Map<number, FloatDrawing>) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) if ((walker.currentNode.textContent ?? "").includes("\uE200")) nodes.push(walker.currentNode as Text);
  const anchors: HTMLElement[] = [];
  for (const node of nodes) {
    const text = node.textContent ?? "";
    const frag = document.createDocumentFragment();
    let at = 0;
    for (const m of text.matchAll(FLOAT_MARK)) {
      frag.append(document.createTextNode(text.slice(at, m.index)));
      const a = document.createElement("span");
      a.dataset.float = m[1];
      anchors.push(a);
      frag.append(a);
      at = m.index! + m[0].length;
    }
    frag.append(document.createTextNode(text.slice(at)));
    node.replaceWith(frag);
  }
  // Measure everything first, then draw, so one drawing never moves the next anchor.
  const jobs = anchors.map((a) => {
    const d = floats.get(Number(a.dataset.float));
    const page = a.closest<HTMLElement>("section");
    if (!d || !page) return undefined;
    if (d.inline) return { a, d, page, x: 0, y: 0 };
    const pr = page.getBoundingClientRect();
    const scale = pr.width / (page.offsetWidth || 1) || 1;
    const cs = getComputedStyle(page);
    const ar = a.getBoundingClientRect();
    const line = (a.closest("p") ?? a).getBoundingClientRect();
    const cell = a.closest("td, th")?.getBoundingClientRect();
    const pos = floatPosition(d, {
      w: page.offsetWidth, h: pageHeight(page) || page.offsetHeight,
      left: parseFloat(cs.paddingLeft) || 0, right: parseFloat(cs.paddingRight) || 0, top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0,
    }, {
      x: (ar.left - pr.left) / scale, lineTop: (line.top - pr.top) / scale,
      column: cell ? { left: (cell.left - pr.left) / scale, width: cell.width / scale } : undefined,
    });
    return { a, d, page, ...pos };
  });
  for (const job of jobs) {
    if (!job) continue;
    const { a, d, page } = job;
    const edge = a.closest("header") ? "header" : a.closest("footer") ? "footer" : "body";
    let host: HTMLElement;
    if (d.inline) {
      host = a;
      Object.assign(a.style, { display: "inline-block", position: "relative", width: px(d.w), height: px(d.h), verticalAlign: "bottom" });
    } else {
      host = document.createElement("div");
      Object.assign(host.style, { position: "absolute", left: px(job.x), top: px(job.y), width: px(d.w), height: px(d.h), zIndex: d.behind ? "-1" : edge === "body" ? "2" : "0", pointerEvents: "none" });
      // Header and footer objects stay under the body text, as in Word.
      // The page is its own layer, so "behind text" objects stay above the white paper.
      page.style.zIndex = page.style.zIndex || "0";
      page.appendChild(host);
    }
    host.dataset.floatEdge = edge;
    d.items.forEach((it) => host.appendChild(drawItem(it)));
  }
}
