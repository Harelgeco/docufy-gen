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
