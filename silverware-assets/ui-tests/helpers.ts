/// <reference types="node" />
// What Silverware Assets' interaction tests share. Files are drawn by SilverBullet (its embeds, its links), which the
// playground has not: these tests run against a real SilverBullet only (npm run test:ui:sb), the committed bundles
// deployed (every plugin: a file in a grid is Silverware Layout's grid and Silverware Assets' file), and are skipped on
// the playground. A test's pages and files are written into its worker's space (UiAssets/<test>/<name>), the first
// page opened, and removed after; Library/Config is put back as it was.
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { appendToPage, commandDefined, editorLoaded, gatherPageErrors, gridsDrawn, notifications, ON_TOP, onTopAt, recordNotifications, reloadSpaceLua, waitForIndex, withLibrary } from "../../scripts/ui-test-helpers.ts";
import { configFile, silverbulletServer } from "../../scripts/silverbullet-servers.ts";
import { loaded, watchReloads } from "../../scripts/silverbullet-loaded.ts";
import { silverBulletsOwnError } from "../../scripts/silverbullet-noise.ts";

export { appendToPage, editorLoaded, expect, gridsDrawn, notifications, ON_TOP, onTopAt, recordNotifications, reloadSpaceLua, waitForIndex };

export const onSilverBullet = process.env.SW_TARGET === "silverbullet";
const server = () => silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "");
const FOLDER = "UiAssets";

export type Space = {
  /** The folder of this test's pages in the space (`UiAssets/<test>`) */
  readonly folder: string;
  /** Pages written (by their names under the folder), and files beside them (an image: its name with its extension), the page `open` of them opened, Silverware Assets started */
  open(pages: Readonly<Record<string, string>>, open: string, files?: Readonly<Record<string, Uint8Array | string>>): Promise<void>;
  /**
   * Whether a preview is kept of a file of the test's folder (`doc.pdf.webp`: of any version; a name with its version,
   * that one), in the default previews' folder or another (`MOVED_PREVIEWS`)
   */
  kept(name: string, root?: string): Promise<boolean>;
  /** A preview written as kept, of a file of the test's folder, by its whole name (`gone.pdf.1-1.webp`) */
  writeKept(name: string, content: string): Promise<void>;
  /** A page's text as saved (its name under the folder) */
  saved(name: string): Promise<string | undefined>;
  /** The space's configuration page as saved */
  config(): Promise<string | undefined>;
  /** Whether a file is in the space (its name under the folder, with its extension) */
  hasFile(name: string): boolean;
};

/** Tests get `page`, `space` and `library`: an error in the page fails the test */
export const test = base.extend<{ space: Space; library: (files: Readonly<Record<string, string>>) => Promise<string> }>({
  // (On `library`: its files removed once the page is closed, never while a client has the space open)
  page: async ({ page, library }, use) => {
    void library;
    test.skip(!onSilverBullet, "files are drawn by SilverBullet: tested against SilverBullet only");
    const errors: string[] = [];
    // (The list `expectNoPageErrorsYet` reads before a known bug's mark)
    gatherPageErrors(page, errors);
    // (Read by its stack: SilverBullet's own, as it starts, thrown in its client alone)
    page.on("pageerror", (e) => void (silverBulletsOwnError(e.stack ?? e.message) || errors.push(e.message)));
    page.on("console", (m) => {
      // (SilverBullet answers what it looks for and does not find with a 404, which the page logs. Its edge, 2026-11,
      // indexes a file deleted or renamed after it is gone, its index plug's `indexDocument` failing to read it: its
      // own, not ours)
      if (m.type() === "error" && !/404/.test(m.text()) && !silverBulletsOwnError(m.text())) errors.push(m.text());
    });
    try {
      await use(page);
      expect(errors, "errors in the page").toEqual([]);
    } finally {
      await page.close();
    }
  },
  space: async ({ page }, use) => {
    const folder = `${FOLDER}/${test.info().title.replace(/[^\w ]/g, "").slice(0, 40).trim()}`;
    const path = (name: string) => join(server().space, folder, `${name}.md`);
    const configPath = configFile(server().space);
    const configBefore = existsSync(configPath) ? await readFile(configPath, "utf8") : undefined;
    await use({
      folder,
      open: async (pages, open, files = {}) => {
        for (const [name, text] of Object.entries(pages)) {
          await mkdir(dirname(path(name)), { recursive: true });
          await writeFile(path(name), text);
        }
        for (const [name, content] of Object.entries(files)) {
          const file = join(server().space, folder, name);
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, content);
        }
        await watchReloads(page);
        await page.goto(`http://127.0.0.1:${server().port}/${folder}/${open}`);
        await page.waitForFunction(() => !!(window as unknown as { client?: { editorView?: unknown } }).client?.editorView);
        // (Its first index complete: a rename follows links the index has)
        await loaded(page);
        await commandDefined(page, ASSETS_SETTINGS);
        await commandDefined(page, LAYOUT_SETTINGS);
      },
      kept: async (name, root = "_silverware-assets-previews") => !!(await stat(join(server().space, root, folder, name)).catch(() => undefined)) || !!(await keptPath(join(server().space, root, folder), name)),
      writeKept: async (name, content) => {
        const file = join(server().space, "_silverware-assets-previews", folder, name);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, content);
      },
      saved: async (name) => (existsSync(path(name)) ? (await readFile(path(name), "utf8")).replace(/\r\n/g, "\n") : undefined),
      hasFile: (name) => existsSync(join(server().space, folder, name)),
      config: async () => (existsSync(configPath) ? (await readFile(configPath, "utf8")).replace(/\r\n/g, "\n") : undefined),
    });
    // (The page closed first: an open client would take Library/Config written under it for a change of its own)
    await page.close();
    await rm(join(server().space, folder), { recursive: true, force: true });
    // (Previews Silverware Assets kept of its files: silverware-assets/src/core/stored.ts)
    await rm(join(server().space, "_silverware-assets-previews", folder), { recursive: true, force: true });
    await rm(join(server().space, MOVED_PREVIEWS, folder), { recursive: true, force: true });
    if (configBefore === undefined) await rm(configPath, { force: true });
    else await writeFile(configPath, configBefore);
  },
  /** Files of the test's own under `Library/UiAssets/<test's id>/` (a script and its module), Space Lua loading them as it starts (`withLibrary`) */
  library: async ({}, use) => withLibrary("UiAssets", use),
});

