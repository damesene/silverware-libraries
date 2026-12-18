# Silverware Chart: changelog

## 3.0.1 (2026-12-18)

- Fix: the text field in a chart's settings keeps its width when SilverBullet's font changes, instead of narrowing with it.

## 3.0.0 (2026-12-12)

- **Breaking:** needs Silverware Core, installed with it, and works only with the other Silverware plugins of this release: update every Silverware plugin together with **Library: Update All**, then reload the page in the browser.
- New command **Silverware Chart: Settings**, opening Silverware Chart's own settings: **General** (the default height) and **Modules** (each part on or off); the same settings are named alike in SilverBullet's Configuration Manager.
- **Default height** takes a number (pixels) too, also written as text (`"300"`).
- Styling by CSS variables: a `space-style` block sets the colors and font of a chart's toolbar, menu and settings (see *Styling*), or every Silverware plugin's at once by `--sw-*`. Its classes are internal and may change.
- A mistake in what your script defines shows in a notification until you close it, naming the pages calling the function with a button opening each; when SilverBullet loads Space Lua again, your definitions stay until it has loaded, those no script gives again taken off then.
- Fixes: the chart's menu opens by its keys and keeps the focus on its button as the chart is drawn again; the settings give the focus back as they close; a number typed in the settings keeps its text; a click on Conditions' name presses none of its controls.

## 2.0.0 (2026-11-25)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).
- Two charts written the same on one page are each changed as their own wherever the other is, also far up or down the page.

## 1.2.2 (2026-11-25)

- A chart's width set with Silverware Layout is saved again, and its toolbar and the following of its table work, after SilverBullet reloads its scripts without redrawing the page (until now only a reload of the page fixed it).
- On SilverBullet 3.0 the menu SilverBullet shows beside a widget no longer appears beside a chart, which has its own.
- Two charts written the same on one page are each changed as their own: a width, a setting or a table picked for the second one no longer goes to the first, and each reads the table above or below itself.

## 1.2.1 (2026-11-19)

- Panels, menus and dialogs scroll with a thin scrollbar, the same in every Silverware plugin; SilverBullet's own scrollbar is unchanged.

## 1.2.0 (2026-11-17)

- Works with SilverBullet's next version (3.0) as well as 2.12.1; there, custom formats are given in a `space-lua` block on a page under `Library/`.
- With Silverware Layout: a chart placed at the left, in the middle or at the right of the text, from the menu of the bar beside it.
- Menus line up their icons and words, and a row of buttons wraps onto further lines on a narrow screen.

## 1.1.0 (2026-11-12)

- With Silverware Layout: a chart wider or narrower than the text, by the bar beside it; its width a comment of its block (`%% layout.width`).
- A chart's labels, legend and title follow the page's font size.
- Fixed: a chart's toolbar no longer shows over another plugin's full screen (a table's).

## 1.0.0 (2026-11-11)

First versioned release.

- Mermaid charts (bars, lines, pies) drawn with Chart.js in the colors of your theme.
- More chart types and settings in Mermaid's comments; data from a markdown table of the page, followed as you edit it.
