# Project rules

- Guided walkthrough spotlights track live target bounds; mount editor guidance inside its dialog so selection and field controls remain interactive.
- Field saves use `replaceSelection` with single-selection scope by default; only explicit all-occurrences actions may replace duplicates, and underscore-only blanks never match because they can represent unrelated details.

- PDF export captures each rendered Word page separately, excluding preview-container spacing and shadows, so original page dimensions and document content remain intact.
- The visual template builder edits only the selected Word text nodes in place and rejects any XML part with DOCTYPE/ENTITY declarations, so original formatting is kept and XXE is impossible.
- The active Word template (with fields already marked) is mirrored to sessionStorage so a refresh or tab return restores the same document instead of forcing the user to re-mark fields.
- Excel workbook generation and header detection share a tested helper; distinguish header-first tables from legacy title-prefixed files so re-upload preserves all records.
- Guests can use the whole app; every PDF/Word download goes through `useIssueGate` (sign-up gate + `reserve_documents`), so issuing limits live in one place.
- The database decides session and quota: `reserve_documents` atomically checks both and counts before generation, failures are returned with `release_documents`; never decide either in the browser, because browser checks can be bypassed.
- The newest sign-in is the only active one, derived from auth sessions' creation time (no device or IP data); `SessionGuard` only reacts, keeps open work, and waits for a running batch, so users never lose work.
- Before guest authentication, persist the complete export draft and format in local IndexedDB with a 24-hour expiry and opaque return-URL ID; restore both workspaces before mounting exports and atomically claim the intent after session hydration to survive redirects/new tabs without duplicate downloads.
- Sign-up rejects throwaway email providers via `isDisposableEmail` in src/lib/emailPolicy.ts (tested); extend the domain list there only, so free-quota abuse is blocked in one place.
- Template building re-serializes only the Word parts whose text was edited, and every fill uses `fillOptions()` from src/lib/docxFill.ts (fresh object: Docxtemplater mutates options; missing values render empty), so headers/footers/drawings stay byte-identical and "undefined" never appears.
- Every on-screen/PDF Word render uses `renderWordDocument`: render-only float extraction (DrawingML/VML, including groups) and page layout live in `docxFloats.ts` / `docxPageLayout.ts`; section-sized pagination and inherited edges keep preview and PDF consistent. Never apply render prep to downloaded Word; `preserveWordEdges` restores immutable edges/resources after fill.
- The field editor shows headers/footers that contain drawings as the real rendered strip (`WordPageEdge`) and never lists text inside header/footer text boxes for marking, so those designed boxes stay untouched.
- Deleting a field in the editor restores the text it replaced (remembered per session; bare name when unknown) via `removeField`, so users can undo a mark without undoing everything after it.
- Pages that must not reach visitors yet render NotFound unless `isPreviewHost` (src/lib/previewHost.ts, tested) says the address is a preview, so publishing other work never exposes them.
