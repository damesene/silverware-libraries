// The one list of the plugins (scripts/plugins.mjs) against what cannot read it: the plugin folders on disk, REPO.md,
// README.md, the root CLAUDE.md's table, knip.jsonc's entries and .gitattributes' vendored marks. A new plugin written
// in the list alone fails here until each of them has it too.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIBRARIES, PLUGINS } from "./plugins.mjs";

const ROOT = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");
const exists = (path: string) => existsSync(join(ROOT, path));
/** A plugin's name, its library page's heading ("Silverware Table") */
const titleOf = (folder: string) => /^# (.+)$/m.exec(read(`${folder}/${folder}.md`))?.[1];

describe("the plugins' list", () => {
  it("is every plugin folder on disk, each once, Silverware Core first", () => {
    const folders = readdirSync(ROOT, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name.startsWith("silverware-"))
      .map((entry) => entry.name);
    expect([...LIBRARIES].sort()).toEqual(folders.sort());
    expect(new Set(LIBRARIES).size).toBe(LIBRARIES.length);
    expect(LIBRARIES[0]).toBe("silverware-core");
    for (const folder of LIBRARIES) expect(titleOf(folder), folder).toMatch(/^Silverware /);
  });

  it("gives each plugin a prefix of its own", () => {
    const prefixes = PLUGINS.map((plugin) => plugin.prefix);
    for (const prefix of prefixes) expect(prefix).toMatch(/^sw[a-z]+(-[a-z]+)?$/);
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });

  it("gives every plugin but the core its need of the core", () => {
    for (const plugin of PLUGINS) {
      if (plugin.folder === "silverware-core") expect(plugin.needsCore, plugin.folder).toBeUndefined();
      else expect(plugin.needsCore, plugin.folder).toMatch(/^\d+\.\d+$/);
    }
  });

  it("marks the plugins with a style page of their own, the core's variables being the shared ones", () => {
    for (const plugin of PLUGINS) expect(!!plugin.styleVariables, plugin.folder).toBe(plugin.folder !== "silverware-core" && exists(`${plugin.folder}/${plugin.folder}-style.md`));
  });

  it("names files that are there, each in its plugin's folder", () => {
    for (const plugin of PLUGINS) {
      const own = (path: string) => expect(path.startsWith(`${plugin.folder}/`), `${path} in ${plugin.folder}`).toBe(true);
      expect(exists(`${plugin.folder}/src/index.ts`), plugin.folder).toBe(true);
      if (plugin.versionFile) {
        own(plugin.versionFile);
        expect(exists(plugin.versionFile), plugin.versionFile).toBe(true);
      }
      for (const { entry, outfile } of plugin.beside ?? []) {
        own(entry);
        own(outfile);
        expect(exists(entry), entry).toBe(true);
      }
      for (const { to } of plugin.copied ?? []) own(to);
      if (plugin.playground) expect(exists(plugin.playground), plugin.playground).toBe(true);
    }
  });
});

describe("what cannot read the list", () => {
  it("REPO.md: a library block for each plugin, by its name and its library page", () => {
    const blocks = [...read("REPO.md").matchAll(/^```#meta\/library\/remote\n([\s\S]*?)^```$/gm)].map(([, body]) => {
      const field = (key: string) => new RegExp(`^${key}: (.+)$`, "m").exec(body!)?.[1];
      return { name: field("name"), website: field("website"), uri: field("uri") };
    });
    const base = "https://github.com/damesene/silverware-libraries";
    const expected = LIBRARIES.map((folder) => ({ name: titleOf(folder), website: `${base}/tree/main/${folder}`, uri: `${base}/blob/main/${folder}/${folder}.md` }));
    const byName = (a: { name?: string }, b: { name?: string }) => (a.name ?? "").localeCompare(b.name ?? "");
    expect(blocks.sort(byName)).toEqual(expected.sort(byName));
  });

  it("README.md: each plugin's library page linked under *Plugins*, no other (the core has no line of its own)", () => {
    const section = /^## Plugins\n([\s\S]*?)^## /m.exec(read("README.md"))?.[1] ?? "";
    const linked = [...section.matchAll(/\((silverware-[a-z-]+)\/\1\.md\)/g)].map(([, folder]) => folder);
    expect([...new Set(linked)].sort()).toEqual(LIBRARIES.filter((one) => one !== "silverware-core").sort());
  });

  it("the root CLAUDE.md: a row of its table for each plugin, by its name, folder and prefix", () => {
    const rows = read("CLAUDE.md")
      .split("\n")
      .filter((line) => /^\| Silverware /.test(line))
      .map((line) => line.split("|").map((cell) => cell.trim()))
      .map(([, name, folder, prefix]) => ({ name, folder, prefix }));
    const expected = PLUGINS.map((plugin) => ({ name: titleOf(plugin.folder), folder: `\`${plugin.folder}/\``, prefix: `\`${plugin.prefix}-\`` }));
    const byName = (a: { name?: string }, b: { name?: string }) => (a.name ?? "").localeCompare(b.name ?? "");
    expect(rows.sort(byName)).toEqual(expected.sort(byName));
  });

  it("knip.jsonc: each file bundled beside a plugin's an entry", () => {
    // (Its comments left out: a file named in one is no entry)
    const knip = read("knip.jsonc").replace(/^\s*\/\/.*$/gm, "");
    for (const { entry } of PLUGINS.flatMap((plugin) => plugin.beside ?? [])) expect(knip, entry).toContain(`"${entry}"`);
  });

  it(".gitattributes: each vendored mark a file bundled or copied beside a plugin's", () => {
    // (A package's files as it ships them, marked so their minified lines show no diff; a new one is marked by hand)
    const files = PLUGINS.flatMap((plugin) => [...(plugin.beside ?? []).map((file) => file.outfile), ...(plugin.copied ?? []).map((file) => file.to)]);
    const marks = [...read(".gitattributes").matchAll(/^(\S+) -diff linguist-vendored$/gm)].map(([, glob]) => glob!);
    expect(marks.length).toBeGreaterThan(0);
    for (const glob of marks) {
      const pattern = new RegExp(`^${glob.replace(/[.]/g, "\\.").replace(/\*/g, "[^/]*")}$`);
      expect(files.some((file) => pattern.test(file)), glob).toBe(true);
    }
  });
});
