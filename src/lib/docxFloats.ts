import type PizZip from "pizzip";

/**
 * Reads every floating object of a Word part (pictures, grouped pictures,
 * text boxes, lines, shapes; DrawingML and legacy VML) into plain data, and
 * leaves a tiny text marker where it was anchored. The page layout step
 * (docxPageLayout.ts) then draws each object as ordinary HTML at the exact
 * page position Word stores, so nothing depends on what the browser renderer
 * happens to support. Render-only: the Word download never passes through here.
 */

export interface FloatRun {
  text?: string;
  br?: boolean;
  image?: { src: string; w: number; h: number };
  size?: number; // pt
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  font?: string;
  highlight?: string;
}
export interface FloatPara {
  align: "start" | "end" | "center" | "justify";
  rtl: boolean;
  before: number; // pt
  after: number; // pt
  lineHeight?: string;
  runs: FloatRun[];
}
export interface FloatItem {
  x: number; y: number; w: number; h: number; // px, relative to the drawing's top-left
  rot?: number;
  flipH?: boolean;
  flipV?: boolean;
  shape: "rect" | "ellipse" | "round" | "line";
  image?: string;
  crop?: [number, number, number, number];
  fill?: string;
  stroke?: string;
  strokeW?: number; // px
  text?: FloatPara[];
  inset?: [number, number, number, number]; // px: left, top, right, bottom
  vAlign?: "top" | "center" | "bottom";
}
export interface FloatDrawing {
  inline: boolean;
  behind: boolean;
  w: number; h: number; // px
  relH: string; relV: string;
  offX: number; offY: number; // px
  alignH?: string; alignV?: string;
  items: FloatItem[];
}

export const FLOAT_MARK = /\uE200(\d+)\uE201/g;
const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const EMU = 9525; // EMU per CSS pixel

type El = Element;
const els = (el: El | null | undefined): El[] =>
  el ? (Array.from(el.childNodes).filter((n) => n.nodeType === 1) as El[]) : [];
const kids = (el: El | null | undefined, name: string) => els(el).filter((e) => e.localName === name);
const kid = (el: El | null | undefined, name: string): El | undefined => kids(el, name)[0];
const desc = (el: El | null | undefined, name: string): El[] =>
  el ? (Array.from(el.getElementsByTagNameNS("*", name)) as El[]) : [];
const attr = (el: El | null | undefined, name: string): string | null => {
  if (!el) return null;
  for (let i = 0; i < el.attributes.length; i++) {
    const a = el.attributes[i];
    if ((a.localName || a.name.split(":").pop()) === name) return a.value;
  }
  return null;
};
const num = (v: string | null | undefined, fallback = 0) => {
  const n = Number(v);
  return v != null && v !== "" && Number.isFinite(n) ? n : fallback;
};
const hasAncestor = (el: El, names: string[]) => {
  for (let n = el.parentNode as El | null; n && n.nodeType === 1; n = n.parentNode as El | null) {
    if (names.includes(n.localName)) return true;
  }
  return false;
};

