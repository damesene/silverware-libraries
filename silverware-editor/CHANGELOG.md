# Silverware Editor: changelog

## 2.0.0 (2026-12-12)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).
- **Breaking:** needs Silverware Core, installed with it, and works only with the other Silverware plugins of this release: update every Silverware plugin together with **Library: Update All**, then reload the page in the browser.
- **Breaking:** `silverware.editor.api` is gone: the other Silverware plugins share the editors among themselves. Silverware Editor has no Space Lua API of its own now.
- In a field, a file shown drawn (after a press beside it) is deleted whole by one Backspace; a table kept drawn shows its markdown at the first deletion into it.
- A field's completion takes the shared styling variables (`--sw-*`).
- Fixes: on Android the keyboard goes away as a press leaves the field; the field keeps the focus while SilverBullet's command palette runs a command, the toolbar acting on it.

## 1.2.0 (2026-11-18)

- Headings, bold text, inline code, code blocks and `---` drawn as in the page's editor, on every SilverBullet version (their sizes, weight, font, spacing and the code block's inset read from the page).
- A link's file icon in the link's colour.
- Other Silverware plugins can highlight code in the editor's languages (Silverware Layout's grid cells do).

## 1.1.0 (2026-11-18)

- Code blocks drawn as blocks and highlighted in their language (the languages SilverBullet highlights: C#, Python, JavaScript, SQL, YAML and more); their backticks shown only where your cursor is in them.
- `---` drawn as a line.
- `==highlights==`, superscripts (`x^2^`) and subscripts (`H~2~O`) drawn as such; quotes with their bar, the `>` hidden; indented code as a block.
- Web addresses drawn as links you click to open; one in a table no longer disappears.

## 1.0.1 (2026-11-17)

- Enter in a list with blank lines between its items continues it without adding a blank line, as SilverBullet's page does.
- Lists (bullets, numbers, tasks) and tables drawn as the page draws them: the text lined up where the page's is, a table in your theme's look.
- Alt+click in the editor (to edit a link) works with SilverBullet's next version too.

## 1.0.0 (2026-11-14)

First release.

- A markdown editor for the other Silverware plugins' fields: markdown highlighted, lists continued on Enter, brackets closed, links to your pages completed, its own undo.
- Silverware Toolbar works over it.
- Tables and embedded files drawn in it (files as Silverware Assets draws them), and links followed on a click (Alt+click to edit one).
- CodeMirror comes with the library: it works offline.
