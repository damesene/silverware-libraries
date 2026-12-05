# Silverware Assets PDF

PDFs drawn by pdf.js (prefix `swa-pdf-`, settings and API under `silverware.assets_pdf`: none yet), a type of file defined through Silverware Assets' public Space Lua API alone, as anyone's extension would (`silverware.assets.defineTypes`, its init page handing it `types()`, typed by `shared/assets.ts`; needed: the init page tells the user where it is missing or refused; the user's decision, 2026-12-05: our viewers are the living example of an outside extension, docs/silverware-core-extensions.md). The plan and decisions, shared with Silverware Assets DOCX and XLSX: [docs/silverware-viewers.md](../docs/silverware-viewers.md); its own decisions, limits and findings: [docs/silverware-assets-pdf.md](../docs/silverware-assets-pdf.md). User docs: `silverware-assets-pdf.md`; `-init.md` (`types()` handed to `silverware.assets.defineTypes`), `-style.md`.

## Mental model

- **One type, `pdf`**, in place of Silverware Assets' own (a name registered again replaces): `preview` its first page as an image (`src/preview.ts`) and nothing else. No `full`: a PDF shown full, in the side panel and enlarged stays the browser's own viewer, as Assets draws a PDF (the user's choice, 2026-11-14: a reader of pages would add nothing to it; one was built and taken out the same day).
- **pdf.js is a file beside the bundle** (`silverware-assets-pdf-pdfjs.js`, its worker `silverware-assets-pdf-pdfjs-worker.js`: the `pdfjs-dist` package's own minified build, copied unchanged by `scripts/build.mjs`, `copied`; check-build compares them), loaded the first time a PDF is drawn (`src/pdfjs/load.ts`, `new URL(…, import.meta.url)`): offline, never in a space showing no PDF. Its types are declared there, not imported. One worker for every document; pdf.js not loaded is asked again after 30 s.
- **Where pdf.js cannot draw** (not loaded: the playground, a unit test; a file it cannot read): the browser's viewer (`<object>`) in its place; Assets lays its layer over a preview's viewer put in later.

## Gotchas

- **A relative URL is resolved by the document's base** before pdf.js gets it (`openPdf`): pdf.js resolves it by the window's address, which on a page in a folder (`Folder/Page`) fetched SilverBullet's app page in place of the file (found by the UI test, 2026-11-14).
- Previews: at most two PDFs read at once (a turn handed on as a read ends), a read no preview waits for skipped, images kept by file, its version (`fileVersion`: a HEAD request's ETag or date, so a file replaced under the same name is drawn again) and drawn pixels (40), each preview its own object URL let go once shown. **Kept in the space** where Assets hands `stored` over (`storesPreview`): the page drawn once, its longer side 600 px, WebP (PNG where the browser makes none), read back after (`storedPage`), in memory by file and version too; `anew` draws it again.
- The type is made once a window (`types()`), so each load of Space Lua hands Assets the same object, which it keeps as it is: a new one would replace it, and Assets draws every file of the page anew on a change of its types.

## Tests

- `src/isolation.test.ts`: Silverware Assets only through `shared/assets.ts`; of shared/ the reads (`shared/reads.ts`), elements and the content's scale's CSS (`scaledPx`); Silverware Core by its name, in `src/preview.ts` alone (`page.contentScale`, read as a page is drawn); no other plugin's code.
- `src/preview.test.ts`: the preview's box following the content's scale as CSS and its page drawn sharp for the core's `page.contentScale` (pdf.js stood in for by a mock of `src/pdfjs/load.ts`).
- Unit tests (jsdom: pdf.js is not beside `src/`, so the viewer in its place) for the sizes and the fallback.
- `ui-tests/` against SilverBullet only (`helpers.ts`: a test's pages and files under `UiPdf/<test>/`; `pdfOf(colours)`, a PDF of coloured rectangles written by hand): the preview's page drawn, a PDF shown full and in the side panel the browser's viewer, the viewer for a file pdf.js cannot read.
