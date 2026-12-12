---
tags: meta
---
# Silverware Assets PDF style

The look of [Silverware Assets PDF](silverware-assets-pdf.md): a PDF's preview. It is installed with the library.

```space-style
/* No browser's tap highlight on a PDF's preview (a phone's grey or blue box over what a finger taps): what a tap does
   shows itself (a menu, a dialog, a selection, the look a tap gives as a hover's). Inherited, so set on the plugin's
   own outermost elements alone, never on SilverBullet's (its widgets, tables and images keep theirs) */
.swa-pdf-preview {
  -webkit-tap-highlight-color: transparent;
}
/* A PDF's preview (src/preview.ts): a box of the preview's room while its first page is drawn, quietly shaded; then
   the page as an image fitted to that room, its proportions kept; where pdf.js cannot draw it, the browser's viewer
   filling the room */
.swa-pdf-preview {
  position: relative;
  display: block;
  /* (Its room's width in px, not a share: a frame as wide as what it shows takes its width from it; a share counted
     as nothing there, and the frame took the browser's 300 px of a viewer) */
  width: var(--swa-pdf-box-width, 100%);
  max-width: 100%;
  height: var(--swa-pdf-box-height, 160px);
}
/* While it is drawn: shown only after a moment (a preview kept in the space comes at once, with no box before it to
   jump from) */
@keyframes swa-pdf-wait {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
/* (Shaped as a page upright, as most are, so the page drawn takes its place without a jump) */
.swa-pdf-preview[data-swa-pdf-state="drawing"] {
  width: min(var(--swa-pdf-box-width, 100%), calc(var(--swa-pdf-box-height, 160px) / 1.4142));
  background: color-mix(in srgb, var(--swa-pdf-color, var(--swa-color, var(--sw-color, var(--root-color, #000)))) 6%, transparent);
  border-radius: 4px;
  animation: swa-pdf-wait 0s 0.4s both;
}
.swa-pdf-preview[data-swa-pdf-state="page"] {
  width: fit-content;
  height: auto;
}
/* (Its size !important: over the rules sizing a medium where the preview is drawn, SilverBullet's and Silverware
   Assets'; none of it set inline) */
.swa-pdf-preview[data-swa-pdf-state="page"] > img {
  display: block !important;
  width: auto !important;
  height: auto !important;
  max-width: min(100%, var(--swa-pdf-box-width, 100%)) !important;
  max-height: var(--swa-pdf-box-height, 160px) !important;
  /* (A page is white: its edge seen on a white page) */
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--swa-pdf-color, var(--swa-color, var(--sw-color, var(--root-color, #000)))) 14%, transparent);
  cursor: pointer;
}
.swa-pdf-preview > object {
  display: block;
  width: 100%;
  height: 100%;
  border: none;
}
```
