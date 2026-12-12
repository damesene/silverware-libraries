// The styling API (docs/silverware-theming-api.md): what a user's style may rely on is each library page's *Styling*
// section, its variables read by the plugin's style page and never declared there where a user's value could not win;
// SilverBullet's colors and font read through them (scripts/stylevariables.mjs); and an `!important` of ours only with
// its reason beside it, never a made-up id's weight in its place.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a script of the build (plain JavaScript), its functions tested as they are
import { PLUGIN_STYLING, STYLE_VARIABLES, unwrappedReads, withStyleVariables } from "../scripts/stylevariables.mjs";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replaceAll("\r\n", "\n");

type Styling = { prefix: string; own: string[] };
const PLUGINS = Object.entries(PLUGIN_STYLING as Record<string, Styling>);
const NAMES = Object.keys(STYLE_VARIABLES as Record<string, string[]>);

/** A style page's CSS: its space-style fences, joined */
const cssOf = (folder: string) => [...read(`${folder}/${folder}-style.md`).matchAll(/```space-style\n([\s\S]*?)```/g)].map((m) => m[1]).join("\n");

/** The text of the TypeScript in these folders (tests left out) */
const codeOf = (folders: readonly string[]) =>
  folders
    .flatMap((folder) => (readdirSync(join(root, folder), { recursive: true }) as string[]).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)).map((file) => read(join(folder, file))))
    .join("\n");

/** A library page's *Styling* section */
const stylingSection = (folder: string) => {
  const page = read(`${folder}/${folder}.md`);
  const from = page.indexOf("\n## Styling\n");
  if (from < 0) return "";
  const to = page.indexOf("\n## ", from + 1);
  return page.slice(from, to < 0 ? undefined : to);
};

/** The variables a *Styling* section lists: each a table's row starting with it (`<color>` standing for any name) */
const documented = (section: string) => [...section.matchAll(/^\| `(--[a-z0-9<>-]+)`/gm)].map((m) => m[1]!);

/** A listed variable as a pattern of its names */
const namesOf = (listed: string) => listed.replace(/<[a-z]+>/g, "[a-z0-9]+");

type Rule = { selector: string; body: string; comment: string };

/** A CSS text's rules (in an at-rule's block too), each with the comment just before it; comments taken out of both */
function rulesOf(css: string): Rule[] {
  const out: Rule[] = [];
  let comment = "";
  let text = "";
  const stack: { selector: string; at: number; comment: string }[] = [];
  let body = "";
  for (let i = 0; i < css.length; i++) {
    if (css.startsWith("/*", i)) {
      const end = css.indexOf("*/", i + 2);
      const said = css.slice(i, end + 2);
      if (stack.length && !stack[stack.length - 1]!.selector.startsWith("@")) body += said;
      else comment = said;
      i = end + 1;
      continue;
    }
    const c = css[i]!;
    if (c === "{") {
      stack.push({ selector: text.trim(), at: i, comment });
      text = "";
      body = "";
      comment = "";
    } else if (c === "}") {
      const open = stack.pop();
      if (open && !open.selector.startsWith("@")) out.push({ selector: open.selector, body: body + text, comment: open.comment });
      text = "";
      body = "";
    } else if (c === ";" && stack.length && !stack[stack.length - 1]!.selector.startsWith("@")) {
      body += text + ";";
      text = "";
    } else text += c;
  }
  return out;
}

// A selector of no weight on the root (a variable declared there reaches what a user's value on the root reaches), and
// a built-in table theme's (Silverware Table's themes are variables on the table, by design)
const ROOTED = /^:where\((:root|html(\[[^\]]*\])?)\)$/;
const THEMED = /^:where\((html\[data-theme="dark"\] )?\.sb-table-widget\[data-swt-theme="[\w-]+"\]\)$/;

