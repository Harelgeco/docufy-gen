import { test } from "node:test";
import { ok, strictEqual, deepStrictEqual } from "node:assert";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import PizZip from "pizzip";
import { FloatContext, fixSections } from "./docxFloats";
import { floatPosition } from "./docxPageLayout";
import { wordFieldNames, explainDocumentError } from "./docxFill";

const parse = (xml: string) => new DOMParser().parseFromString(xml, "application/xml") as unknown as Document;
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"';

// A header as Word writes it: a group holding the logo and a divider line,
// a text box (with only a VML fallback), and a legacy VML line.
const GROUP = `<w:r><mc:AlternateContent><mc:Choice Requires="wpg"><w:drawing><wp:anchor behindDoc="1"><wp:positionH relativeFrom="page"><wp:posOffset>952500</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>476250</wp:posOffset></wp:positionV><wp:extent cx="1905000" cy="952500"/><wp:wrapNone/><a:graphic><a:graphicData><wpg:wgp><wpg:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1905000" cy="952500"/><a:chOff x="0" y="0"/><a:chExt cx="3810000" cy="1905000"/></a:xfrm></wpg:grpSpPr><pic:pic><pic:blipFill><a:blip r:embed="rId1"/></pic:blipFill><pic:spPr><a:xfrm><a:off x="1905000" y="0"/><a:ext cx="1905000" cy="952500"/></a:xfrm></pic:spPr></pic:pic><wps:wsp><wps:spPr><a:xfrm><a:off x="0" y="1885950"/><a:ext cx="3810000" cy="19050"/></a:xfrm><a:custGeom/><a:solidFill><a:srgbClr val="E6E6E6"/></a:solidFill></wps:spPr></wps:wsp></wpg:wgp></a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice><mc:Fallback><w:pict><v:group style="position:absolute;margin-left:75pt;margin-top:37.5pt;width:150pt;height:75pt"/></w:pict></mc:Fallback></mc:AlternateContent></w:r>`;
const TEXTBOX = `<w:r><w:pict><v:shape type="#_x0000_t202" style="position:absolute;margin-left:36pt;margin-top:72pt;width:144pt;height:36pt;mso-position-horizontal-relative:page;mso-position-vertical-relative:page" stroked="f"><v:textbox><w:txbxContent><w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="1F3864"/></w:rPr><w:t>טלפון 03-1234567</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape></w:pict></w:r>`;
const LINE = `<w:r><w:pict><v:line style="position:absolute;mso-position-horizontal-relative:margin" from="0,12pt" to="300pt,12pt" strokecolor="#66dbe9" strokeweight="1.5pt"/></w:pict></w:r>`;
const HEADER = `<w:hdr ${NS}><w:p>${GROUP}${TEXTBOX}${LINE}</w:p></w:hdr>`;