export const ASSETS_SETTINGS = "Silverware Assets: Settings";
// The previews' folder a test moves them to (taken away after it, as the default's)
export const MOVED_PREVIEWS = "UiMovedPreviews";
// (Silverware Layout's, for the cases where the two meet: a file in a grid, its width by Layout's handle)
export const LAYOUT_SETTINGS = "Silverware Layout: Settings";

export { runCommand } from "../../scripts/ui-test-helpers.ts";

/** A PNG of one pixel: an image of the space, drawn as large as its embed says */
export const PIXEL_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

/** A PNG of a width and height, of one colour: a picture whose shape is not its embed's size */
export function png(width: number, height: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes: Buffer) => {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  // (Each row: no filter, then its pixels' red, green and blue)
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x60)]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", pixels), chunk("IEND", Buffer.alloc(0))]);
}

/**
 * Where Silverware Assets keeps a file's preview of a kind (`name`: the file's name and the kind's extension,
 * `doc.pdf.webp`), whatever version of the file it is named by (`doc.pdf.<time>-<size>.webp`); none: not kept
 */
async function keptPath(dir: string, name: string): Promise<string | undefined> {
  const dot = name.lastIndexOf(".");
  const [base, extension] = [name.slice(0, dot), name.slice(dot + 1)];
  const files = await readdir(dir).catch(() => [] as string[]);
  const found = files.find((file) => file.startsWith(`${base}.`) && file.endsWith(`.${extension}`) && /^\d+-\d+$/.test(file.slice(base.length + 1, -extension.length - 1)));
  return found && join(dir, found);
}

/** How far a file's "…" lies under its medium's top edge and left of its right edge (px, to a tenth): 4 and 4 drawn right */
export function moreInset(frame: Locator): Promise<[number, number]> {
  return frame.evaluate((element) => {
    const more = element.querySelector("[data-testid='swa-more']")!.getBoundingClientRect();
    const medium = element.querySelector("[data-testid='swa-medium']")!.getBoundingClientRect();
    const tenth = (n: number) => Math.round(n * 10) / 10;
    return [tenth(more.top - medium.top), tenth(medium.right - more.right)];
  });
}

/**
 * A preview with its label above in the page and in a grid's first cell, and a full file in the page: each "…" at its
 * picture's top right, 4 px in; then the cell edited (a click, or a tap with `touch`), its preview's alike. The picture is
 * 240 × 160 itself: a preview draws a picture no larger than it is
 */
