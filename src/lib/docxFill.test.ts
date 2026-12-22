import { describe, test } from "node:test";
import { ok, strictEqual } from "node:assert";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { fillOptions, preserveWordEdges } from "./docxFill";

Object.assign(globalThis, { DOMParser, XMLSerializer });

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:v="urn:schemas-microsoft-com:vml"';
const HEADER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}><w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:anchor simplePos="0"><wp:positionH relativeFrom="column"><wp:posOffset>593090</wp:posOffset></wp:positionH><wp:wrapNone/><wps:wsp><wps:txbx><w:txbxContent><w:p><w:pPr><w:bidi/></w:pPr><w:r><w:t>טלפון 02-6482205</w:t></w:r></w:p></w:txbxContent></wps:txbx></wps:wsp></wp:anchor></w:drawing></mc:Choice><mc:Fallback><w:pict><v:shape><v:textbox><w:txbxContent><w:p><w:r><w:t>טלפון 02-6482205</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p></w:hdr>`;
const RUN = '<w:rPr><w:b/><w:u w:val="single"/><w:rtl/><w:highlight w:val="yellow"/></w:rPr>';
const BODY = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body><w:p><w:r>${RUN}<w:t>תאריך</w:t></w:r></w:p><w:p><w:r>${RUN}<w:t>לכבוד ח"כ</w:t></w:r></w:p><w:sectPr><w:headerReference w:type="default" r:id="rId7"/></w:sectPr></w:body></w:document>`;

function template() {
  const zip = new PizZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/_rels/document.xml.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>');
  zip.file("word/document.xml", BODY);
  zip.file("word/header1.xml", HEADER);
  zip.file("word/_rels/header1.xml.rels", '<Relationships xmlns="x"><Relationship Id="rId1" Target="media/image1.png"/></Relationships>');
  zip.file("word/media/image1.png", new Uint8Array([137, 80, 78, 71, 1, 2, 3]));
  return new File([zip.generate({ type: "uint8array" }) as BlobPart], "letter.docx");
}

async function markFields() {
  const { openTemplateSession, replaceAll, buildFile } = await import("./templateBuilder");
  const s = await openTemplateSession(template());
  replaceAll(s, "תאריך", "<<תאריך>>");
  replaceAll(s, 'לכבוד ח"כ', "<<נמען>>");
  return new PizZip(await buildFile(s).arrayBuffer());
}

describe("Word template fill", () => {
  test("header parts, relationships and media stay byte-for-byte identical", async () => {
    const original = new PizZip(await template().arrayBuffer());
    const doc = new Docxtemplater(await markFields(), fillOptions());
    doc.render({ "תאריך": "05/12/2026", "נמען": "חבר הכנסת" });
    const out = doc.getZip();
    for (const part of ["word/header1.xml", "word/_rels/header1.xml.rels", "word/media/image1.png"]) {
      strictEqual(Buffer.from(out.file(part)!.asUint8Array()).toString("hex"), Buffer.from(original.file(part)!.asUint8Array()).toString("hex"), part);
    }
    ok(out.file("word/document.xml")!.asText().includes('<w:headerReference w:type="default" r:id="rId7"/>'));
  });

  test("a field without a value is left empty, never 'undefined'", async () => {
    const doc = new Docxtemplater(await markFields(), fillOptions());
    doc.render({ "נמען": "חבר הכנסת" });
    const xml = doc.getZip().file("word/document.xml")!.asText();
    ok(!xml.includes("undefined"));
    ok(xml.includes("חבר הכנסת"));
  });

  test("replaced text keeps the run's bold, underline and RTL formatting", async () => {
    const doc = new Docxtemplater(await markFields(), fillOptions());
    doc.render({ "תאריך": "05/12/2026", "נמען": "חבר הכנסת" });
    const xml = doc.getZip().file("word/document.xml")!.asText();
    ok(xml.includes(`<w:r>${RUN}<w:t xml:space="preserve">05/12/2026</w:t></w:r>`), xml);
  });

  test("text inside header text boxes is never marked, so the header stays exactly as designed", async () => {
    const { openTemplateSession, replaceAll, buildFile, edgesWithDrawings } = await import("./templateBuilder");
    const original = new PizZip(await template().arrayBuffer());
    const s = await openTemplateSession(template());
    strictEqual(replaceAll(s, "טלפון", "<<טלפון>>"), 0);
    ok(edgesWithDrawings(s).header);
    const out = new PizZip(await buildFile(s).arrayBuffer());
    strictEqual(out.file("word/header1.xml")!.asText(), original.file("word/header1.xml")!.asText());
  });
});

test("no-field headers, their relationships and media are restored even if a fill module rewrites them", async () => {
  const zip = new PizZip(await template().arrayBuffer());
  const paths = ["word/header1.xml", "word/_rels/header1.xml.rels", "word/media/image1.png"];
  const original = paths.map((p) => Buffer.from(zip.file(p)!.asUint8Array()).toString("hex"));
  const restore = preserveWordEdges(zip);
  paths.forEach((p) => zip.file(p, "changed"));
  restore(zip);
  paths.forEach((p, i) => strictEqual(Buffer.from(zip.file(p)!.asUint8Array()).toString("hex"), original[i]));
});
