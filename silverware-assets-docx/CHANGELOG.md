# Silverware Assets DOCX: changelog

## 2.0.0 (2026-12-12)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).
- **Breaking:** needs Silverware Core, installed with it, and Silverware Assets 3.0.0 or later: update every Silverware plugin together with **Library: Update All**, then reload the page in the browser. Without Silverware Assets it says so.
- Styling by CSS variables (see *Styling*); they fall back on Silverware Assets' (`--swa-color`…), so restyling files by Silverware Assets' variables restyles the document's reader too.
- Fixes: Esc in the reader closes the panel or view it lies in; the reader in the side panel stays drawn as its embed is drawn again or zoomed; keys a text field handles itself (on a Mac too) are no longer said to be SilverBullet's.

## 1.0.1 (2026-11-19)

- The document reader scrolls with a thin scrollbar, the same in every Silverware plugin; SilverBullet's own scrollbar is unchanged.

## 1.0.0 (2026-11-14)

First release.

- With Silverware Assets, a Word document's (.docx) preview is its first page, drawn smaller.
- A document's preview is made once and kept in your space (with Silverware Assets), shown from there on every device.
- A document shown full, in the side panel or enlarged is a reader of the whole document, with the page number and zoom.
- SilverBullet's shortcuts pressed in the reader do nothing there and say so.
- docx-preview comes with the library: it works offline.
