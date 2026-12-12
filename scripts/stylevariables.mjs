// The styling API's colors and font (docs/silverware-theming-api.md): where a plugin's CSS reads one of SilverBullet's
// variables below, it reads it as the fallback of the plugin's own variable and of the variable every plugin reads alike:
//   var(--swd-accent, var(--sw-accent, var(--ui-accent-color, #4a6cf7)))
// so a user's style sets `--sw-accent` for every plugin, or `--swd-accent` for one, and SilverBullet's value holds
// where neither is set (nothing looks different). Our styles never declare these variables: a declaration on our
// element would win over a user's on `:root`. Used by scripts/sharedstyles.mjs (the shared templates, written for
// each page by its plugin) and by the unit test that keeps the style pages to it (shared/stylevariables.test.ts).
import { PLUGINS } from "./plugins.mjs";

/** Each variable of the API and SilverBullet's variables it stands for */
export const STYLE_VARIABLES = {
  accent: ["--ui-accent-color"],
  background: ["--root-background-color"],
  color: ["--root-color"],
  line: ["--button-border-color"],
  danger: ["--danger-color", "--ui-danger-color"],
  font: ["--ui-font"],
};

const ALL = Object.keys(STYLE_VARIABLES);

/**
 * The variables of their own of the plugins having fewer than every one. Silverware Table has only its accent of its own:
 * its themes' variables (`--swt-cell-color`, `--swt-cell-font`, `--swt-line-color`) are a table's, set on its widget, and its menus
 * and dialogs read the shared ones.
 */
const OWN = {
  "silverware-table": ["accent"],
};

/**
 * The plugins whose variables of their own fall back on another plugin's before the shared ones: Silverware Assets'
 * viewers, a file's reader inside the preview Silverware Assets frames (`--swa-pdf-color, --swa-color, --sw-color`),
 * so a user restyling files by `--swa-*` restyles their readers too
 */
const PARENT = {
  "silverware-assets-pdf": "swa",
  "silverware-assets-docx": "swa",
  "silverware-assets-xlsx": "swa",
};

/**
 * Each plugin's style page: its prefix and the variables of its own (`--<prefix>-<name>`) beside the shared `--sw-*`;
 * the plugins whose `styleVariables` is set (scripts/plugins.mjs), every variable of their own but where `OWN` says less
 */
export const PLUGIN_STYLING = Object.fromEntries(PLUGINS.filter((plugin) => plugin.styleVariables).map((plugin) => [plugin.folder, { prefix: plugin.prefix, own: OWN[plugin.folder] ?? ALL, ...(PARENT[plugin.folder] ? { parent: PARENT[plugin.folder] } : {}) }]));

/** The styling of the plugin whose style page this is (its folder), or undefined */
export function stylingOf(page) {
  return PLUGIN_STYLING[page.split("/")[0]];
}

const BY_SILVERBULLET = new Map(Object.entries(STYLE_VARIABLES).flatMap(([name, sb]) => sb.map((one) => [one, name])));

/** Where each comment of a CSS text starts and ends */
function commentsOf(css) {
  const out = [];
  for (const m of css.matchAll(/\/\*[\s\S]*?\*\//g)) out.push([m.index, m.index + m[0].length]);
  return out;
}

/** The end (after its `)`) of the `var(` at `at` */
function closing(css, at) {
  let depth = 0;
  for (let i = at; i < css.length; i++) {
    if (css[i] === "(") depth++;
    else if (css[i] === ")" && --depth === 0) return i + 1;
  }
  return -1;
}

/** The property of the declaration holding `at` */
function propertyAt(css, at) {
  const from = Math.max(css.lastIndexOf("{", at), css.lastIndexOf(";", at)) + 1;
  const colon = css.indexOf(":", from);
  return colon < 0 || colon > at ? "" : css.slice(from, colon).trim();
}

/**
 * Each read of one of SilverBullet's variables (`STYLE_VARIABLES`) in a CSS text wrapped as the fallback of the
 * shared variable and, where the plugin has it of its own, of the plugin's. Left alone: a read already wrapped, one in
 * a comment, and one in a declaration of SilverBullet's own variables or of a variable the page keeps as SilverBullet
 * has it (Silverware Table's `--swt-sb-*`). Idempotent.
 */
export function withStyleVariables(css, styling) {
  // (Again until nothing changes: a read in another's fallback is wrapped on the next pass)
  for (let pass = 0; pass < 8; pass++) {
    const made = wrappedOnce(css, styling);
    if (made === css) return css;
    css = made;
  }
  return css;
}

function wrappedOnce(css, { prefix, own, parent }) {
  const comments = commentsOf(css);
  const inComment = (at) => comments.some(([from, to]) => at >= from && at < to);
  let out = "";
  let last = 0;
  for (const m of css.matchAll(/var\((--[a-z0-9-]+)/g)) {
    const name = BY_SILVERBULLET.get(m[1]);
    if (!name || inComment(m.index) || m.index < last) continue;
    const property = propertyAt(css, m.index);
    if (property.startsWith("--") && (!property.startsWith("--sw") || property.startsWith("--swt-sb-"))) continue;
    // (A declaration of the variable itself would read itself: never ours, see above)
    if (property === `--sw-${name}` || property === `--${prefix}-${name}`) continue;
    const before = css.slice(0, m.index);
    const shared = `var(--sw-${name}, `;
    // (The plugin's parent's, between its own and the shared one: put in where a read has the shared one alone)
    const parents = parent && own.includes(name) ? `var(--${parent}-${name}, ` : "";
    if (before.endsWith(shared)) {
      if (!parents || before.slice(0, -shared.length).endsWith(parents)) continue;
      const from = m.index - shared.length;
      const to = closing(css, from);
      if (to < 0) continue;
      out += css.slice(last, from) + parents + css.slice(from, to) + ")";
      last = to;
      continue;
    }
    const mine = own.includes(name) ? `var(--${prefix}-${name}, ` : "";
    const end = closing(css, m.index);
    if (end < 0) continue;
    // (What a read is already wrapped in, the plugin's own and its parent's, kept: only the rest put in)
    const hasParents = parents !== "" && before.endsWith(parents);
    const hasMine = mine !== "" && before.slice(0, before.length - (hasParents ? parents.length : 0)).endsWith(mine);
    const wrappers = (hasMine || hasParents ? "" : mine) + (hasParents ? "" : parents) + shared;
    const closes = wrappers.split("var(").length - 1;
    out += css.slice(last, m.index) + wrappers + css.slice(m.index, end) + ")".repeat(closes);
    last = end;
  }
  return out + css.slice(last);
}

/** The reads of SilverBullet's variables in a CSS text that are not wrapped (`withStyleVariables` would change them) */
export function unwrappedReads(css, styling) {
  const wrapped = withStyleVariables(css, styling);
  if (wrapped === css) return [];
  const out = [];
  const lines = css.split("\n");
  const made = wrapped.split("\n");
  lines.forEach((line, i) => {
    if (line !== made[i]) out.push(`${i + 1}: ${line.trim()}`);
  });
  return out;
}