// ---------- colours ----------
const NAMED: Record<string, string> = {
  black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00",
  gray: "#808080", grey: "#808080", silver: "#c0c0c0", navy: "#000080", maroon: "#800000", olive: "#808000",
  teal: "#008080", purple: "#800080", aqua: "#00ffff", fuchsia: "#ff00ff", lime: "#00ff00",
  cyan: "#00ffff", magenta: "#ff00ff", darkBlue: "#00008b", darkCyan: "#008b8b", darkGreen: "#006400",
  darkMagenta: "#8b008b", darkRed: "#8b0000", darkYellow: "#808000", darkGray: "#a9a9a9", lightGray: "#d3d3d3",
};
const hexToRgb = (hex: string): [number, number, number] | null => {
  let h = hex.replace("#", "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};
const css = (rgb: [number, number, number], alpha = 1) =>
  alpha >= 1 ? `rgb(${rgb.map(Math.round).join(",")})` : `rgba(${rgb.map(Math.round).join(",")},${+alpha.toFixed(3)})`;
/** "#1F3864", "red", "black [3213]" (VML) or "1F3864" (Word) to a CSS colour. */
export const wordColor = (v: string | null | undefined): string | undefined => {
  if (!v) return undefined;
  const token = v.trim().split(/\s+/)[0];
  if (!token || token === "auto" || token === "none") return undefined;
  const rgb = hexToRgb(NAMED[token] ?? token);
  return rgb ? css(rgb) : undefined;
};

// ---------- text formatting ----------
interface RunFmt {
  size?: number; sizeCs?: number; bold?: boolean; boldCs?: boolean; italic?: boolean; underline?: boolean;
  color?: string; font?: string; fontCs?: string; highlight?: string; rtl?: boolean;
}
interface ParaFmt { jc?: string; bidi?: boolean; before?: number; after?: number; line?: number; lineRule?: string }
const toggle = (el: El | undefined) => (el ? !["0", "false", "off"].includes(attr(el, "val") ?? "1") : undefined);
const clean = <T extends object>(o: T): T => {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined || o[k] === null) delete o[k];
  return o;
};
const readRun = (rPr: El | undefined): RunFmt => {
  if (!rPr) return {};
  const fonts = kid(rPr, "rFonts");
  const u = kid(rPr, "u");
  const sz = kid(rPr, "sz"), szCs = kid(rPr, "szCs");
  return clean<RunFmt>({
    size: sz ? num(attr(sz, "val")) / 2 : undefined,
    sizeCs: szCs ? num(attr(szCs, "val")) / 2 : undefined,
    bold: toggle(kid(rPr, "b")),
    boldCs: toggle(kid(rPr, "bCs")),
    italic: toggle(kid(rPr, "i")),
    underline: u ? (attr(u, "val") ?? "single") !== "none" : undefined,
    color: kid(rPr, "color") ? wordColor(attr(kid(rPr, "color"), "val")) ?? "" : undefined,
    font: attr(fonts, "ascii") ?? attr(fonts, "hAnsi") ?? undefined,
    fontCs: attr(fonts, "cs") ?? undefined,
    highlight: kid(rPr, "highlight") ? wordColor(attr(kid(rPr, "highlight"), "val")) ?? "" : undefined,
    rtl: toggle(kid(rPr, "rtl")),
  });
};
const readPara = (pPr: El | undefined): ParaFmt => {
  if (!pPr) return {};
  const sp = kid(pPr, "spacing");
  return clean<ParaFmt>({
    jc: attr(kid(pPr, "jc"), "val") ?? undefined,
    bidi: toggle(kid(pPr, "bidi")),
    before: sp && attr(sp, "before") != null ? num(attr(sp, "before")) / 20 : undefined,
    after: sp && attr(sp, "after") != null ? num(attr(sp, "after")) / 20 : undefined,
    line: sp && attr(sp, "line") != null ? num(attr(sp, "line")) : undefined,
    lineRule: sp ? attr(sp, "lineRule") ?? undefined : undefined,
  });
};

interface StyleDef { basedOn?: string; run: RunFmt; para: ParaFmt }

export class FloatContext {
  private styles = new Map<string, StyleDef>();
  private defaults: StyleDef = { run: {}, para: {} };
  private defaultPara?: string;
  private theme: Record<string, string> = {};
  private images = new Map<string, string | null>();
  private rels = new Map<string, Map<string, string>>();
  private count = 0;
  readonly floats = new Map<number, FloatDrawing>();

  constructor(private zip: PizZip, private parse: (xml: string) => Document | null) {
    const styles = this.read("word/styles.xml");
    if (styles) {
      const dd = desc(styles.documentElement, "docDefaults")[0];
      this.defaults = {
        run: readRun(kid(kid(dd, "rPrDefault"), "rPr")),
        para: readPara(kid(kid(dd, "pPrDefault"), "pPr")),
      };
      for (const s of desc(styles.documentElement, "style")) {
        const id = attr(s, "styleId");
        if (!id) continue;
        this.styles.set(id, { basedOn: attr(kid(s, "basedOn"), "val") ?? undefined, run: readRun(kid(s, "rPr")), para: readPara(kid(s, "pPr")) });
        if (attr(s, "type") === "paragraph" && ["1", "true"].includes(attr(s, "default") ?? "")) this.defaultPara = id;
      }
    }
    const themePath = Object.keys(zip.files).find((n) => /^word\/theme\/theme\d*\.xml$/.test(n));
    const theme = themePath ? this.read(themePath) : null;
    for (const c of els(desc(theme?.documentElement, "clrScheme")[0])) {
      const v = attr(kid(c, "srgbClr"), "val") ?? attr(kid(c, "sysClr"), "lastClr");
      if (v) this.theme[c.localName] = `#${v}`;
    }
  }

  private read(path: string) {
    const xml = this.zip.file(path)?.asText();
    return xml ? this.parse(xml) : null;
  }

  private style(id: string | null | undefined): StyleDef {
    const out: StyleDef = { run: {}, para: {} };
    const chain: StyleDef[] = [];
    for (let s = id ? this.styles.get(id) : undefined, guard = 0; s && guard < 20; s = s.basedOn ? this.styles.get(s.basedOn) : undefined, guard++) chain.unshift(s);
    for (const s of chain) { Object.assign(out.run, s.run); Object.assign(out.para, s.para); }
    return out;
  }

  private relsOf(part: string) {
    let map = this.rels.get(part);
    if (!map) {
      map = new Map();
      const doc = this.read(part.replace(/^(.*\/)?([^/]+)$/, "$1_rels/$2.rels"));
      for (const r of desc(doc?.documentElement, "Relationship")) {
        if (attr(r, "TargetMode") === "External") continue;
        const id = attr(r, "Id"), target = attr(r, "Target");
        if (!id || !target) continue;
        const parts = (target.startsWith("/") ? target.slice(1) : `word/${target}`).split("/");
        const path: string[] = [];
        for (const p of parts) { if (p === "..") path.pop(); else if (p !== ".") path.push(p); }
        map.set(id, path.join("/"));
      }
      this.rels.set(part, map);
    }
    return map;
  }

  /** The picture behind a relationship id as a data URL (null when the browser cannot show the format). */
  image(part: string, relId: string | null): string | null {
    const path = relId ? this.relsOf(part).get(relId) : undefined;
    if (!path) return null;
    if (!this.images.has(path)) {
      const ext = path.split(".").pop()?.toLowerCase() ?? "";
      const mime = ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", svg: "image/svg+xml", webp: "image/webp" } as Record<string, string>)[ext];
      const file = mime ? this.zip.file(path) : null;
      let url: string | null = null;
      if (file && mime) {
        const bytes = file.asUint8Array();
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
        url = `data:${mime};base64,${btoa(bin)}`;
      }
      this.images.set(path, url);
    }
    return this.images.get(path) ?? null;
  }

  // ---------- DrawingML colours ----------
  private color(holder: El | undefined): string | undefined {
    const c = els(holder).find((e) => ["srgbClr", "schemeClr", "sysClr", "prstClr"].includes(e.localName));
    if (!c) return undefined;
    const map: Record<string, string> = { bg1: "lt1", tx1: "dk1", bg2: "lt2", tx2: "dk2" };
    const raw = c.localName === "srgbClr" ? `#${attr(c, "val")}`
      : c.localName === "sysClr" ? `#${attr(c, "lastClr") ?? "000000"}`
      : c.localName === "schemeClr" ? this.theme[map[attr(c, "val") ?? ""] ?? attr(c, "val") ?? ""] ?? "#000000"
      : NAMED[attr(c, "val") ?? ""] ?? "#000000";
    let rgb = hexToRgb(raw) ?? [0, 0, 0];
    let alpha = 1;
    for (const m of els(c)) {
      const v = num(attr(m, "val"), 100000) / 100000;
      if (m.localName === "alpha") alpha = v;
      else if (m.localName === "lumMod" || m.localName === "shade") rgb = rgb.map((x) => x * v) as typeof rgb;
      else if (m.localName === "lumOff") rgb = rgb.map((x) => Math.min(255, x + 255 * v)) as typeof rgb;
      else if (m.localName === "tint") rgb = rgb.map((x) => x + (255 - x) * (1 - v)) as typeof rgb;
    }
    return css(rgb, alpha);
  }

  // ---------- text ----------
  private paragraphs(part: string, content: El | undefined): FloatPara[] {
    if (!content) return [];
    const own = (e: El) => {
      for (let n = e.parentNode as El | null; n; n = n.parentNode as El | null) if (n.localName === "txbxContent") return n === content;
      return false;
    };
    return desc(content, "p").filter(own).map((p) => {
      const pPr = kid(p, "pPr");
      const st = this.style(attr(kid(pPr, "pStyle"), "val") ?? this.defaultPara);
      const pf: ParaFmt = { ...this.defaults.para, ...st.para, ...readPara(pPr) };
      const base: RunFmt = { ...this.defaults.run, ...st.run };
      const rtl = !!pf.bidi;
      const runs: FloatRun[] = [];
      for (const r of desc(p, "r").filter(own)) {
        const rPr = kid(r, "rPr");
        const f: RunFmt = { ...base, ...this.style(attr(kid(rPr, "rStyle"), "val")).run, ...readRun(rPr) };
        const fmt = clean<FloatRun>({
          size: (f.rtl ? f.sizeCs ?? f.size : f.size) ?? 10,
          bold: (f.rtl ? f.boldCs ?? f.bold : f.bold) || undefined,
          italic: f.italic || undefined,
          underline: f.underline || undefined,
          color: f.color || undefined,
          font: (f.rtl ? f.fontCs ?? f.font : f.font) || undefined,
          highlight: f.highlight || undefined,
        });
        for (const c of els(r)) {
          if (c.localName === "t") runs.push({ ...fmt, text: c.textContent ?? "" });
          else if (c.localName === "tab") runs.push({ ...fmt, text: "\t" });
          else if (c.localName === "br" || c.localName === "cr") runs.push({ ...fmt, br: true });
          else if (c.localName === "noBreakHyphen") runs.push({ ...fmt, text: "\u2011" });
          else if (c.localName === "drawing") {
            const inl = kid(c, "inline");
            const src = this.image(part, attr(desc(inl, "blip")[0], "embed"));
            const ext = kid(inl, "extent");
            if (src && ext) runs.push({ image: { src, w: num(attr(ext, "cx")) / EMU, h: num(attr(ext, "cy")) / EMU } });
          }
        }
      }
      const jc = pf.jc ?? "start";
      const align: FloatPara["align"] = jc === "center" ? "center" : jc === "both" || jc === "distribute" ? "justify" : jc === "right" || jc === "end" ? "end" : "start";
      const lineHeight = pf.line == null ? undefined
        : pf.lineRule === "exact" || pf.lineRule === "atLeast" ? `${pf.line / 20}pt`
        : pf.line === 240 ? undefined : `${+((pf.line / 240) * 1.2).toFixed(3)}`;
      return { align, rtl, before: pf.before ?? 0, after: pf.after ?? 0, lineHeight, runs };
    });
  }

  // ---------- DrawingML ----------
  private xfrm(pr: El | undefined) {
    const x = kid(pr, "xfrm");
    if (!x) return undefined;
    const off = kid(x, "off"), ext = kid(x, "ext"), chOff = kid(x, "chOff"), chExt = kid(x, "chExt");
    return {
      x: num(attr(off, "x")), y: num(attr(off, "y")), w: num(attr(ext, "cx")), h: num(attr(ext, "cy")),
      ch: chExt ? { x: num(attr(chOff, "x")), y: num(attr(chOff, "y")), w: num(attr(chExt, "cx")), h: num(attr(chExt, "cy")) } : undefined,
      rot: num(attr(x, "rot")) / 60000, flipH: ["1", "true"].includes(attr(x, "flipH") ?? ""), flipV: ["1", "true"].includes(attr(x, "flipV") ?? ""),
    };
  }

  private graphic(part: string, el: El, W: number, H: number, map: ((x: number, y: number, w: number, h: number) => Box) | null, out: FloatItem[]) {
    const name = el.localName;
    if (name === "wgp" || name === "grpSp") {
      const t = this.xfrm(kid(el, "grpSpPr"));
      const box = map && t ? map(t.x, t.y, t.w, t.h) : { x: 0, y: 0, w: W, h: H };
      const ch = t?.ch ?? { x: 0, y: 0, w: box.w, h: box.h };
      const inner = (x: number, y: number, w: number, h: number): Box => ({
        x: box.x + ((x - ch.x) * box.w) / (ch.w || 1), y: box.y + ((y - ch.y) * box.h) / (ch.h || 1),
        w: (w * box.w) / (ch.w || 1), h: (h * box.h) / (ch.h || 1),
      });
      for (const c of els(el)) this.graphic(part, c, W, H, inner, out);
      return;
    }
    if (!["pic", "wsp", "sp", "cxnSp"].includes(name)) return;
    const spPr = kid(el, "spPr");
    const t = this.xfrm(spPr);
    const b = map && t ? map(t.x, t.y, t.w, t.h) : { x: 0, y: 0, w: W, h: H };
    const item: FloatItem = { x: b.x / EMU, y: b.y / EMU, w: b.w / EMU, h: b.h / EMU, shape: "rect" };
    if (t?.rot) item.rot = t.rot;
    if (t?.flipH) item.flipH = true;
    if (t?.flipV) item.flipV = true;
    const styleEl = kid(el, "style");
    const blipOf = (fill: El | undefined) => {
      const blip = kid(fill, "blip");
      const svg = desc(blip, "svgBlip")[0];
      const src = (svg && this.image(part, attr(svg, "embed"))) || this.image(part, attr(blip, "embed"));
      if (!src) return false;
      item.image = src;
      const r = kid(fill, "srcRect");
      if (r) {
        const crop = ["l", "t", "r", "b"].map((k) => num(attr(r, k)) / 100000) as FloatItem["crop"];
        if (crop!.some((v) => v > 0)) item.crop = crop;
      }
      return true;
    };
    if (name === "pic") {
      if (!blipOf(kid(el, "blipFill"))) return;
    } else {
      const prst = attr(kid(spPr, "prstGeom"), "prst") ?? "";
      item.shape = prst === "ellipse" ? "ellipse" : prst === "roundRect" ? "round" : /^(line|straightConnector1|bentConnector\d|curvedConnector\d)$/.test(prst) ? "line" : "rect";
      if (item.shape !== "line") {
        const ref = kid(styleEl, "fillRef");
        if (kid(spPr, "noFill")) { /* transparent */ }
        else if (kid(spPr, "solidFill")) item.fill = this.color(kid(spPr, "solidFill"));
        else if (kid(spPr, "gradFill")) item.fill = this.color(desc(kid(spPr, "gradFill"), "gs")[0]);
        else if (kid(spPr, "pattFill")) item.fill = this.color(kid(kid(spPr, "pattFill"), "fgClr"));
        else if (kid(spPr, "blipFill")) blipOf(kid(spPr, "blipFill"));
        else if (ref && num(attr(ref, "idx")) > 0) item.fill = this.color(ref);
      }
      const content = kid(kid(el, "txbx"), "txbxContent");
      if (content) {
        item.text = this.paragraphs(part, content);
        const body = kid(el, "bodyPr");
        item.inset = [num(attr(body, "lIns"), 91440), num(attr(body, "tIns"), 45720), num(attr(body, "rIns"), 91440), num(attr(body, "bIns"), 45720)].map((v) => v / EMU) as FloatItem["inset"];
        const a = attr(body, "anchor");
        item.vAlign = a === "ctr" ? "center" : a === "b" ? "bottom" : "top";
      }
    }
    const ln = kid(spPr, "ln");
    const lnRef = kid(styleEl, "lnRef");
    if (ln && !kid(ln, "noFill") && kid(ln, "solidFill")) {
      item.stroke = this.color(kid(ln, "solidFill"));
      item.strokeW = num(attr(ln, "w"), 9525) / EMU;
    } else if (!(ln && kid(ln, "noFill")) && name !== "pic" && lnRef && num(attr(lnRef, "idx")) > 0) {
      item.stroke = this.color(lnRef);
      item.strokeW = num(attr(ln, "w"), 9525) / EMU;
    }
    if (item.image || item.fill || item.stroke || item.text?.some((p) => p.runs.length)) out.push(item);
  }

  private fromDrawing(part: string, drawing: El, edge: boolean): FloatDrawing | null {
    const wrap = kid(drawing, "anchor") ?? kid(drawing, "inline");
    if (!wrap) return null;
    const inline = wrap.localName === "inline";
    const g = els(kid(kid(wrap, "graphic"), "graphicData"))[0];
    if (!g) return null;
    // Plain pictures in the text flow are drawn well by the renderer, and in
    // the body it also wraps text around them, so they stay there.
    if (g.localName === "pic" && (inline || !edge)) return null;
    const ext = kid(wrap, "extent");
    const W = num(attr(ext, "cx")), H = num(attr(ext, "cy"));
    const items: FloatItem[] = [];
    this.graphic(part, g, W, H, null, items);
    if (!items.length) return null;
    const pos = (name: string) => {
      const p = kid(wrap, name);
      return { rel: attr(p, "relativeFrom") ?? "", align: kid(p, "align")?.textContent?.trim() || undefined, off: num(kid(p, "posOffset")?.textContent) / EMU };
    };
    const h = pos("positionH"), v = pos("positionV");
    return {
      inline, behind: ["1", "true"].includes(attr(wrap, "behindDoc") ?? ""), w: W / EMU, h: H / EMU,
      relH: h.rel || "column", relV: v.rel || "paragraph", offX: h.off, offY: v.off, alignH: h.align, alignV: v.align, items,
    };
  }

  // ---------- VML ----------
  private vmlItems(part: string, el: El, box: Box, out: FloatItem[]) {
    const name = el.localName;
    const st = vmlStyle(attr(el, "style"));
    if (name === "group") {
      const size = (attr(el, "coordsize") ?? "1000,1000").split(",").map((v) => num(v, 1000));
      const origin = (attr(el, "coordorigin") ?? "0,0").split(",").map((v) => num(v));
      const sx = box.w / (size[0] || 1), sy = box.h / (size[1] || 1);
      for (const c of els(el)) {
        if (c.localName === "line") {
          const [x1, y1] = (attr(c, "from") ?? "0,0").split(",").map((v) => num(v));
          const [x2, y2] = (attr(c, "to") ?? "0,0").split(",").map((v) => num(v));
          this.vmlLine(c, { x: box.x + (Math.min(x1, x2) - origin[0]) * sx, y: box.y + (Math.min(y1, y2) - origin[1]) * sy, w: Math.abs(x2 - x1) * sx, h: Math.abs(y2 - y1) * sy }, (x2 - x1) * (y2 - y1) < 0, out);
          continue;
        }
        const cs = vmlStyle(attr(c, "style"));
        this.vmlItems(part, c, {
          x: box.x + (num(cs.left) - origin[0]) * sx, y: box.y + (num(cs.top) - origin[1]) * sy,
          w: num(cs.width) * sx, h: num(cs.height) * sy,
        }, out);
      }
      return;
    }
    if (!["shape", "rect", "oval", "roundrect"].includes(name)) return;
    const item: FloatItem = { ...box, shape: name === "oval" ? "ellipse" : name === "roundrect" ? "round" : "rect" };
    if (st.rotation) item.rot = num(st.rotation);
    if (/x/.test(st.flip ?? "")) item.flipH = true;
    if (/y/.test(st.flip ?? "")) item.flipV = true;
    const picture = kid(el, "imagedata") ?? (attr(kid(el, "fill"), "id") ? kid(el, "fill") : undefined);
    const src = picture ? this.image(part, attr(picture, "id") ?? attr(picture, "relid")) : null;
    const content = kid(kid(el, "textbox"), "txbxContent");
    const no = (a: string) => ["f", "false", "0"].includes(attr(el, a) ?? "");
    if (src) item.image = src;
    else if (!no("filled")) {
      const c = wordColor(attr(el, "fillcolor"));
      if (c) item.fill = c;
      else if (!attr(el, "fillcolor") && (name !== "shape" || content)) item.fill = "#ffffff";
    }
    const strokeEl = kid(el, "stroke");
    const stroked = !no("stroked") && !["f", "false"].includes(attr(strokeEl, "on") ?? "");
    if (stroked && (!kid(el, "imagedata") || attr(el, "strokecolor")) && (name !== "shape" || content || attr(el, "strokecolor"))) {
      item.stroke = wordColor(attr(el, "strokecolor")) ?? "#000000";
      item.strokeW = vmlLen(attr(el, "strokeweight")) || 1;
    }
    if (content) {
      item.text = this.paragraphs(part, content);
      const inset = (attr(kid(el, "textbox"), "inset") ?? "").split(",");
      item.inset = [0, 1, 2, 3].map((i) => (inset[i]?.trim() ? vmlLen(inset[i]) : i % 2 ? 4.8 : 9.6)) as FloatItem["inset"];
      const a = st["v-text-anchor"];
      item.vAlign = a === "middle" ? "center" : a === "bottom" ? "bottom" : "top";
    }
    if (item.image || item.fill || item.stroke || item.text?.some((p) => p.runs.length)) out.push(item);
  }

  private vmlLine(el: El, box: Box, rising: boolean, out: FloatItem[]) {
    if (["f", "false"].includes(attr(el, "stroked") ?? "")) return;
    out.push({ ...box, shape: "line", flipV: rising || undefined, stroke: wordColor(attr(el, "strokecolor")) ?? "#000000", strokeW: vmlLen(attr(el, "strokeweight")) || 1 });
  }

  private fromPict(part: string, pict: El): FloatDrawing | null {
    const items: FloatItem[] = [];
    let frame: FloatDrawing | null = null;
    for (const el of els(pict)) {
      const st = vmlStyle(attr(el, "style"));
      const isLine = el.localName === "line";
      if (!["shape", "rect", "oval", "roundrect", "group", "line"].includes(el.localName)) continue;
      if (st.position !== "absolute" || frame) continue;
      let w = vmlLen(st.width), h = vmlLen(st.height), lineBox: Box | undefined, rising = false;
      let offX = vmlLen(st["margin-left"] ?? st.left), offY = vmlLen(st["margin-top"] ?? st.top);
      if (isLine) {
        const [x1, y1] = (attr(el, "from") ?? "0,0").split(",").map(vmlLen);
        const [x2, y2] = (attr(el, "to") ?? "0,0").split(",").map(vmlLen);
        w = Math.abs(x2 - x1); h = Math.abs(y2 - y1); rising = (x2 - x1) * (y2 - y1) < 0;
        offX += Math.min(x1, x2); offY += Math.min(y1, y2);
        lineBox = { x: 0, y: 0, w, h };
      }
      const relH = ({ page: "page", margin: "margin", char: "character", "left-margin-area": "leftMargin", "right-margin-area": "rightMargin" } as Record<string, string>)[st["mso-position-horizontal-relative"] ?? ""] ?? "column";
      const relV = ({ page: "page", margin: "margin", line: "line", "top-margin-area": "topMargin", "bottom-margin-area": "bottomMargin" } as Record<string, string>)[st["mso-position-vertical-relative"] ?? ""] ?? "paragraph";
      const ah = st["mso-position-horizontal"], av = st["mso-position-vertical"];
      frame = {
        inline: false, behind: num(st["z-index"]) < 0, w, h, relH, relV, offX, offY,
        alignH: ah && ah !== "absolute" ? ah : undefined, alignV: av && av !== "absolute" ? av : undefined, items,
      };
      if (lineBox) this.vmlLine(el, lineBox, rising, items);
      else this.vmlItems(part, el, { x: 0, y: 0, w, h }, items);
    }
    return frame && items.length ? frame : null;
  }

  /**
   * Takes the floating objects out of one parsed Word part. In headers and
   * footers every floating object is taken; in the body only the kinds the
   * browser renderer cannot draw at all (text boxes, shapes, groups).
   */
  extract(part: string, doc: Document) {
    const edge = /^word\/(header|footer)/.test(part);
    const candidates = (Array.from(doc.getElementsByTagNameNS("*", "*")) as El[]).filter(
      (e) => ["AlternateContent", "drawing", "pict"].includes(e.localName) && !hasAncestor(e, ["txbxContent", "AlternateContent", "drawing", "pict"])
    );
    for (const el of candidates) {
      let found: FloatDrawing | null = null;
      if (el.localName === "AlternateContent") {
        const fallback = kid(el, "Fallback");
        const choice = kid(kid(el, "Choice"), "drawing");
        // A picture fallback is Word's own exact image of the object: use it first.
        const picture = kid(fallback, "drawing");
        found = (picture && this.fromDrawing(part, picture, true)) || (choice && this.fromDrawing(part, choice, true)) || null;
        if (!found && edge && kid(fallback, "pict")) found = this.fromPict(part, kid(fallback, "pict")!);
      } else if (el.localName === "drawing") found = this.fromDrawing(part, el, edge);
      else if (edge) found = this.fromPict(part, el);
      if (!found) continue;
      const id = ++this.count;
      this.floats.set(id, found);
      const t = doc.createElementNS(W_NS, "w:t");
      t.setAttribute("xml:space", "preserve");
      t.appendChild(doc.createTextNode(`\uE200${id}\uE201`));
      const parent = el.parentNode as El;
      if (parent.localName === "r") parent.replaceChild(t, el);
      else {
        const r = doc.createElementNS(W_NS, "w:r");
        r.appendChild(t);
        parent.replaceChild(r, el);
      }
    }
  }
}

interface Box { x: number; y: number; w: number; h: number }

const vmlStyle = (style: string | null): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const part of (style ?? "").split(";")) {
    const i = part.indexOf(":");
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return out;
};
/** VML length ("23.75pt", "1in", "12") to CSS pixels. */
const vmlLen = (v: string | null | undefined): number => {
  const m = /^\s*(-?[\d.]+)\s*([a-z%]*)/i.exec(v ?? "");
  if (!m) return 0;
  const n = parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  return unit === "pt" ? (n * 96) / 72 : unit === "in" ? n * 96 : unit === "cm" ? (n * 96) / 2.54 : unit === "mm" ? (n * 96) / 25.4 : unit === "pc" ? n * 16 : unit === "emu" ? n / EMU : n;
};

