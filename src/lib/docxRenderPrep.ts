import PizZip from "pizzip";
import { renderAsync } from "docx-preview";

// Prepares a filled DOCX for on-screen/PDF rendering only (never for the Word download).
// The browser renderer drops content inside Word "content controls" (w:sdt),
// so we unwrap them: their inner content stays exactly as-is.
const unwrapSdt = (xml: string) => {
  let prev = "";
  let out = xml;
  // Repeat to handle nested controls (innermost first)
  while (out !== prev) {
    prev = out;
    out = out.replace(
      /<w:sdt>(?:(?!<w:sdt>)[\s\S])*?<w:sdtContent>((?:(?!<w:sdt>)[\s\S])*?)<\/w:sdtContent>\s*<\/w:sdt>/g,
      "$1"
    );
  }
  return out;
};

// The renderer ignores pictures used as a shape "fill" (e.g. a photo inside a circle).
// Show that picture as the shape's image, clipped to a circle for ovals.
const showPictureFills = (xml: string) =>
  xml.replace(/<v:(oval|rect|roundrect|shape)\b([^>]*)>([\s\S]*?)<\/v:\1>/g, (all, tag, attrs, inner) => {
    const fill = inner.match(/<v:fill\b[^>]*\br:id="([^"]+)"[^>]*\/>/);
    if (!fill || inner.includes("<v:imagedata")) return all;
    let a = attrs;
    if (tag === "oval") {
      a = /style="/.test(a)
        ? a.replace(/style="/, 'style="border-radius:50%;overflow:hidden;')
        : a + ' style="border-radius:50%;overflow:hidden"';
    }
    return `<v:${tag}${a}>${inner}<v:imagedata r:id="${fill[1]}" o:title=""/></v:${tag}>`;
  });

// Right-to-left tables (Word "bidiVisual") are drawn left-to-right by the renderer,
// which mirrors the layout. Reverse the column order so it matches Word.
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const fixRtlTables = (xml: string) => {
  if (!xml.includes("w:bidiVisual") || typeof DOMParser === "undefined") return xml;
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) return xml;
  const kids = (el: Element, name: string) =>
    Array.from(el.childNodes).filter((n): n is Element => n.nodeType === 1 && (n as Element).localName === name && (n as Element).namespaceURI === W);
  Array.from(doc.getElementsByTagNameNS(W, "tbl")).forEach((tbl) => {
    const pr = kids(tbl, "tblPr")[0];
    const flag = pr && kids(pr, "bidiVisual")[0];
    if (!flag) return;
    pr.removeChild(flag);
    const grid = kids(tbl, "tblGrid")[0];
    if (grid) kids(grid, "gridCol").reverse().forEach((c) => grid.appendChild(c));
    kids(tbl, "tr").forEach((tr) => {
      const cells = kids(tr, "tc");
      const after = cells[cells.length - 1]?.nextSibling ?? null;
      cells.reverse().forEach((c) => tr.insertBefore(c, after));
    });
  });
  return new XMLSerializer().serializeToString(doc);
};

// The renderer ignores Word's "flip horizontal" on pictures. Mirror the picture file itself.
const mirrorImage = async (bytes: Uint8Array, mime: string): Promise<Uint8Array | null> => {
  try {
    const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }));
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.translate(bmp.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(bmp, 0, 0);
    const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, mime === "image/jpeg" ? "image/jpeg" : "image/png", 0.95));
    return out ? new Uint8Array(await out.arrayBuffer()) : null;
  } catch {
    return null;
  }
};

