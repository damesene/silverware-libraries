# Silverware Icons: changelog

## 2.0.0 (2026-12-12)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).
- **Breaking:** needs Silverware Core, installed with it. The other Silverware plugins of this release use Silverware Icons 2.0.0 or later only (an older one shows no icons there): update every Silverware plugin together with **Library: Update All**, then reload the page in the browser.
- **Breaking:** `silverware.icons.api` is gone: it was for the other Silverware plugins, which now share it among themselves. Your own sets stay `silverware.icons.defineSets`.
- **Breaking:** a set of yours cannot be named `url`, `data` or `file` (Silverware Assets reads those as an image's address); rename such a set and the icons written with it.
- Styling by CSS variables: a `space-style` block sets the picker's colors (see *Styling*), or every Silverware plugin's at once by `--sw-*`. Its classes are internal and may change.
- The picker opens and scrolls faster in large sets (it draws only the icons in view); its groups are keyed by the arrows, one stop of Tab.
- A mistake in a set shows in a notification until you close it, naming the pages calling `silverware.icons.defineSets` with a button opening each; `defineSets` shows its help in SilverBullet's completion.
- Fixes: an icon put into a page before its set has loaded is drawn once it has, wherever it is.

## 1.0.1 (2026-11-19)

- Panels, menus and dialogs scroll with a thin scrollbar, the same in every Silverware plugin; SilverBullet's own scrollbar is unchanged.

## 1.0.0 (2026-11-11)

First versioned release.

- Lucide's icons and the emoji for the other Silverware plugins, drawn in the colors of your theme, with a picker.
- Icon sets of your own from a JavaScript file of the space.
