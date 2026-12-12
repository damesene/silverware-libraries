// Two ways to make DOM, one rule (docs/silverware-preact.md, *Two ways, one rule*): Preact for every island of a
// plugin's own (what is inside an overlay, a database's views and place, the toolbar's bar, the tags workspace, …);
// `el()` only for what is put into or onto SilverBullet's DOM and lives by its rendering (marks and small nodes in its
// tables, embeds and lines; controls laid on its widgets and measured with them at once). A file importing the element
// builder (shared/elements.ts) or calling `createElement` (code, comments aside) fails here unless the list below names
// it, or a folder holding it: a decoration of SilverBullet's DOM for good, DOM a plugin gives by design (over a public
// contract of its own, a mark another part takes as an element). Every island of el() is converted
// (docs/silverware-preact.md): the list holds decorations and DOM by design alone, and a new island is Preact.
import { describe, expect, it } from "vitest";
import { allSources, codeOf, read } from "./sourcecode.ts";

/** Files and folders (ending in `/`) allowed `el()`: "decoration" or "by design", with why */
const ALLOWED: Readonly<Record<string, string>> = {
  // Silverware Table: its controls and marks on SilverBullet's tables; its dialogs are islands
  "silverware-table/src/controller.ts": "decoration: SilverBullet's rendered tables enhanced in place",
  "silverware-table/src/dom.ts": "decoration: nodes put into SilverBullet's tables",
  "silverware-table/src/core/editor.ts": "decoration: the cell editor in a cell of SilverBullet's table",
  "silverware-table/src/core/insert.ts": "decoration: the + laid on a table's widget",
  "silverware-table/src/core/outline.ts": "decoration: an outline laid on a table's widget",
  "silverware-table/src/core/overwindow.ts": "decoration: marks of a table's widget shown over the window",
  "silverware-table/src/core/toolbar.ts": "decoration: the toolbar laid on a table's widget",
  "silverware-table/src/core/touch-keyboard.ts": "decoration: an input keeping the on-screen keyboard (a workaround)",
  "silverware-table/src/features/columntypes.ts": "decoration: a column type's look in the table's cells",
  "silverware-table/src/features/filters.ts": "decoration: the filter row in the table",
  "silverware-table/src/features/formulas.ts": "decoration: a formula's marks in the table's cells",
  "silverware-table/src/host/silverbullet/adapter.ts": "decoration: SilverBullet's rendered tables, as the core asks",
  "silverware-table/src/host/silverbullet/cells.ts": "decoration: a cell's nodes in SilverBullet's table",
  "silverware-table/src/host/silverbullet/columns.ts": "decoration: a column's nodes in SilverBullet's table",
  "silverware-table/src/host/silverbullet/drawn.ts": "decoration: the sheet's table, drawn as SilverBullet draws its own",
  "silverware-table/src/host/silverbullet/linedrag.ts": "decoration: a line dragged in SilverBullet's table",
  "silverware-table/src/host/silverbullet/looks.ts": "decoration: a cell's look in SilverBullet's table",
  "silverware-table/src/host/silverbullet/modules/labels.ts": "decoration: a table's name in a tab on its widget",
  "silverware-table/src/host/silverbullet/modules/largetables.ts": "decoration: a large table's box around its widget",
  "silverware-table/src/host/silverbullet/modules/sheet.ts": "decoration: a table's widget shown as a sheet over the window",
  "silverware-table/src/host/silverbullet/overlays.ts": "decoration: outlines over SilverBullet's table's cells",
  // Silverware Chart
  "silverware-chart/src/core/controller.ts": "decoration: a chart drawn in its code block's widget",
  "silverware-chart/src/core/drawn.ts": "decoration: a chart's widget",
  "silverware-chart/src/core/theme.ts": "decoration: a sample of SilverBullet's look measured",
  "silverware-chart/src/core/toolbar.ts": "decoration: the toolbar laid on a chart's widget",
  "silverware-chart/src/host/silverbullet/index.ts": "decoration: a block's problem shown in its widget",
  // Silverware Database: its place, views, values, editors, peek and dialogs drawn by Preact; what is left el() by design
  "silverware-database/src/core/media.ts": "by design: a file drawn as DOM (`Media.draw`, held by `Value`'s file button in a ref), its preview another plugin's element put in it",
  "silverware-database/src/views/float.ts": "by design: the mark Silverware Core's float leaves where a panel was (`home`, an element it moves itself)",
  "silverware-database/src/host/silverbullet/index.ts": "decoration: a block's widget element SilverBullet puts in the page, and its problem shown in it",
  // Silverware Editor: CodeMirror's lines drawn as SilverBullet draws its own
  "silverware-editor/src/codemirror.ts": "decoration: the editor's own nodes around CodeMirror",
  "silverware-editor/src/livepreview.ts": "decoration: widgets in CodeMirror's lines, as SilverBullet's",
  "silverware-editor/src/look.ts": "decoration: a sample of the page's look measured",
  "silverware-editor/src/pagestyles.ts": "decoration: the page's rules copied into the editor's root",
  // Silverware Layout: its grids and handles on SilverBullet's page; its dialogs are islands
  "silverware-layout/src/grid/ui/columngrips.ts": "decoration: a grid's column grips on its widget",
  "silverware-layout/src/grid/ui/dividers.ts": "decoration: a grid's dividers on its widget",
  "silverware-layout/src/grid/ui/view.ts": "decoration: a grid's view in SilverBullet's page",
  "silverware-layout/src/host/silverbullet/codeblocks.ts": "decoration: nodes in SilverBullet's code blocks",
  "silverware-layout/src/host/silverbullet/embeddedgrids.ts": "decoration: grids embedded in SilverBullet's page",
  "silverware-layout/src/host/silverbullet/tasks.ts": "decoration: nodes in SilverBullet's tasks",
  "silverware-layout/src/host/silverbullet/index.ts": "decoration: a problem shown in a widget",
  "silverware-layout/src/ui/fontzoom.ts": "decoration: the zoom's label at the page's edge",
  "silverware-layout/src/ui/guidelines.ts": "decoration: guides laid over the page",
  "silverware-layout/src/ui/handle.ts": "decoration: a block's handle laid on the page",
  // Silverware Assets and its viewers: previews in SilverBullet's embeds; panels, dialogs, the settings and readers drawn by Preact
  "silverware-assets/src/builtin/actions.ts": "decoration: no island: a canvas an image is copied by, a link a file is saved by",
  "silverware-assets/src/builtin/types.ts": "decoration: a preview in SilverBullet's embed",
  "silverware-assets/src/decorate.ts": "decoration: SilverBullet's embeds decorated",
  "silverware-assets/src/host/silverbullet/assets.ts": "decoration: the binding's nodes in SilverBullet's embeds",
  "silverware-assets/src/ui/card.ts": "decoration: an embed's card",
  "silverware-assets/src/ui/label.ts": "decoration: a preview's label",
  "silverware-assets/src/ui/plainmedium.ts": "decoration: a medium SilverBullet draws, in an embed",
  "silverware-assets/src/ui/filepicker.ts": "decoration: no island: a hidden input the browser's picker of files is opened by",
  "silverware-assets/src/ui/moremenu.ts": "decoration: the \"…\" laid on a file's frame in an embed, its menu Silverware Core's (shared/menu.tsx' entries)",
  "silverware-assets-docx/src/documents.ts": "decoration: a document drawn by docx-preview",
  "silverware-assets-docx/src/load.ts": "decoration: docx-preview's container",
  "silverware-assets-docx/src/preview.ts": "decoration: a preview in SilverBullet's embed",
  "silverware-assets-pdf/src/pdfjs/load.ts": "decoration: pdf.js's canvas",
  "silverware-assets-pdf/src/preview.ts": "decoration: a preview in SilverBullet's embed",
  "silverware-assets-xlsx/src/preview.ts": "decoration: a preview in SilverBullet's embed",
  "silverware-assets-xlsx/src/table.ts": "decoration: a sheet's content drawn, as docx-preview draws a document",
  // Silverware Core: what is put in the page to be measured, not shown
  "silverware-core/src/look.ts": "decoration: a sample the page renders, measured",
  // shared/
  "shared/clipboard.ts": "decoration: no island: a textarea the copy command copies",
  "shared/silverbullet/embedimage.ts": "decoration: an image in a field, as SilverBullet's embed",
  "shared/editor.ts": "by design: the editor's stand-in, a TextEditor (an element with an imperative contract: its text, selection, read only), as Silverware Editor's CodeMirror is, held by a ref in a Preact tree",
};