const fixFlippedPictures = async (zip: PizZip, part: string, xml: string) => {
  if (!xml.includes('flipH="1"') || typeof document === "undefined") return xml;
  const relsPath = part.replace(/^word\//, "word/_rels/") + ".rels";
  const rels = zip.file(relsPath)?.asText() || "";
  let out = xml;
  const pics = [...xml.matchAll(/<pic:pic\b[\s\S]*?<\/pic:pic>/g)].map((m) => m[0]);
  for (const pic of pics) {
    const embed = pic.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
    if (!embed || !/<a:xfrm\b[^>]*flipH="1"/.test(pic)) continue;
    const target = rels.match(new RegExp(`Id="${embed}"[^>]*Target="([^"]+)"`))?.[1]
      || rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${embed}"`))?.[1];
    if (!target) continue;
    const mediaPath = "word/" + target.replace(/^\.\//, "");
    const file = zip.file(mediaPath);
    if (!file) continue;
    const mime = /\.jpe?g$/i.test(mediaPath) ? "image/jpeg" : "image/png";
    const flipped = await mirrorImage(file.asUint8Array(), mime);
    if (!flipped) continue;
    zip.file(mediaPath, flipped);
    out = out.replace(pic, pic.replace(/(<a:xfrm\b[^>]*?)\s*flipH="1"/, "$1"));
  }
  return out;
};

// The renderer cannot draw Word shapes (wps text boxes, lines), so it shows each
// shape's mc:Fallback picture, which Word saves as an exact image of the box.
// It only positions anchored drawings that use "wrapNone", measuring from the
// paragraph's left edge, so in headers/footers we force wrapNone and make the
// anchoring paragraph left-to-right. Render-only: the Word download is untouched.
const WRAP_RE = /<wp:(wrapSquare|wrapTight|wrapThrough|wrapTopAndBottom)\b[^>]*?(?:\/>|>[\s\S]*?<\/wp:\1>)/g;
export const pinHeaderDrawings = (xml: string) => {
  if (!xml.includes("<wp:anchor")) return xml;
  let out = xml.replace(/<wp:anchor\b[\s\S]*?<\/wp:anchor>/g, (a) => a.replace(WRAP_RE, "<wp:wrapNone/>"));
  if (typeof DOMParser === "undefined") return out;
  const doc = new DOMParser().parseFromString(out, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) return out;
  const WP = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
  const inTextBox = (el: Element) => {
    for (let n = el.parentElement; n; n = n.parentElement) if (n.localName === "txbxContent") return true;
    return false;
  };
  Array.from(doc.getElementsByTagNameNS(W, "p")).forEach((p) => {
    if (inTextBox(p) || !p.getElementsByTagNameNS(WP, "anchor").length) return;
    let pPr = Array.from(p.childNodes).find((n): n is Element => (n as Element).localName === "pPr") ?? null;
    if (!pPr) { pPr = doc.createElementNS(W, "w:pPr"); p.insertBefore(pPr, p.firstChild); }
    Array.from(pPr.childNodes).forEach((n) => {
      const ln = (n as Element).localName;
      if (ln === "bidi" || ln === "jc") pPr!.removeChild(n);
    });
    const jc = doc.createElementNS(W, "w:jc");
    jc.setAttributeNS(W, "w:val", "left");
    pPr.appendChild(jc);
  });
  out = new XMLSerializer().serializeToString(doc);
  return out;
};

export const prepareDocxForRender = async (blob: Blob): Promise<Blob> => {
  try {
    const zip = new PizZip(await blob.arrayBuffer());
    const parts = Object.keys(zip.files).filter((n) =>
      /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n)
    );
    for (const n of parts) {
      const xml = zip.file(n)?.asText();
      if (!xml) continue;
      const fixed = await fixFlippedPictures(zip, n, xml);
      const prepared = fixRtlTables(showPictureFills(unwrapSdt(fixed)));
      zip.file(n, /^word\/(header|footer)/.test(n) ? pinHeaderDrawings(prepared) : prepared);
    }
    return zip.generate({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  } catch {
    return blob;
  }
};

type RenderOptions = NonNullable<Parameters<typeof renderAsync>[3]>;

/**
 * The one way the app draws a Word file on screen (previews, field editor, PDF).
 * Word paragraphs are left-to-right unless the file marks them right-to-left,
 * so the drawing area must not inherit the app's RTL direction: otherwise
 * floating header/footer pictures are measured from the wrong edge and land
 * off the page. Waits until every picture has loaded.
 */
export const renderWordDocument = async (blob: Blob, container: HTMLElement, options: RenderOptions = {}) => {
  container.innerHTML = "";
  container.style.direction = "ltr";
  await renderAsync(await prepareDocxForRender(blob), container, undefined, {
    inWrapper: true,
    useBase64URL: true,
    renderHeaders: true,
    renderFooters: true,
    ...options,
  });
  const images = Array.from(container.querySelectorAll("img"));
  await Promise.all(
    images.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
            setTimeout(resolve, 5000);
          })
    )
  );
};
