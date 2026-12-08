# RegaDoc

**Website:** https://regadoc.com

RegaDoc (רגע-דוק) creates personalized Word and PDF documents from a Word template and Excel data or manual entry. Document processing happens in the visitor's browser; uploaded templates, spreadsheet contents, and generated documents are not stored on a server.

## Run locally

Requirements: Node.js and npm.

```sh
npm install
npm run dev
```

The development server listens on port 8080.

## Build

```sh
npm run build
npm run preview
```

The production site is generated in `dist/` and can be hosted as a static website.

## Technology

- React 18 and TypeScript
- Vite 5
- Tailwind CSS and shadcn/ui
- Docxtemplater, PizZip, SheetJS, and jsPDF

## Main product areas

- `/` - product landing page
- `/excel` - Excel-based document generation
- `/manual` - manual data entry
- `/privacy` - privacy policy
- `/terms` - terms of use