function context() {
  const zip = new PizZip();
  zip.file("word/header1.xml", HEADER);
  zip.file("word/_rels/header1.xml.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="media/logo.png"/></Relationships>');
  zip.file("word/media/logo.png", new Uint8Array([137, 80, 78, 71, 1, 2, 3]));
  return new FloatContext(zip, parse);
}

test("a header keeps its grouped logo, divider, text box and line", () => {
  const ctx = context();
  const doc = parse(HEADER);
  ctx.extract("word/header1.xml", doc);
  const [group, box, line] = [...ctx.floats.values()];
  strictEqual(ctx.floats.size, 3);

  // The logo sits in the right half of a group shown at half its drawn size.
  strictEqual(group.behind, true);
  deepStrictEqual([group.relH, group.offX, group.relV, group.offY], ["page", 100, "page", 50]);
  const logo = group.items.find((i) => i.image)!;
  ok(logo.image!.startsWith("data:image/png;base64,"));
  deepStrictEqual([logo.x, logo.y, logo.w, logo.h], [100, 0, 100, 50]);
  const divider = group.items.find((i) => i.fill)!;
  deepStrictEqual([divider.x, divider.w, divider.h, divider.fill], [0, 200, 1, "rgb(230,230,230)"]);

  // The text box keeps its words and their look, at its page position.
  deepStrictEqual([box.relH, box.offX, box.relV, box.offY, box.w, box.h], ["page", 48, "page", 96, 192, 48]);
  const para = box.items[0].text![0];
  deepStrictEqual([para.rtl, para.align], [true, "center"]);
  deepStrictEqual(para.runs[0], { text: "טלפון 03-1234567", size: 14, bold: true, color: "rgb(31,56,100)" });
  strictEqual(box.items[0].stroke, undefined);

  deepStrictEqual([line.relH, line.offY, line.w, line.items[0].shape, line.items[0].stroke, line.items[0].strokeW], ["margin", 16, 400, "line", "rgb(102,219,233)", 2]);

  // Each object leaves exactly one anchor marker, and nothing of it is drawn twice.
  const xml = new XMLSerializer().serializeToString(doc as never);
  strictEqual((xml.match(/\uE200\d+\uE201/g) ?? []).length, 3);
  ok(!xml.includes("w:pict") && !xml.includes("AlternateContent"));
});

test("a floating object lands where Word places it on the page", () => {
  const page = { w: 800, h: 1100, left: 90, right: 70, top: 100, bottom: 80 };
  const anchor = { x: 300, lineTop: 60 };
  const base = { offX: 20, offY: 10, w: 100, h: 40 };
  deepStrictEqual(floatPosition({ ...base, relH: "page", relV: "page" }, page, anchor), { x: 20, y: 10 });
  deepStrictEqual(floatPosition({ ...base, relH: "column", relV: "paragraph" }, page, anchor), { x: 110, y: 70 });
  deepStrictEqual(floatPosition({ ...base, relH: "margin", relV: "margin", alignH: "right", alignV: "bottom" }, page, anchor), { x: 630, y: 980 });
  deepStrictEqual(floatPosition({ ...base, relH: "page", relV: "topMargin", alignH: "center", alignV: "center" }, page, anchor), { x: 350, y: 30 });
});

test("a later section without its own header uses the previous one and starts a new page", () => {
  const sect = (inner: string) => `<w:p><w:pPr><w:sectPr>${inner}</w:sectPr></w:pPr></w:p>`;
  const doc = parse(`<w:document ${NS}><w:body><w:p><w:r><w:t>א</w:t></w:r></w:p>${sect('<w:headerReference w:type="default" r:id="rId6"/><w:headerReference w:type="even" r:id="rId9"/><w:footerReference w:type="default" r:id="rId7"/>')}<w:p><w:r><w:t>ב</w:t></w:r></w:p>${sect('<w:type w:val="continuous"/>')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`);
  fixSections(doc, false);
  const sects = Array.from(doc.getElementsByTagNameNS("*", "sectPr")) as Element[];
  const refs = (s: Element) => Array.from(s.childNodes).filter((n) => /Reference$/.test((n as Element).localName ?? "")).map((n) => `${(n as Element).localName}:${(n as Element).getAttribute("w:type")}:${(n as Element).getAttribute("r:id")}`).sort();
  const expected = ["footerReference:default:rId7", "headerReference:default:rId6"];
  deepStrictEqual(sects.map(refs), [expected, expected, expected]); // "even" is off in this document
  const paragraphs = Array.from(doc.getElementsByTagNameNS("*", "body")[0].childNodes).filter((n) => (n as Element).localName === "p") as Element[];
  const breaks = paragraphs.map((p) => p.getElementsByTagNameNS("*", "br").length);
  // The 2nd section is continuous (no break after the 1st); the last one starts a new page.
  deepStrictEqual(breaks, [0, 0, 0, 1]);
});

test("fields in a header count, and a broken field is explained with what to do", () => {
  const zip = new PizZip();
  zip.file("word/document.xml", `<w:document ${NS}><w:body><w:p><w:r><w:t>שלום</w:t></w:r></w:p></w:body></w:document>`);
  zip.file("word/header1.xml", `<w:hdr ${NS}><w:p><w:r><w:t>&lt;&lt;תאר</w:t></w:r><w:r><w:t>יך&gt;&gt;</w:t></w:r></w:p></w:hdr>`);
  deepStrictEqual(wordFieldNames(zip), ["תאריך"]);
  const message = explainDocumentError({ properties: { errors: [{ properties: { id: "unclosed_tag", context: "<<שם" } }] } }, "he");
  ok(message.includes('"<<שם"') && message.includes("<<שם השדה>>") && message.includes("העלו"));
  ok(explainDocumentError(new Error("Can't find end of central directory"), "he").includes("docx"));
  ok(explainDocumentError(new Error("canvas"), "he", "pdf").includes("הורד קובץ Word"));
});
