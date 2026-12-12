# Silverware Assets PDF: changelog

## 2.0.0 (2026-12-12)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).
- **Breaking:** needs Silverware Core, installed with it, and Silverware Assets 3.0.0 or later: update every Silverware plugin together with **Library: Update All**, then reload the page in the browser. Without Silverware Assets it says so.
- Styling by CSS variables (see *Styling*); they fall back on Silverware Assets' (`--swa-color`…), so restyling files by Silverware Assets' variables restyles a PDF's preview too.

## 1.0.1 (2026-11-22)

- Shares updated code with Silverware Assets; nothing changes in use.

## 1.0.0 (2026-11-14)

First release.

- With Silverware Assets, a PDF's preview is its first page as an image, on a phone too.
- The preview is made once and kept in your space (with Silverware Assets), shown from there on every device.
- pdf.js comes with the library: it works offline.