export async function previewMoresAtCorner(page: Page, space: Space, touch: boolean): Promise<void> {
  const preview = `![[${space.folder}/a.png|Photo|240x160|{ view: preview }]]`;
  await space.open({ Page: `# Page\n\n${preview}\n\n![[${space.folder}/a.png|Full|240x160|{ view: full }]]\n\n<grid>\n<cell>\n\nText\n\n${preview}\n\n</cell>\n<cell>\n\nRight\n\n</cell>\n</grid>\n` }, "Page", { "a.png": png(240, 160) });
  await gridsDrawn(page);
  await editorLoaded(page);
  // (The page's own files, not the grid's, which lies in the editor's content too)
  const inPage = page.locator("#sb-main .cm-content [data-swa-type='image'][data-swa-view='preview']:not([data-testid='swl-grid'] *)");
  const full = page.locator("#sb-main .cm-content [data-swa-type='image'][data-swa-view='full']:not([data-testid='swl-grid'] *)");
  const inCell = page.locator("#sb-main [data-testid='swl-grid-cell'] [data-swa-type='image']");
  for (const frame of [full, inPage, inCell]) await expect.poll(() => moreInset(frame)).toEqual([4, 4]);
  await expect(inPage.getByTestId("swa-label-above")).toHaveText("Photo");
  await expect(inCell.getByTestId("swa-label-above")).toHaveText("Photo");
  const text = page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByText("Text");
  await (touch ? text.tap() : text.click());
  const edited = page.locator("#sb-main [data-testid='swl-grid-editor'] [data-testid='swe-embed'] [data-swa-type='image']");
  await expect(edited.getByTestId("swa-label-above")).toHaveText("Photo");
  await expect.poll(() => moreInset(edited)).toEqual([4, 4]);
}

/**
 * An image of a size (`240x300`) in a grid's first cell, the cell edited and the image settled at that size: its frame
 * (drawn full), for Silverware Layout's handle placed by it
 */
export async function imageInCellEdited(page: Page, space: Space, size: string, touch: boolean): Promise<Locator> {
  await space.open({ Page: `# Page\n\n<grid>\n<cell>\n\nText\n\n![[${space.folder}/a.png|A|${size}|{ view: full }]]\n\n</cell>\n<cell>\n\nRight\n\n</cell>\n</grid>\n` }, "Page", { "a.png": PIXEL_PNG });
  await gridsDrawn(page);
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  await editorLoaded(page);
  const text = page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByText("Text");
  await (touch ? text.tap() : text.click());
  await expect(field.locator(".cm-content")).toBeVisible();
  const image = field.locator("[data-testid='swe-embed'] [data-swa-type='image']");
  const [width, height] = size.split("x").map(Number);
  await expect.poll(async () => {
    const box = await image.boundingBox();
    return box && [Math.round(box.width), Math.round(box.height)];
  }).toEqual([width, height]);
  return image;
}

/**
 * Silverware Layout's handle against a widget: how far its top is from where it stands `offset` under the widget's
 * top (0: there, as the handle rounds it), and its height
 */
export async function handleAgainst(page: Page, widget: Locator, offset: number): Promise<[number, number] | undefined> {
  const [box, handle] = await Promise.all([widget.boundingBox(), page.getByTestId("swl-handle").boundingBox()]);
  return box && handle ? [handle.y - Math.round(box.y + offset), handle.height] : undefined;
}

/** The insert dialog (a paste, a drop, File: Upload) and its rows, a file each */
export const insertDialog = (page: Page) => page.getByRole("dialog", { name: /^Insert files?$/ });
export const insertRows = (page: Page) => insertDialog(page).getByTestId("swa-insert-row");

/** File: Upload as Silverware Assets replaces it: a command of Space Lua, once its init page ran (before: SilverBullet's own) */
export async function uploadReplaced(page: Page, anew = false): Promise<void> {
  // (After a load of Space Lua, `anew`: not the command of before, kept by the test as `swOldUpload`)
  await page.waitForFunction((anew) => {
    // (As SilverBullet runs a command by its name: the commands its UI was told of last, a moment after Space Lua loads)
    const w = window as unknown as { client?: { ui?: { viewState?: { commands?: Map<string, { run?: unknown }> } } }; swOldUpload?: unknown };
    const command = w.client?.ui?.viewState?.commands?.get("File: Upload");
    // (SilverBullet's own invokes its plug)
    if (!command || /\binvoke\(/.test(String(command.run))) return false;
    if (!anew) {
      w.swOldUpload = command;
      return true;
    }
    return command !== w.swOldUpload;
  }, anew);
}

/** The cursor at the end of a line of the page's text */
export async function cursorAfter(page: Page, text: string): Promise<void> {
  const line = page.locator("#sb-main .cm-line", { hasText: text });
  await line.click();
  await page.keyboard.press("End");
}