describe("the styling variables", () => {
  it("wrap SilverBullet's reads, alone and in a fallback, once", () => {
    const styling = { prefix: "swq", own: ["accent"] };
    expect(withStyleVariables("a { color: var(--ui-accent-color, #fff); background: var(--root-background-color); }", styling)).toBe(
      "a { color: var(--swq-accent, var(--sw-accent, var(--ui-accent-color, #fff))); background: var(--sw-background, var(--root-background-color)); }",
    );
    const twice = withStyleVariables("a { color: var(--ui-accent-color, var(--root-color)); }", styling);
    expect(withStyleVariables(twice, styling)).toBe(twice);
    // (A declaration of SilverBullet's own variables, or of a value kept as SilverBullet has it, left alone; a comment too)
    const kept = "a { --ui-accent-color: var(--root-color); --swt-sb-head: var(--root-color); /* var(--root-color) */ }";
    expect(withStyleVariables(kept, styling)).toBe(kept);
  });

  it("of a reader of Silverware Assets fall back on Silverware Assets' before the shared ones, put in where a read had the shared one alone", () => {
    const styling = { prefix: "swa-pdf", own: ["color"], parent: "swa" };
    const made = withStyleVariables("a { color: var(--root-color); border-color: var(--swa-pdf-color, var(--sw-color, var(--root-color, #000))); }", styling);
    expect(made).toBe("a { color: var(--swa-pdf-color, var(--swa-color, var(--sw-color, var(--root-color)))); border-color: var(--swa-pdf-color, var(--swa-color, var(--sw-color, var(--root-color, #000)))); }");
    expect(withStyleVariables(made, styling)).toBe(made);
    // (A read wrapped in the plugin's own and its parent's but not the shared one: the shared one alone put in)
    expect(withStyleVariables("a { color: var(--swa-pdf-color, var(--swa-color, var(--root-color))); }", styling)).toBe("a { color: var(--swa-pdf-color, var(--swa-color, var(--sw-color, var(--root-color)))); }");
    expect(PLUGIN_STYLING["silverware-assets-xlsx"]).toMatchObject({ parent: "swa", own: expect.arrayContaining(["font"]) });
  });

  it("are how every style page reads SilverBullet's colors and font", () => {
    for (const [folder, styling] of PLUGINS) expect(unwrappedReads(cssOf(folder), styling), folder).toEqual([]);
  });

  it("are never declared by a style page: a user's value on the root would lose to it", () => {
    for (const [folder, { prefix, own }] of PLUGINS) {
      const names = [...NAMES.map((name) => `--sw-${name}`), ...own.map((name) => `--${prefix}-${name}`)];
      for (const { selector, body } of rulesOf(cssOf(folder))) {
        // (On the root under :where() alone it has no weight: a user's value on the root wins. A built-in table theme's,
        // on the table, keeps its own accent as a theme of the user's would: changed on the theme's selector, as the
        // library page says)
        if (selector.split(/,(?![^(]*\))/).every((one) => ROOTED.test(one.trim()) || THEMED.test(one.trim()))) continue;
        for (const name of names) expect(body.includes(`${name}:`), `${folder}: ${selector} declares ${name}`).toBe(false);
      }
    }
  });
});

