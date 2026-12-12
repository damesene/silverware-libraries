# Silverware Tags: changelog

## 3.0.0 (2026-12-12)

- **Breaking:** needs Silverware Core, installed with it, and works only with the other Silverware plugins of this release: update every Silverware plugin together with **Library: Update All**, then reload the page in the browser.
- **Breaking:** the command *Silverware Tags: Undo last change* is *Silverware Tags: Undo*, as Silverware Database's: bind your key to it again.
- Styling by CSS variables: a `space-style` block sets the colors and font of its workspace, dialogs and settings (see *Styling*), or every Silverware plugin's at once by `--sw-*`. Its classes are internal and may change.
- The **Silverware Tags: Manager** window covers the whole screen on a phone.
- A mistake in what your script defines shows in a notification until you close it, naming the pages calling `silverware.tags.defineOperations` with a button opening each; the function shows its help in SilverBullet's completion.
- Fixes: a review's lines made once per page; the tag tree told to a screen reader as a list you can select several in.

## 2.0.0 (2026-11-25)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).
- *Hide and protect meta pages* is now *Hide and protect library pages*: SilverBullet's own pages are those under `Library/`, as its space tree has them; a page tagged `meta` elsewhere is one of yours.

## 1.1.3 (2026-11-24)

- Settings are saved again on SilverBullet 3.0: saving any setting kept nothing before (SilverBullet 3.0 tells its configuration page another way).

## 1.1.2 (2026-11-21)

- Shares updated code with Silverware Table 1.4.0; nothing changes in use.

## 1.1.1 (2026-11-19)

- Panels, menus and dialogs scroll with a thin scrollbar, the same in every Silverware plugin; SilverBullet's own scrollbar is unchanged.

## 1.1.0 (2026-11-17)

- Works with SilverBullet's next version (3.0) as well as 2.12.1: settings are saved in `Library/Config` there, and *Hide and protect meta pages* hides and protects SilverBullet's own pages (those under `Library/`) as it tells them there.
- Tags counted right on SilverBullet's next version: a paragraph's hashtags count as the page's tags, and a heading's are no longer counted twice.
- Fixed: after clicking a tag in the Tags panel, its keys (F2 among them) work on it again.

## 1.0.1 (2026-11-12)

- Its menus and dialogs layered in one order with the other Silverware plugins', so none shows under another's.

## 1.0.0 (2026-11-11)

First versioned release.

- A manager of the space's tags: rename and merge them everywhere (pages, items, tasks), remove them, tag many pages at once or every page under a folder.
- Cleanup of tags likely the same, and a Tags panel in the sidebar.
- Every change reviewed first and undoable; hashtags found as SilverBullet's own parser finds them.