/**
 * shared/'s functions rendering roots of Preact's by design: `<file>: <function>` with why. Its el()-facing wrappers
 * (a part of shared/ drawn by Preact into an element an island of el() gave, step 10 (g)) went with their last callers
 * by step 10 (l); a shared/ function rendering a root of its own not listed fails, as one listed and gone
 */
const ROOTS_BY_DESIGN: Readonly<Record<string, string>> = {
  "shared/docreader.tsx: readerRoot": "by design: a document reader's root, the element a type's `full` view gives Silverware Assets (shared/assets.ts), drawn once, again as a signal of its owner's state it read changes, never unmounted by its drawing's end (a panel's reader outlives the drawing of the embed it was opened from); its tree goes with its element",
};

/** The exported functions of a file's code calling Preact's `render` (its code from the function's line to the next closing one at the start of a line) */
export function rendersRoots(code: string): string[] {
  if (!/\bimport\s*\{[^}]*\brender\b[^}]*\}\s*from\s*["']preact["']/.test(code)) return [];
  return [...code.matchAll(/^export function (\w+)[\s\S]*?^\}/gm)].filter((m) => /\brender\(/.test(m[0])).map((m) => m[1]!);
}

/** Whether a file's code makes elements itself */
export function makesElements(code: string): boolean {
  return /(?:\bfrom\s+|\bimport\(\s*)["'][^"']*\/shared\/elements\.ts["']|(?:\bfrom\s+|\bimport\(\s*)["']\.\/elements\.ts["']|\bcreateElement(?:NS)?\(/.test(code);
}

const allowedBy = (file: string) => Object.keys(ALLOWED).find((entry) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry));

describe("elements made by el() or createElement", () => {
  const found = allSources()
    .filter((file) => file !== "shared/elements.ts")
    .filter((file) => makesElements(codeOf(read(file))));

  it("only in a decoration of SilverBullet's DOM, or DOM by design, listed", () => {
    expect(found.filter((file) => !allowedBy(file))).toEqual([]);
  });

  it("lists nothing that makes no elements any more", () => {
    expect(Object.keys(ALLOWED).filter((entry) => !found.some((file) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry)))).toEqual([]);
  });

  it("lists each entry as a decoration or DOM by design", () => {
    for (const [entry, why] of Object.entries(ALLOWED)) expect(why, entry).toMatch(/^(decoration|by design): /);
  });
});

describe("shared/'s roots of Preact's", () => {
  const found = allSources()
    .filter((file) => file.startsWith("shared/"))
    .flatMap((file) => rendersRoots(codeOf(read(file))).map((name) => `${file}: ${name}`));

  it("each listed by design, none gone listed", () => {
    expect(found.toSorted()).toEqual(Object.keys(ROOTS_BY_DESIGN).toSorted());
    for (const [entry, why] of Object.entries(ROOTS_BY_DESIGN)) expect(why, entry).toMatch(/^by design: /);
  });
});

describe("reading code", () => {
  it("finds the builder imported and createElement called, not in a comment", () => {
    expect(makesElements('import { el } from "../../shared/elements.ts";')).toBe(true);
    expect(makesElements('import { el } from "./elements.ts";')).toBe(true);
    expect(makesElements("const a = document.createElement('div');")).toBe(true);
    expect(makesElements(codeOf("// document.createElement('div')\nconst a = 1;"))).toBe(false);
  });

  it("finds an exported function rendering a root of Preact's", () => {
    const code = 'import { render } from "preact";\nexport function A() {\n  return 1;\n}\nexport function drawA(into) {\n  render(null, into);\n}\n';
    expect(rendersRoots(code)).toEqual(["drawA"]);
    expect(rendersRoots(code.replace("render }", "h }"))).toEqual([]);
  });
});