describe("each library page's Styling section", () => {
  it("is there, says classes are internal and lists the variables of the plugin's own its style page reads, and the shared ones", () => {
    for (const [folder, { prefix, own }] of PLUGINS) {
      const section = stylingSection(folder);
      expect(section, folder).toContain("internal");
      const listed = documented(section);
      const css = cssOf(folder);
      for (const name of own) if (css.includes(`var(--${prefix}-${name},`) || css.includes(`var(--${prefix}-${name})`)) expect(listed, folder).toContain(`--${prefix}-${name}`);
      const shared = documented(stylingSection("silverware-core"));
      for (const name of NAMES) expect([...listed, ...shared], folder).toContain(`--sw-${name}`);
    }
  });

  it("lists only variables its style page reads (or gives, a palette the code reads by name)", () => {
    for (const [folder] of PLUGINS) {
      const css = cssOf(folder);
      for (const name of documented(stylingSection(folder))) expect(new RegExp(`var\\(${namesOf(name)}[,)]|${namesOf(name)}\\s*:`).test(css), `${folder}: ${name}`).toBe(true);
    }
  });

  it("lists every variable a user may set: one of its prefix its style page reads that neither it nor the code sets", () => {
    for (const [folder, { prefix }] of PLUGINS) {
      const css = cssOf(folder).replace(/\/\*[\s\S]*?\*\//g, "");
      // (What the code sets: a name quoted in it, or one begun in a template, `--swa-xlsx-cell-border-${side}`; never
      // one only read there, in `var(…)` or by `getPropertyValue(…)`)
      const code = codeOf([`${folder}/src`, "shared", "silverware-core/src"]).replace(/var\(--[^,)]*|getPropertyValue\([^)]*\)/g, "");
      // (A declaration under the root's or a table theme's :where() is a public variable's default, as a user's would
      // be: no setting of ours)
      const own = rulesOf(css)
        .filter(({ selector }) => !selector.split(/,(?![^(]*\))/).every((one) => ROOTED.test(one.trim()) || THEMED.test(one.trim())))
        .map(({ body }) => body)
        .join("\n");
      const set = (name: string) =>
        new RegExp(`${name}\\s*:`).test(own) || code.includes(`"${name}"`) || code.includes(`'${name}'`) || code.includes(`\`${name}`) || [...code.matchAll(/(--[a-z0-9-]+)\$\{/g)].some((m) => name.startsWith(m[1]!));
      const read = new Set([...css.matchAll(new RegExp(`var\\((--${prefix}-[a-z0-9-]+)`, "g"))].map((m) => m[1]!));
      const listed = documented(stylingSection(folder));
      const unlisted = [...read].filter((name) => !set(name) && !listed.some((one) => new RegExp(`^${namesOf(one)}$`).test(name)));
      expect(unlisted, folder).toEqual([]);
    }
  });

  it("lists variables a user's rule may set: any the style page declares itself, it declares under :where() alone", () => {
    for (const [folder] of PLUGINS) {
      const listed = documented(stylingSection(folder));
      for (const { selector, body } of rulesOf(cssOf(folder))) {
        const declared = listed.filter((name) => new RegExp(`(^|[;\\s])${namesOf(name)}\\s*:`).test(body));
        if (!declared.length) continue;
        const whole = selector.split(/,(?![^(]*\))/).every((one) => ROOTED.test(one.trim()) || THEMED.test(one.trim()));
        expect(whole, `${folder}: ${selector} declares ${declared.join(", ")}`).toBe(true);
      }
    }
  });
});

// SilverBullet's elements a rule of ours may name by id (its client's own ids, 3.0's main.css)
const SILVERBULLET_IDS = ["sb-main", "sb-editor", "sb-root", "sb-top", "sb-current-page"];

describe("the style pages' weight", () => {
  it("is never an id made up (`:not(#x-none)`, in any form): a selector's ids are SilverBullet's elements', a rule wins by !important or by its own selector", () => {
    for (const [folder] of PLUGINS) {
      const selectors = [...cssOf(folder).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{};]+)\{/g)].map((m) => m[1]!);
      const ids = selectors.flatMap((selector) => [...selector.matchAll(/#([A-Za-z][\w-]*)/g)].map((m) => m[1]!));
      expect(ids.filter((id) => !SILVERBULLET_IDS.includes(id)), folder).toEqual([]);
    }
  });
});

describe("the style pages' !important", () => {
  it("is each said why, in the rule's comment or beside it, once for a group of rules one after another", () => {
    for (const [folder] of PLUGINS) {
      // (A reason said stands for the rules with !important after it, until one without)
      let group = false;
      for (const { selector, body, comment } of rulesOf(cssOf(folder))) {
        if (!/!important/.test(body.replace(/\/\*[\s\S]*?\*\//g, ""))) {
          group = false;
          continue;
        }
        // (Each declaration with it taken out, the comments before it kept)
        const said = body.split(";").map((part) => (/!important/.test(part.slice(part.lastIndexOf("*/") + 1)) ? part.slice(0, part.lastIndexOf("*/") + 2) : part)).join(";");
        group ||= /!important/.test(comment + said);
        expect(group, `${folder}: ${selector}`).toBe(true);
      }
    }
  });
});
