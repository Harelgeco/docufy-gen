import type PizZip from "pizzip";

/**
 * Shared Docxtemplater options for every fill (preview, Word, PDF).
 * Only <<field>> text runs are touched; headers, footers, drawings and media
 * stay as in the template. A field with no value becomes empty text, never
 * the literal "undefined" that Docxtemplater writes by default.
 */
export const emptyForMissing = () => "";

/** Fresh object per call: Docxtemplater mutates the options it receives (it escapes the delimiters). */
export const fillOptions = () => ({
  paragraphLoop: true,
  linebreaks: true,
  delimiters: { start: "<<", end: ">>" },
  nullGetter: emptyForMissing,
});

const PARTS = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const decodeXml = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/**
 * Every <<field>> name in the Word file: body, headers, footers and notes,
 * read paragraph by paragraph so a name split across text runs is still found.
 */
export function wordFieldNames(zip: { files: Record<string, unknown>; file(name: string): { asText(): string } | null }): string[] {
  const names: string[] = [];
  for (const part of Object.keys(zip.files).filter((n) => PARTS.test(n))) {
    const xml = zip.file(part)?.asText() ?? "";
    for (const para of xml.split(/<\/w:p>/)) {
      const line = [...para.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => decodeXml(m[1])).join("");
      for (const m of line.matchAll(/<<([^<>]+)>>/g)) {
        const name = m[1].replace(/\s+/g, " ").trim();
        if (name && !names.includes(name)) names.push(name);
      }
    }
  }
  return names;
}

type FillError = { message?: string; properties?: { id?: string; context?: string; xtag?: string; errors?: FillError[] } };

/**
 * Turns a failed read/fill/export into one sentence that says what is wrong
 * and what to do, so a failure never leaves the user without a next step.
 */
export function explainDocumentError(error: unknown, language: "he" | "en", format?: "pdf" | "word"): string {
  const e = (error ?? {}) as FillError;
  const first = e.properties?.errors?.[0] ?? e;
  const id = first.properties?.id ?? "";
  const near = (first.properties?.context ?? first.properties?.xtag ?? "").trim().slice(0, 30);
  const he = language === "he";
  if (/unclosed_tag|unopened_tag|duplicate_open_tag|duplicate_close_tag/.test(id)) {
    return he
      ? `במסמך יש סימן << או >> שאינו שדה שלם${near ? ` (ליד "${near}")` : ""}. מחקו אותו או השלימו אותו לצורה <<שם השדה>>, ואז העלו את המסמך שוב.`
      : `The document has a << or >> that is not a complete field${near ? ` (near "${near}")` : ""}. Delete it or complete it as <<field name>>, then upload the document again.`;
  }
  if (/central directory|zip|corrupt|not a valid|End of data/i.test(e.message ?? "")) {
    return he
      ? "לא הצלחנו לפתוח את הקובץ. ודאו שזה מסמך Word בפורמט docx (לא doc ישן ולא PDF): פתחו אותו ב-Word, בחרו ״שמירה בשם״ כ-docx והעלו שוב."
      : "We could not open the file. Make sure it is a Word .docx document (not an old .doc or a PDF): open it in Word, choose Save As .docx and upload again.";
  }
  if (format === "pdf") {
    return he
      ? "לא הצלחנו להפיק את ה-PDF. נסו שוב, או לחצו ״הורד קובץ Word״ כדי לקבל את המסמך המלא כקובץ Word."
      : "We could not create the PDF. Try again, or press “Download Word file” to get the filled document as Word.";
  }
  return he
    ? "לא הצלחנו לקרוא את המסמך. שמרו אותו מחדש ב-Word כקובץ docx והעלו שוב."
    : "We could not read the document. Save it again in Word as .docx and upload it again.";
}

/**
 * Snapshot the immutable Word edges before Docxtemplater touches the ZIP.
 * Restore their exact bytes after filling the body. An edge with an explicit
 * field is left for filling, but its relationships and media are still kept.
 * Never use the browser's render-prepared file for a Word download.
 */
export function preserveWordEdges(zip: PizZip): (output: PizZip) => PizZip {
  const parts = new Map<string, Uint8Array>();
  for (const name of Object.keys(zip.files)) {
    const edge = /^word\/(header[^/]*|footer[^/]*)\.xml$/.test(name);
    const resources = /^word\/_rels\/(header[^/]*|footer[^/]*)\.xml\.rels$/.test(name) || /^word\/media\//.test(name);
    const file = zip.file(name);
    if (!file || (!edge && !resources)) continue;
    // Explicit fields in an edge remain supported; no-field designed edges are immutable.
    if (edge && /<<[^<>]+>>|\{%[^}]+\}/.test(decodeXml(file.asText().replace(/<[^>]+>/g, "")))) continue;
    parts.set(name, file.asUint8Array().slice());
  }
  return (output) => {
    for (const [name, bytes] of parts) output.file(name, bytes);
    return output;
  };
}
