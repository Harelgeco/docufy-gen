import { test } from "node:test";
import { strictEqual, deepStrictEqual } from "node:assert";
import { DOMParser } from "@xmldom/xmldom";
import PizZip from "pizzip";
import { findOccurrences, removeField, listParagraphs, replaceSelection, type TemplateSession } from "./templateBuilder";

Object.assign(globalThis, { DOMParser });

function session(text: string): TemplateSession {
  const xml = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`;
  return { zip: new PizZip(), docs: new Map([["word/document.xml", new DOMParser().parseFromString(xml, "application/xml") as unknown as Document]]), dirty: new Set(), fileName: "form.docx" };
}

test("default field save replaces only the selected name, not its other occurrence", () => {
  const s = session("ישראל ישראלי / ישראל ישראלי");
  const selection = { part: "word/document.xml", index: 0, start: 0, end: 12, text: "ישראל ישראלי" };
  strictEqual(findOccurrences(s, selection.text).length, 2);
  strictEqual(replaceSelection(s, selection, "<<שם מלא>>"), 1);
  strictEqual(listParagraphs(s)[0]?.text, "<<שם מלא>> / ישראל ישראלי");
});

test("underscore blanks are never offered or replaced as matching values", () => {
  const s = session("שם: _____ תז: _____");
  deepStrictEqual(findOccurrences(s, "_____"), []);
  deepStrictEqual(findOccurrences(s, "__ __"), []);
  replaceSelection(s, { part: "word/document.xml", index: 0, start: 4, end: 9, text: "_____" }, "<<שם>>", true);
  strictEqual(listParagraphs(s)[0]?.text, "שם: <<שם>> תז: _____");
});

test("explicit all-occurrences save still replaces repeated meaningful values", () => {
  const s = session("רון / רון");
  strictEqual(replaceSelection(s, { part: "word/document.xml", index: 0, start: 0, end: 3, text: "רון" }, "<<שם>>", true), 2);
  strictEqual(listParagraphs(s)[0]?.text, "<<שם>> / <<שם>>");
});
test("removing a field restores the original text everywhere it was marked", () => {
  const s = session("רון / רון");
  replaceSelection(s, { part: "word/document.xml", index: 0, start: 0, end: 3, text: "רון" }, "<<שם>>", true);
  strictEqual(removeField(s, "שם", "רון"), 2);
  strictEqual(listParagraphs(s)[0]?.text, "רון / רון");
});