/**
 * Word rules the browser renderer does not apply on its own:
 * a section without its own header/footer uses the previous section's;
 * "different even pages" only counts when the document turns it on;
 * a new section starts a new page unless it is marked continuous;
 * "page break before" on a paragraph starts a new page.
 */
export function fixSections(doc: Document, evenAndOdd: boolean) {
  const sects = (Array.from(doc.getElementsByTagNameNS(W_NS, "sectPr")) as El[]).filter((s) => (s.parentNode as El)?.localName !== "sectPrChange");
  const last: Record<string, El> = {};
  for (const s of sects) {
    const refs = els(s).filter((e) => e.localName === "headerReference" || e.localName === "footerReference");
    const mine = new Set<string>();
    for (const r of refs) {
      const type = attr(r, "type") ?? "default";
      if (type === "even" && !evenAndOdd) { s.removeChild(r); continue; }
      mine.add(`${r.localName}:${type}`);
      last[`${r.localName}:${type}`] = r;
    }
    for (const [key, r] of Object.entries(last)) if (!mine.has(key)) s.insertBefore(r.cloneNode(true), s.firstChild);
  }
  const pageBreak = () => {
    const r = doc.createElementNS(W_NS, "w:r");
    const br = doc.createElementNS(W_NS, "w:br");
    br.setAttributeNS(W_NS, "w:type", "page");
    r.appendChild(br);
    return r;
  };
  const endsWithBreak = (p: El) => {
    const runs = kids(p, "r");
    const br = kids(runs[runs.length - 1], "br").pop();
    return attr(br, "type") === "page";
  };
  sects.slice(0, -1).forEach((s, i) => {
    const type = attr(kid(sects[i + 1], "type"), "val") ?? "nextPage";
    const p = (s.parentNode as El)?.parentNode as El | null;
    if (type === "continuous" || type === "nextColumn" || p?.localName !== "p" || endsWithBreak(p)) return;
    p.appendChild(pageBreak());
  });
  const body = desc(doc.documentElement, "body")[0];
  const blocks = els(body);
  blocks.forEach((p, i) => {
    const prev = blocks[i - 1];
    if (p.localName !== "p" || prev?.localName !== "p" || !toggle(kid(kid(p, "pPr"), "pageBreakBefore"))) return;
    if (!endsWithBreak(prev) && !kid(kid(prev, "pPr"), "sectPr")) prev.appendChild(pageBreak());
  });
}

export const stripTitlePages = (doc: Document) => {
  let found = false;
  for (const t of Array.from(doc.getElementsByTagNameNS(W_NS, "titlePg")) as El[]) {
    t.parentNode?.removeChild(t);
    found = true;
  }
  return found;
};
